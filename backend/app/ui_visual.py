import asyncio
import ipaddress
import socket
import sys
from typing import Any
from urllib.parse import urlsplit

from playwright.async_api import (
    Browser,
    BrowserContext,
    Error as PlaywrightError,
    Playwright,
    TimeoutError as PlaywrightTimeoutError,
    async_playwright,
)


VIEWPORT_DIMENSIONS = {
    "desktop": {"width": 1440, "height": 900},
    "tablet": {"width": 768, "height": 1024},
    "mobile": {"width": 375, "height": 812},
}
MAX_SCREENSHOT_PAGES = 10
NAVIGATION_TIMEOUT_MS = 20_000
VISUAL_SETTLE_TIME_MS = 500


def _is_public_http_url_sync(url: str) -> bool:
    parsed = urlsplit(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        return False
    try:
        addresses = socket.getaddrinfo(
            parsed.hostname,
            parsed.port or (443 if parsed.scheme == "https" else 80),
            0,
            socket.SOCK_STREAM,
        )
    except (OSError, ValueError):
        return False
    for address in addresses:
        try:
            if not ipaddress.ip_address(address[4][0].split("%", 1)[0]).is_global:
                return False
        except ValueError:
            return False
    return bool(addresses)


async def is_public_http_url(url: str) -> bool:
    return await asyncio.to_thread(_is_public_http_url_sync, url)


def _require_playwright_subprocess_support() -> None:
    if sys.platform == "win32" and isinstance(
        asyncio.get_running_loop(), asyncio.SelectorEventLoop
    ):
        raise RuntimeError(
            "UI & Visual Testing requires a Windows event loop with subprocess support. "
            "Uvicorn's `--reload` mode selects a SelectorEventLoop that cannot launch "
            "Playwright; restart the backend without `--reload`."
        )


def visual_findings_for_metrics(
    *,
    page_url: str,
    viewport: str,
    metrics: dict[str, Any],
) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []
    width = int(metrics["viewportWidth"])
    scroll_width = int(metrics["documentScrollWidth"])
    if scroll_width > width + 8:
        overflow = scroll_width - width
        findings.append(
            {
                "category": "visual",
                "severity": "medium" if overflow > 40 else "low",
                "title": f"Horizontal page overflow at {viewport} viewport",
                "description": (
                    f"Rendered content on {page_url} is {overflow}px wider than the "
                    f"{width}px {viewport} viewport."
                ),
                "element_selector": "html, body",
                "confidence": 95.0,
                "probable_cause": "A rendered element or layout exceeds the available viewport width.",
                "impact": "Users may need to scroll horizontally or may miss clipped content.",
                "recommended_solution": "Inspect the overflowing element and adapt its width or responsive layout.",
            }
        )

    offscreen_controls = int(metrics["offscreenInteractiveElements"])
    if offscreen_controls:
        findings.append(
            {
                "category": "visual",
                "severity": "medium",
                "title": f"Interactive controls extend beyond the {viewport} viewport",
                "description": (
                    f"Found {offscreen_controls} visible link or form control(s) on "
                    f"{page_url} extending outside the {width}px viewport."
                ),
                "element_selector": "a, button, input, select, textarea",
                "confidence": 85.0,
                "probable_cause": "A responsive layout places interactive content outside the visible viewport.",
                "impact": "Users may be unable to see or reach controls without horizontal scrolling.",
                "recommended_solution": "Review the affected controls and container layout at the reported viewport size.",
            }
        )
    return findings


class UIVisualTester:
    def __init__(
        self,
        browser: Browser,
        playwright: Playwright,
        viewports: list[str],
    ) -> None:
        self.browser = browser
        self._playwright = playwright
        self.viewports = [viewport for viewport in viewports if viewport in VIEWPORT_DIMENSIONS]
        self._contexts: dict[str, BrowserContext] = {}
        self._blocked_hosts: dict[str, set[str]] = {}

    @classmethod
    async def start(cls, viewports: list[str]) -> "UIVisualTester":
        _require_playwright_subprocess_support()
        playwright = await async_playwright().start()
        try:
            browser = await playwright.chromium.launch(headless=True)
        except Exception as exc:
            await playwright.stop()
            raise RuntimeError(
                "UI & Visual Testing could not start Chromium. Install the Playwright "
                "browser with `poetry run playwright install chromium`."
            ) from exc
        tester = cls(browser, playwright, viewports)
        if not tester.viewports:
            await tester.close()
            raise ValueError("Select at least one supported viewport for UI & Visual Testing.")
        try:
            for viewport in tester.viewports:
                context = await browser.new_context(
                    viewport=VIEWPORT_DIMENSIONS[viewport],
                    service_workers="block",
                )
                tester._contexts[viewport] = context
                tester._blocked_hosts[viewport] = set()

                async def guard_request(route: Any, selected_viewport: str = viewport) -> None:
                    request_url = route.request.url
                    if await is_public_http_url(request_url):
                        await route.continue_()
                    else:
                        host = urlsplit(request_url).hostname or "unknown host"
                        tester._blocked_hosts[selected_viewport].add(host)
                        await route.abort()

                await context.route("**/*", guard_request)
        except Exception:
            await tester.close()
            raise
        return tester

    async def close(self) -> None:
        for context in self._contexts.values():
            await context.close()
        await self.browser.close()
        await self._playwright.stop()

    async def test_page(
        self,
        page_url: str,
        *,
        capture_screenshot: bool,
    ) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        findings: list[dict[str, Any]] = []
        captures: list[dict[str, Any]] = []
        for viewport in self.viewports:
            context = self._contexts[viewport]
            blocked_hosts = self._blocked_hosts[viewport]
            blocked_hosts.clear()
            page = await context.new_page()
            console_errors: list[str] = []
            page_errors: list[str] = []
            page.on(
                "console",
                lambda message: console_errors.append(message.text)
                if message.type == "error"
                else None,
            )
            page.on("pageerror", lambda error: page_errors.append(str(error)))

            navigation_error: str | None = None
            try:
                await page.goto(
                    page_url,
                    wait_until="domcontentloaded",
                    timeout=NAVIGATION_TIMEOUT_MS,
                )
                await page.wait_for_timeout(VISUAL_SETTLE_TIME_MS)
            except PlaywrightTimeoutError:
                navigation_error = "The page did not finish loading before the browser timeout."
            except PlaywrightError as exc:
                navigation_error = str(exc)[:300]

            try:
                metrics = await page.evaluate(
                    """() => {
                      const root = document.documentElement;
                      const body = document.body;
                      const width = window.innerWidth;
                      const visible = (element) => {
                        const style = window.getComputedStyle(element);
                        const rect = element.getBoundingClientRect();
                        return style.display !== 'none'
                          && style.visibility !== 'hidden'
                          && Number(style.opacity) !== 0
                          && rect.width > 0
                          && rect.height > 0;
                      };
                      const controls = Array.from(document.querySelectorAll(
                        'a[href], button, input, select, textarea, [role="button"]'
                      ));
                      const offscreenInteractiveElements = controls.filter((element) => {
                        if (!visible(element)) return false;
                        const rect = element.getBoundingClientRect();
                        return rect.left < -1 || rect.right > width + 1;
                      }).length;
                      return {
                        viewportWidth: width,
                        documentScrollWidth: Math.max(
                          root ? root.scrollWidth : 0,
                          body ? body.scrollWidth : 0
                        ),
                        offscreenInteractiveElements
                      };
                    }"""
                )
                findings.extend(
                    visual_findings_for_metrics(
                        page_url=page_url,
                        viewport=viewport,
                        metrics=metrics,
                    )
                )
            except PlaywrightError as exc:
                navigation_error = navigation_error or str(exc)[:300]

            if navigation_error:
                findings.append(
                    {
                        "category": "visual",
                        "severity": "medium",
                        "title": f"Page could not be fully rendered at {viewport} viewport",
                        "description": f"Browser rendering failed for {page_url}: {navigation_error}",
                        "element_selector": None,
                        "confidence": 90.0,
                        "probable_cause": "The page timed out, failed during navigation, or was blocked by the browser network guard.",
                        "impact": "Responsive layout checks and screenshots may be incomplete.",
                        "recommended_solution": "Verify the page is reachable and inspect browser errors before relying on this viewport result.",
                    }
                )

            if blocked_hosts:
                findings.append(
                    {
                        "category": "visual",
                        "severity": "low",
                        "title": "Private network resources were blocked during rendering",
                        "description": (
                            "The browser blocked requests to non-public hosts: "
                            + ", ".join(sorted(blocked_hosts)[:5])
                        ),
                        "element_selector": None,
                        "confidence": 100.0,
                        "probable_cause": "The page references a local or non-public network resource.",
                        "impact": "The rendered screenshot may differ from a normal user session.",
                        "recommended_solution": "Host required page assets on publicly reachable endpoints.",
                    }
                )

            runtime_errors = list(dict.fromkeys((page_errors + console_errors)))[:5]
            if runtime_errors:
                findings.append(
                    {
                        "category": "visual",
                        "severity": "medium",
                        "title": f"Browser runtime errors at {viewport} viewport",
                        "description": (
                            f"Browser reported {len(page_errors) + len(console_errors)} "
                            f"JavaScript error(s) on {page_url}: "
                            + " | ".join(message[:240] for message in runtime_errors)
                        ),
                        "element_selector": None,
                        "confidence": 90.0,
                        "probable_cause": "A script threw an exception or a browser resource failed to load.",
                        "impact": "Interactive parts of the page may not work as intended.",
                        "recommended_solution": "Review the browser console and resolve the reported runtime errors.",
                    }
                )

            if capture_screenshot and navigation_error is None:
                screenshot = await page.screenshot(
                    type="png",
                    full_page=False,
                    animations="disabled",
                )
                captures.append({"viewport": viewport, "image_bytes": screenshot})
            await page.close()

        return findings, captures
