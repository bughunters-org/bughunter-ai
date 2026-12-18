import asyncio
import errno
import time
from collections import deque
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import PurePosixPath
from typing import Awaitable, Callable, TypeVar
from urllib.parse import urljoin, urlparse

import httpx

from .ai_service import analyze_visual_ux_with_gemini
from .db import (
    run_db,
    scanner_get_scan_status,
    scanner_insert_finding_and_investigation,
    scanner_update_scan,
    scanner_upsert_scan_page,
    scanner_upsert_source_file,
)
from .scan_events import scan_event_bus
from .screenshot_service import (
    annotate_screenshot_with_findings,
    temp_screenshot_store,
    to_data_url,
)
from .source_context import MAX_SOURCE_CONTEXT_FILE_BYTES
from .visual_tester import (
    TargetValidationError,
    VIEWPORT_SPECS,
    inspect_page_with_playwright,
    validate_scan_target_url,
)

T = TypeVar("T")
_NETWORK_ATTEMPTS = 3


def _is_transient_would_block(error: BaseException) -> bool:
    current: BaseException | None = error
    eagain_values = {errno.EAGAIN, getattr(errno, "EWOULDBLOCK", errno.EAGAIN)}
    while current is not None:
        if getattr(current, "winerror", None) == 10035:
            return True
        if getattr(current, "errno", None) in eagain_values:
            return True
        if isinstance(current, OSError) and current.args and current.args[0] == 10035:
            return True
        if "resource temporarily unavailable" in str(current).lower():
            return True
        current = current.__cause__ or current.__context__
    return False


async def _with_network_retries(operation: Callable[[], Awaitable[T]]) -> T:
    for attempt in range(_NETWORK_ATTEMPTS):
        try:
            return await operation()
        except (httpx.TransportError, OSError) as exc:
            retryable = isinstance(exc, httpx.TimeoutException) or _is_transient_would_block(exc)
            if not retryable or attempt == _NETWORK_ATTEMPTS - 1:
                raise
            await asyncio.sleep(0.2 * (2**attempt))
    raise RuntimeError("Network retry loop exited unexpectedly.")


class PageAnalyzer(HTMLParser):
    """Lightweight HTML parser to extract links, title, and quality/accessibility signals."""

    def __init__(self, base_url: str) -> None:
        super().__init__()
        self.base_url = base_url
        self.base_host = urlparse(base_url).netloc
        self.has_title = False
        self.in_title = False
        self.title_text = ""
        self.html_lang: str | None = None
        self.has_viewport_meta = False
        self.images_missing_alt = 0
        self.insecure_forms: list[str] = []
        self.insecure_resources: set[str] = set()
        self.anchors_missing_href = 0
        self.source_assets: set[str] = set()
        self.internal_links: set[str] = set()
        self.form_controls: list[tuple[str | None, bool]] = []
        self.labelled_control_ids: set[str] = set()
        self.in_label = False

    @property
    def controls_missing_labels(self) -> int:
        return sum(
            not has_accessible_name and (not control_id or control_id not in self.labelled_control_ids)
            for control_id, has_accessible_name in self.form_controls
        )

    def _add_source_asset(self, source: str | None) -> None:
        if not source:
            return
        resolved = urljoin(self.base_url, source)
        parsed = urlparse(resolved)
        base = urlparse(self.base_url)
        if parsed.scheme == base.scheme and parsed.netloc == base.netloc:
            self.source_assets.add(resolved)

    def _record_insecure_resource(self, source: str | None) -> None:
        if not source or urlparse(self.base_url).scheme != "https":
            return
        resolved = urljoin(self.base_url, source)
        if urlparse(resolved).scheme == "http":
            self.insecure_resources.add(resolved)

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = {k.lower(): v for k, v in attrs}

        if tag == "html":
            self.html_lang = attr_map.get("lang")
        elif tag == "script":
            self._add_source_asset(attr_map.get("src"))
            self._record_insecure_resource(attr_map.get("src"))
        elif tag == "link" and "stylesheet" in (
            (attr_map.get("rel") or "").lower().split()
        ):
            self._add_source_asset(attr_map.get("href"))
            self._record_insecure_resource(attr_map.get("href"))
        elif tag == "title":
            self.in_title = True
        elif tag == "label":
            label_for = attr_map.get("for")
            if label_for:
                self.labelled_control_ids.add(label_for)
            else:
                self.in_label = True
        elif tag in {"input", "select", "textarea"}:
            input_type = (attr_map.get("type") or "").lower()
            if tag != "input" or input_type not in {"hidden", "submit", "reset", "button", "image"}:
                has_name = any(
                    attr_map.get(attribute)
                    for attribute in ("aria-label", "aria-labelledby", "title")
                )
                self.form_controls.append((attr_map.get("id"), bool(has_name or self.in_label)))
        elif tag == "meta":
            if (attr_map.get("name") or "").lower() == "viewport":
                self.has_viewport_meta = True
        elif tag == "img":
            if "alt" not in attr_map:
                self.images_missing_alt += 1
            self._record_insecure_resource(attr_map.get("src"))
        elif tag in {"audio", "iframe", "source", "video"}:
            self._record_insecure_resource(attr_map.get("src"))
        elif tag == "form":
            action = attr_map.get("action") or ""
            if action.startswith("http://") and self.base_url.startswith("https://"):
                self.insecure_forms.append(action)
        elif tag == "a":
            href = attr_map.get("href")
            if not href:
                self.anchors_missing_href += 1
                return
            if href.startswith(("#", "mailto:", "tel:", "javascript:")):
                return
            resolved = urljoin(self.base_url, href)
            parsed = urlparse(resolved)
            if parsed.scheme in ("http", "https") and parsed.netloc == self.base_host:
                normalized = f"{parsed.scheme}://{parsed.netloc}{parsed.path or '/'}"
                if parsed.query:
                    normalized = f"{normalized}?{parsed.query}"
                self.internal_links.add(normalized)

    def handle_endtag(self, tag: str) -> None:
        if tag == "title":
            self.in_title = False
        elif tag == "label":
            self.in_label = False

    def handle_data(self, data: str) -> None:
        if self.in_title:
            self.title_text += data
            if self.title_text.strip():
                self.has_title = True


def _format_scan_failure_message(exc: BaseException) -> str:
    """Build a concise user-facing error message for unexpected scan failures."""
    raw = str(exc).strip() or type(exc).__name__
    if _is_transient_would_block(exc):
        return (
            "Temporary connection or resource limit encountered while auditing "
            f"({raw}). Please retry the scan."
        )
    return raw


async def _analyze_linked_assets(
    client: httpx.AsyncClient,
    analyzer: PageAnalyzer,
    *,
    testing_modules: dict[str, bool],
    viewports: list[str],
) -> list[dict[str, object]]:
    from .source_scanner import _analyze_source, redact_source_secrets

    supported_extensions = {".cjs", ".css", ".js", ".mjs", ".scss"}
    asset_semaphore = asyncio.Semaphore(4)

    async def analyze_asset(asset_url: str) -> list[dict[str, object]]:
        path = urlparse(asset_url).path
        if PurePosixPath(path).suffix.lower() not in supported_extensions:
            return []

        async def fetch_asset() -> tuple[int, bytes | None]:
            async with client.stream(
                "GET",
                asset_url,
                follow_redirects=False,
                timeout=5.0,
            ) as response:
                if not response.is_success:
                    return response.status_code, None

                content_length = response.headers.get("content-length", "")
                if content_length.isdigit() and int(content_length) > 1024 * 1024:
                    return response.status_code, None

                content_chunks: list[bytes] = []
                content_size = 0
                async for chunk in response.aiter_bytes():
                    content_size += len(chunk)
                    if content_size > 1024 * 1024:
                        return response.status_code, None
                    content_chunks.append(chunk)
                return response.status_code, b"".join(content_chunks)

        try:
            async with asset_semaphore:
                status_code, body = await _with_network_retries(fetch_asset)
        except (httpx.HTTPError, OSError) as exc:
            if testing_modules.get("functional", True):
                return [
                    {
                        "category": "functional",
                        "severity": "medium",
                        "title": "Linked source file could not be fetched",
                        "description": (
                            f"A same-origin source asset could not be fetched "
                            f"({type(exc).__name__}): {asset_url}"
                        ),
                        "element_selector": None,
                        "confidence": 90.0,
                        "probable_cause": "The asset endpoint is unreachable or timed out.",
                        "impact": "The page may render or behave incorrectly without this asset.",
                        "recommended_solution": "Verify the asset path and ensure the file is deployed.",
                        "affected_url": asset_url,
                    }
                ]
            return []

        if not 200 <= status_code < 300:
            if testing_modules.get("functional", True):
                return [
                    {
                        "category": "functional",
                        "severity": "medium",
                        "title": f"Linked source file returned HTTP {status_code}",
                        "description": (
                            f"A same-origin source asset referenced by the page returned "
                            f"HTTP {status_code}: {asset_url}"
                        ),
                        "element_selector": None,
                        "confidence": 95.0,
                        "probable_cause": "A script or stylesheet URL is broken or unavailable.",
                        "impact": "The page may render or behave incorrectly without this asset.",
                        "recommended_solution": "Verify the asset path and ensure the file is deployed.",
                        "affected_url": asset_url,
                    }
                ]
            return []
        if not body:
            return []
        content = body.decode("utf-8-sig", errors="replace")

        _, asset_findings = _analyze_source(
            source_path=PurePosixPath(path).name or path,
            content=content,
            page_url=asset_url,
            testing_modules=testing_modules,
            viewports=viewports,
        )
        for finding in asset_findings:
            finding["affected_url"] = asset_url
            if len(content.encode("utf-8")) <= MAX_SOURCE_CONTEXT_FILE_BYTES:
                finding["_source_path"] = PurePosixPath(path).as_posix().lstrip("/")
                finding["_source_content"] = redact_source_secrets(content)
        return asset_findings

    asset_results = await asyncio.gather(
        *(analyze_asset(asset_url) for asset_url in sorted(analyzer.source_assets)[:10])
    )
    return [finding for asset_findings in asset_results for finding in asset_findings]


async def run_scan_job(
    scan_id: str,
    start_url: str,
    page_limit: int,
    crawl_depth: int,
    viewports: list[str],
    testing_modules: dict[str, bool],
) -> None:
    started_at = datetime.now(timezone.utc).isoformat()
    await run_db(
        scanner_update_scan,
        scan_id,
        {
            "status": "running",
            "progress": 5,
            "started_at": started_at,
            "pages_discovered": 1,
        },
    )

    visited: set[str] = set()
    discovered: set[str] = {start_url}
    queue: deque[tuple[str, int]] = deque([(start_url, 0)])
    pages_tested = 0
    total_issues = 0

    run_functional = testing_modules.get("functional", True)
    run_visual = testing_modules.get("visual", True)
    run_security = testing_modules.get("security", True)
    run_a11y = testing_modules.get("accessibility", True)
    run_ai = testing_modules.get("ai_investigation", True)

    scan_event_bus.publish(
        scan_id,
        "scan_started",
        {
            "scan_id": scan_id,
            "website_url": start_url,
            "viewports": viewports,
            "progress": 5,
            "visual_enabled": run_visual,
        },
    )

    try:
        validate_scan_target_url(start_url)
        async with httpx.AsyncClient(
            follow_redirects=True,
            timeout=10.0,
            headers={"User-Agent": "BugHunterAI-Scanner/0.3"},
        ) as client:
            while queue and pages_tested < page_limit:
                current_status = await run_db(scanner_get_scan_status, scan_id)
                if current_status == "cancelled":
                    scan_event_bus.publish(
                        scan_id,
                        "scan_cancelled",
                        {"scan_id": scan_id, "message": "Scan cancelled before page audit."},
                    )
                    temp_screenshot_store.cleanup_scan(scan_id)
                    return

                url, depth = queue.popleft()
                if url in visited:
                    continue
                visited.add(url)

                scan_event_bus.publish(
                    scan_id,
                    "browser_status",
                    {
                        "stage": "fetching",
                        "viewport": None,
                        "page_url": url,
                        "message": f"Fetching {url}",
                    },
                )

                started_clock = time.perf_counter()
                now_iso = datetime.now(timezone.utc).isoformat()
                try:
                    response = await _with_network_retries(lambda: client.get(url))
                    duration_ms = int((time.perf_counter() - started_clock) * 1000)
                except (httpx.HTTPError, OSError) as exc:
                    duration_ms = int((time.perf_counter() - started_clock) * 1000)
                    pages_tested += 1
                    page_issues = 1 if run_functional else 0
                    page_id = await run_db(
                        scanner_upsert_scan_page,
                        scan_id=scan_id,
                        page_url=url,
                        page_title=None,
                        http_status=None,
                        page_status="failed",
                        load_time_ms=duration_ms,
                        issues_count=page_issues,
                        tested_at=now_iso,
                    )
                    if run_functional:
                        finding_id = await run_db(
                            scanner_insert_finding_and_investigation,
                            scan_id=scan_id,
                            page_id=page_id,
                            category="functional",
                            severity="critical",
                            title=f"Request failed for {url}",
                            description=f"HTTP client raised {type(exc).__name__}: {exc}",
                            affected_url=url,
                            element_selector=None,
                            confidence=100.0,
                            probable_cause="Target endpoint is unreachable, timed out, or refused connection.",
                            impact="Users cannot load this page.",
                            recommended_solution="Verify server availability, DNS, TLS certificate, and firewall rules.",
                            repair_prompt=f"Investigate why {url} fails HTTP GET with {type(exc).__name__}.",
                            create_investigation=run_ai,
                        )
                        total_issues += 1
                        scan_event_bus.publish(
                            scan_id,
                            "finding_detected",
                            {
                                "id": finding_id,
                                "category": "functional",
                                "severity": "critical",
                                "title": f"Request failed for {url}",
                                "viewport": None,
                                "element_selector": None,
                                "detection_source": "deterministic",
                            },
                        )

                    progress = min(95, max(10, int((pages_tested / max(1, page_limit)) * 100)))
                    await run_db(
                        scanner_update_scan,
                        scan_id,
                        {
                            "progress": progress,
                            "pages_tested": pages_tested,
                            "pages_discovered": len(discovered),
                            "total_issues": total_issues,
                        },
                    )
                    scan_event_bus.publish(
                        scan_id,
                        "scan_progress",
                        {
                            "progress": progress,
                            "pages_tested": pages_tested,
                            "pages_discovered": len(discovered),
                            "pages_skipped": max(0, len(discovered) - pages_tested - len(queue)),
                            "total_issues": total_issues,
                            "message": f"Failed request recorded for {url}",
                        },
                    )
                    continue

                pages_tested += 1
                pending_findings: list[dict[str, object]] = []
                page_title: str | None = None
                effective_url = str(response.url)
                effective_html = response.text
                browser_visual_ran = False

                # 1. Functional checks
                if run_functional:
                    if response.status_code >= 400:
                        severity = "critical" if response.status_code >= 500 else "high"
                        pending_findings.append(
                            {
                                "category": "functional",
                                "severity": severity,
                                "title": f"HTTP {response.status_code} error on {url}",
                                "description": f"GET {url} returned HTTP {response.status_code} in {duration_ms}ms.",
                                "element_selector": None,
                                "confidence": 100.0,
                                "probable_cause": "Broken route, missing resource, or unhandled server exception.",
                                "impact": "Visitors encounter an error page or broken navigation.",
                                "recommended_solution": "Inspect server route handlers and fix broken internal links.",
                            }
                        )
                    elif duration_ms > 3000:
                        pending_findings.append(
                            {
                                "category": "functional",
                                "severity": "medium",
                                "title": f"Slow page response ({duration_ms}ms)",
                                "description": f"GET {url} took {duration_ms}ms, exceeding the 3000ms threshold.",
                                "element_selector": None,
                                "confidence": 95.0,
                                "probable_cause": "Uncached query, heavy SSR computation, or upstream latency.",
                                "impact": "Degraded user experience and higher bounce rates.",
                                "recommended_solution": "Profile endpoint latency and enable caching or compression.",
                            }
                        )

                # 2. Security header checks
                headers_lower = {k.lower(): v for k, v in response.headers.items()}
                content_type = headers_lower.get("content-type", "")
                if "text/html" in content_type:
                    if run_security and pages_tested == 1:
                        missing_headers = [
                            h
                            for h in (
                                "content-security-policy",
                                "x-frame-options",
                                "x-content-type-options",
                            )
                            if h not in headers_lower
                        ]
                        if url.startswith("https://") and "strict-transport-security" not in headers_lower:
                            missing_headers.append("strict-transport-security")
                        if missing_headers:
                            pending_findings.append(
                                {
                                    "category": "security",
                                    "severity": "medium",
                                    "title": "Missing recommended HTTP security headers",
                                    "description": f"Response omits security headers: {', '.join(missing_headers)}.",
                                    "element_selector": None,
                                    "confidence": 100.0,
                                    "probable_cause": "Web server or reverse proxy does not emit standard hardening headers.",
                                    "impact": "Increased exposure to clickjacking, MIME-sniffing, or XSS.",
                                    "recommended_solution": "Configure server middleware or reverse proxy to set CSP, X-Frame-Options, X-Content-Type-Options, and HSTS.",
                                }
                            )

                    # 3. Real Browser UI & Visual Testing (Playwright + Pillow + Gemini)
                    if run_visual:
                        async def _emit_browser_status(
                            stage: str, vp: str | None, msg: str
                        ) -> None:
                            if stage == "auditing_viewport" and vp in VIEWPORT_SPECS:
                                w, h = VIEWPORT_SPECS[vp]
                                scan_event_bus.publish(
                                    scan_id,
                                    "viewport_started",
                                    {
                                        "viewport": vp,
                                        "dimensions": {"width": w, "height": h},
                                        "page_url": url,
                                    },
                                )
                            scan_event_bus.publish(
                                scan_id,
                                "browser_status",
                                {
                                    "stage": stage,
                                    "viewport": vp,
                                    "page_url": url,
                                    "message": msg,
                                },
                            )

                        async def _check_cancelled() -> bool:
                            return (
                                await run_db(scanner_get_scan_status, scan_id) == "cancelled"
                            )

                        try:
                            browser_res = await inspect_page_with_playwright(
                                effective_url,
                                viewports=viewports,
                                on_status=_emit_browser_status,
                                is_cancelled=_check_cancelled,
                            )
                            browser_visual_ran = True
                            if browser_res.rendered_html:
                                effective_html = browser_res.rendered_html
                            if browser_res.final_url:
                                effective_url = browser_res.final_url
                            if browser_res.page_title:
                                page_title = browser_res.page_title
                            if run_functional and browser_res.console_errors:
                                pending_findings.append(
                                    {
                                        "category": "functional",
                                        "severity": "medium",
                                        "title": f"{len(browser_res.console_errors)} browser console error(s) on {effective_url}",
                                        "description": " | ".join(browser_res.console_errors[:4]),
                                        "element_selector": None,
                                        "confidence": 96.0,
                                        "detection_source": "deterministic",
                                        "probable_cause": "Uncaught client-side JavaScript exception or failed runtime resource.",
                                        "impact": "Interactive features or rendering may degrade in the browser.",
                                        "recommended_solution": "Inspect browser console errors and resolve runtime failures.",
                                    }
                                )

                            for vp_res in browser_res.viewport_results:
                                (
                                    annotated_bytes,
                                    img_w,
                                    img_h,
                                    drawn_count,
                                ) = await asyncio.to_thread(
                                    annotate_screenshot_with_findings,
                                    vp_res.raw_png_bytes,
                                    vp_res.findings,
                                    output_format="WEBP",
                                )
                                temp_screenshot_store.put_screenshot(
                                    scan_id=scan_id,
                                    viewport=vp_res.viewport,
                                    page_url=effective_url,
                                    image_bytes=annotated_bytes,
                                    mime_type="image/webp",
                                    width=img_w,
                                    height=img_h,
                                    annotated=drawn_count > 0,
                                    findings_count=len(vp_res.findings),
                                )
                                scan_event_bus.publish(
                                    scan_id,
                                    "screenshot_preview",
                                    {
                                        "viewport": vp_res.viewport,
                                        "page_url": effective_url,
                                        "mime_type": "image/webp",
                                        "image_data_url": to_data_url(
                                            annotated_bytes, "image/webp"
                                        ),
                                        "annotated": drawn_count > 0,
                                        "findings_count": len(vp_res.findings),
                                    },
                                )

                                guidance_map: dict[int, dict[str, str]] = {}
                                ai_model_name: str | None = None
                                if run_ai and (vp_res.findings or vp_res.viewport == browser_res.viewport_results[0].viewport):
                                    scan_event_bus.publish(
                                        scan_id,
                                        "browser_status",
                                        {
                                            "stage": "analyzing_ai",
                                            "viewport": vp_res.viewport,
                                            "page_url": effective_url,
                                            "message": f"Running Gemini visual UX analysis ({vp_res.viewport})",
                                        },
                                    )
                                    gemini_res = await asyncio.to_thread(
                                        analyze_visual_ux_with_gemini,
                                        page_url=effective_url,
                                        viewport=vp_res.viewport,
                                        viewport_width=vp_res.width,
                                        viewport_height=vp_res.height,
                                        screenshot_bytes=annotated_bytes,
                                        screenshot_mime_type="image/webp",
                                        deterministic_findings=vp_res.findings,
                                    )
                                    guidance_map = gemini_res.get("finding_guidance") or {}
                                    ai_model_name = gemini_res.get("model_name")
                                    for ux_rec in gemini_res.get("ux_recommendations") or []:
                                        ux_rec["affected_url"] = effective_url
                                        ux_rec["_pre_generated_investigation"] = {
                                            "probable_cause": ux_rec.get("probable_cause"),
                                            "impact": ux_rec.get("impact"),
                                            "recommended_solution": ux_rec.get("recommended_solution"),
                                            "repair_prompt": (
                                                f"Review {ux_rec['title']} on {effective_url} ({vp_res.viewport}).\n"
                                                f"{ux_rec['description']}\n"
                                                f"Suggested improvement: {ux_rec.get('suggested_repair', '')}"
                                            ),
                                            "suggested_code": ux_rec.get("suggested_repair") or "",
                                            "confidence": ux_rec.get("confidence", 72.0),
                                            "model_name": ai_model_name,
                                        }
                                        pending_findings.append(ux_rec)

                                for idx, vp_finding in enumerate(vp_res.findings, start=1):
                                    g = guidance_map.get(idx)
                                    if g and ai_model_name:
                                        vp_finding["_pre_generated_investigation"] = {
                                            "probable_cause": g.get("probable_cause")
                                            or vp_finding.get("probable_cause"),
                                            "impact": vp_finding.get("impact"),
                                            "recommended_solution": g.get("recommended_solution")
                                            or vp_finding.get("recommended_solution"),
                                            "repair_prompt": (
                                                f"Fix {vp_finding['title']} on {effective_url} ({vp_res.viewport}).\n"
                                                f"Selector: {vp_finding.get('element_selector') or 'N/A'}\n"
                                                f"Suggested fix: {g.get('css_fix') or vp_finding.get('suggested_repair', '')}"
                                            ),
                                            "suggested_code": g.get("css_fix")
                                            or vp_finding.get("suggested_repair")
                                            or "",
                                            "confidence": vp_finding.get("confidence", 92.0),
                                            "model_name": ai_model_name,
                                        }
                                    pending_findings.append(vp_finding)
                        except TargetValidationError:
                            raise
                        except Exception as browser_exc:
                            pending_findings.append(
                                {
                                    "category": "visual",
                                    "severity": "medium",
                                    "title": f"Browser visual audit interrupted on {effective_url}",
                                    "description": f"Playwright visual rendering failed ({type(browser_exc).__name__}): {browser_exc}",
                                    "element_selector": None,
                                    "confidence": 90.0,
                                    "detection_source": "deterministic",
                                    "probable_cause": "Headless browser timed out or encountered a rendering error on this page.",
                                    "impact": "Visual layout checks could not complete for this page.",
                                    "recommended_solution": "Verify the page loads cleanly without blocking scripts or TLS errors and retry.",
                                }
                            )

                    # 4. HTML DOM analysis (rendered DOM when browser ran, otherwise static HTML)
                    analyzer = PageAnalyzer(effective_url)
                    analyzer.feed(effective_html)
                    if not page_title:
                        page_title = analyzer.title_text.strip() or None
                    if run_security:
                        from .source_scanner import _analyze_source

                        _, inline_source_findings = _analyze_source(
                            source_path=PurePosixPath(urlparse(effective_url).path).name
                            or "index.html",
                            content=response.text,
                            page_url=effective_url,
                            testing_modules={"security": True},
                            viewports=viewports,
                        )
                        pending_findings.extend(inline_source_findings)
                    pending_findings.extend(
                        await _analyze_linked_assets(
                            client,
                            analyzer,
                            testing_modules=testing_modules,
                            viewports=viewports,
                        )
                    )

                    if run_a11y:
                        if not analyzer.has_title:
                            pending_findings.append(
                                {
                                    "category": "accessibility",
                                    "severity": "medium",
                                    "title": "Missing or empty <title> element",
                                    "description": f"Page {url} does not contain a non-empty <title> tag.",
                                    "element_selector": "head > title",
                                    "confidence": 100.0,
                                    "probable_cause": "Template or route head metadata omitted the title tag.",
                                    "impact": "Screen readers and browser tabs cannot identify the page.",
                                    "recommended_solution": "Add a unique, descriptive <title> inside <head>.",
                                }
                            )
                        if not analyzer.html_lang:
                            pending_findings.append(
                                {
                                    "category": "accessibility",
                                    "severity": "low",
                                    "title": "Missing lang attribute on <html>",
                                    "description": f"The <html> element on {url} has no lang attribute.",
                                    "element_selector": "html",
                                    "confidence": 100.0,
                                    "probable_cause": "Root HTML document layout omits document language.",
                                    "impact": "Assistive technologies may select an incorrect voice profile.",
                                    "recommended_solution": 'Set lang="en" (or appropriate BCP 47 tag) on <html>.',
                                }
                            )
                        if analyzer.images_missing_alt > 0:
                            pending_findings.append(
                                {
                                    "category": "accessibility",
                                    "severity": "medium",
                                    "title": f"{analyzer.images_missing_alt} image(s) missing alt attribute",
                                    "description": f"Found {analyzer.images_missing_alt} <img> tag(s) without an alt attribute on {url}.",
                                    "element_selector": "img:not([alt])",
                                    "confidence": 100.0,
                                    "probable_cause": "Image elements rendered without alternative text.",
                                    "impact": "Screen reader users cannot perceive image content.",
                                    "recommended_solution": 'Add descriptive alt="..." text (or alt="" for decorative images).',
                                }
                            )
                        if analyzer.controls_missing_labels > 0:
                            pending_findings.append(
                                {
                                    "category": "accessibility",
                                    "severity": "high",
                                    "title": f"{analyzer.controls_missing_labels} form control(s) missing labels",
                                    "description": (
                                        f"Found form controls without an associated label or "
                                        f"accessible name on {url}."
                                    ),
                                    "element_selector": "input, select, textarea",
                                    "confidence": 90.0,
                                    "probable_cause": "Form controls are not associated with visible or accessible labels.",
                                    "impact": "Assistive technology users may not know what information a control expects.",
                                    "recommended_solution": "Associate each control with a <label>, aria-label, or aria-labelledby attribute.",
                                }
                            )

                    if run_functional and analyzer.anchors_missing_href:
                        pending_findings.append(
                            {
                                "category": "functional",
                                "severity": "medium",
                                "title": "Anchor element missing href",
                                "description": (
                                    f"Found {analyzer.anchors_missing_href} anchor element(s) "
                                    f"without an href on {url}."
                                ),
                                "element_selector": "a:not([href])",
                                "confidence": 95.0,
                                "probable_cause": "An anchor is being used without a navigation destination.",
                                "impact": "The element may not behave as an actionable link.",
                                "recommended_solution": "Add a valid href or use a button for non-navigation actions.",
                            }
                        )

                    if (
                        run_visual
                        and not browser_visual_ran
                        and "mobile" in viewports
                        and not analyzer.has_viewport_meta
                    ):
                        pending_findings.append(
                            {
                                "category": "visual",
                                "severity": "high",
                                "title": "Missing responsive viewport meta tag",
                                "description": f"Page {url} lacks <meta name='viewport'> while mobile viewport testing is enabled.",
                                "element_selector": "head",
                                "viewport": "mobile",
                                "detection_source": "deterministic",
                                "confidence": 100.0,
                                "probable_cause": "HTML head is missing responsive viewport configuration.",
                                "impact": "Mobile browsers render the page zoomed out at desktop width.",
                                "recommended_solution": 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0">.',
                            }
                        )

                    if depth < crawl_depth:
                        for link in sorted(analyzer.internal_links):
                            if link not in discovered:
                                discovered.add(link)
                                queue.append((link, depth + 1))

                # Persist page record and link all discovered findings to page_id
                page_id = await run_db(
                    scanner_upsert_scan_page,
                    scan_id=scan_id,
                    page_url=url,
                    page_title=page_title,
                    http_status=response.status_code,
                    page_status="tested",
                    load_time_ms=duration_ms,
                    issues_count=len(pending_findings),
                    tested_at=now_iso,
                )

                source_contexts: dict[str, tuple[str, str]] = {}
                page_source_path = (
                    PurePosixPath(urlparse(str(response.url)).path).as_posix().lstrip("/")
                    or "index.html"
                )
                if (
                    "text/html" in response.headers.get("content-type", "").lower()
                    and len(response.content) <= MAX_SOURCE_CONTEXT_FILE_BYTES
                    and any(
                        str(item.get("affected_url", url)) == url
                        for item in pending_findings
                    )
                ):
                    from .source_scanner import redact_source_secrets

                    source_contexts[url] = (
                        page_source_path,
                        redact_source_secrets(response.text),
                    )

                for item in pending_findings:
                    affected_url = str(item.get("affected_url", url))
                    source_path = item.pop("_source_path", None)
                    source_content = item.pop("_source_content", None)
                    if source_path and source_content:
                        source_contexts[affected_url] = (
                            str(source_path),
                            str(source_content),
                        )

                for source_url, (source_path, source_content) in source_contexts.items():
                    await run_db(
                        scanner_upsert_source_file,
                        scan_id=scan_id,
                        source_url=source_url,
                        source_path=source_path,
                        source_content=source_content,
                    )

                for item in pending_findings:
                    affected_url = str(item.get("affected_url", effective_url))
                    pre_inv = item.pop("_pre_generated_investigation", None)
                    viewport_name = str(item["viewport"]) if item.get("viewport") else None
                    bbox = item.get("bounding_box") if isinstance(item.get("bounding_box"), dict) else None
                    ev = item.get("evidence") if isinstance(item.get("evidence"), dict) else None
                    det_src = str(item["detection_source"]) if item.get("detection_source") else None
                    sug_repair = str(item["suggested_repair"]) if item.get("suggested_repair") else None
                    finding_id = await run_db(
                        scanner_insert_finding_and_investigation,
                        scan_id=scan_id,
                        page_id=page_id,
                        category=str(item["category"]),
                        severity=str(item["severity"]),
                        title=str(item["title"]),
                        description=str(item["description"]),
                        affected_url=affected_url,
                        element_selector=item["element_selector"],  # type: ignore[arg-type]
                        confidence=float(item["confidence"]),  # type: ignore[arg-type]
                        probable_cause=str(item["probable_cause"]),
                        impact=str(item["impact"]),
                        recommended_solution=str(item["recommended_solution"]),
                        repair_prompt=(
                            f"Fix {item['title']} on {affected_url}.\n"
                            f"Probable cause: {item['probable_cause']}\n"
                            f"Recommended solution: {item['recommended_solution']}"
                        ),
                        create_investigation=run_ai,
                        viewport=viewport_name,
                        bounding_box=bbox,
                        evidence=ev,
                        detection_source=det_src,
                        suggested_repair=sug_repair,
                        pre_generated_investigation=pre_inv if isinstance(pre_inv, dict) else None,
                    )
                    total_issues += 1
                    scan_event_bus.publish(
                        scan_id,
                        "finding_detected",
                        {
                            "id": finding_id,
                            "category": str(item["category"]),
                            "severity": str(item["severity"]),
                            "title": str(item["title"]),
                            "viewport": viewport_name,
                            "element_selector": item["element_selector"],
                            "detection_source": det_src or "deterministic",
                        },
                    )

                progress = min(95, max(10, int((pages_tested / max(1, page_limit)) * 100)))
                await run_db(
                    scanner_update_scan,
                    scan_id,
                    {
                        "progress": progress,
                        "pages_tested": pages_tested,
                        "pages_discovered": len(discovered),
                        "pages_skipped": max(0, len(discovered) - pages_tested - len(queue)),
                        "total_issues": total_issues,
                    },
                )
                scan_event_bus.publish(
                    scan_id,
                    "scan_progress",
                    {
                        "progress": progress,
                        "pages_tested": pages_tested,
                        "pages_discovered": len(discovered),
                        "pages_skipped": max(0, len(discovered) - pages_tested - len(queue)),
                        "total_issues": total_issues,
                        "message": f"Completed audit for {effective_url}",
                    },
                )

        # Record any remaining queued URLs beyond page_limit as skipped
        skipped_count = 0
        while queue:
            skipped_url, _ = queue.popleft()
            if skipped_url in visited:
                continue
            skipped_count += 1
            await run_db(
                scanner_upsert_scan_page,
                scan_id=scan_id,
                page_url=skipped_url,
                page_title=None,
                http_status=None,
                page_status="skipped",
                load_time_ms=None,
                issues_count=0,
                tested_at=None,
            )

        await run_db(
            scanner_update_scan,
            scan_id,
            {
                "status": "completed",
                "progress": 100,
                "pages_tested": pages_tested,
                "pages_discovered": len(discovered),
                "pages_skipped": skipped_count,
                "total_issues": total_issues,
                "completed_at": datetime.now(timezone.utc).isoformat(),
            },
        )
        scan_event_bus.publish(
            scan_id,
            "scan_completed",
            {
                "scan_id": scan_id,
                "status": "completed",
                "progress": 100,
                "pages_tested": pages_tested,
                "pages_discovered": len(discovered),
                "pages_skipped": skipped_count,
                "total_issues": total_issues,
            },
        )
    except Exception as exc:
        err_msg = _format_scan_failure_message(exc)
        scan_event_bus.publish(
            scan_id,
            "scan_failed",
            {
                "scan_id": scan_id,
                "status": "failed",
                "error_message": err_msg,
            },
        )
        temp_screenshot_store.cleanup_scan(scan_id)
        try:
            await run_db(
                scanner_update_scan,
                scan_id,
                {
                    "status": "failed",
                    "error_message": err_msg,
                    "completed_at": datetime.now(timezone.utc).isoformat(),
                },
            )
        except Exception:
            pass
