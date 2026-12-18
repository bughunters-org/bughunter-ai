import asyncio
import errno
import time
from collections import deque
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import PurePosixPath
from typing import Awaitable, Callable, Literal, TypeVar
from urllib.parse import urljoin, urlparse
from uuid import uuid4

import httpx

from .db import (
    run_db,
    scanner_get_scan_status,
    scanner_insert_finding_and_investigation,
    scanner_store_screenshot,
    scanner_update_scan,
    scanner_upsert_scan_page,
    scanner_upsert_source_file,
)
from .source_context import MAX_SOURCE_CONTEXT_FILE_BYTES
from .ui_visual import MAX_SCREENSHOT_PAGES, UIVisualTester

T = TypeVar("T")
_NETWORK_ATTEMPTS = 3
_SCAN_ACTIVITY_LIMIT = 40
_SCAN_ACTIVITY_SCAN_LIMIT = 100
_SCAN_ACTIVITY: dict[str, deque[dict[str, str]]] = {}


def record_scan_activity(
    scan_id: str,
    message: str,
    kind: Literal["started", "completed", "info", "warning"] = "info",
) -> None:
    if scan_id not in _SCAN_ACTIVITY:
        if len(_SCAN_ACTIVITY) >= _SCAN_ACTIVITY_SCAN_LIMIT:
            _SCAN_ACTIVITY.pop(next(iter(_SCAN_ACTIVITY)))
        _SCAN_ACTIVITY[scan_id] = deque(maxlen=_SCAN_ACTIVITY_LIMIT)
    _SCAN_ACTIVITY[scan_id].append(
        {
            "id": str(uuid4()),
            "message": message,
            "kind": kind,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    )


def list_scan_activity(scan_id: str) -> list[dict[str, str]]:
    return list(_SCAN_ACTIVITY.get(scan_id, ()))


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

    run_visual = testing_modules.get("visual", True)
    visual_tester: UIVisualTester | None = None
    record_scan_activity(scan_id, "Scan started.", "started")

    try:
        if run_visual:
            record_scan_activity(scan_id, "Starting the Playwright browser.", "started")
            visual_tester = await UIVisualTester.start(viewports)
            record_scan_activity(scan_id, "Playwright browser is ready.", "completed")
        async with httpx.AsyncClient(
            follow_redirects=True,
            timeout=10.0,
            headers={"User-Agent": "BugHunterAI-Scanner/0.3"},
        ) as client:
            while queue and pages_tested < page_limit:
                current_status = await run_db(scanner_get_scan_status, scan_id)
                if current_status == "cancelled":
                    record_scan_activity(scan_id, "Scan cancelled.", "warning")
                    return

                url, depth = queue.popleft()
                if url in visited:
                    continue
                visited.add(url)

                page_number = pages_tested + 1
                record_scan_activity(
                    scan_id,
                    f"Requesting page {page_number} and discovering its links.",
                    "started",
                )
                started_clock = time.perf_counter()
                now_iso = datetime.now(timezone.utc).isoformat()
                try:
                    response = await _with_network_retries(lambda: client.get(url))
                    duration_ms = int((time.perf_counter() - started_clock) * 1000)
                except (httpx.HTTPError, OSError):
                    duration_ms = int((time.perf_counter() - started_clock) * 1000)
                    pages_tested += 1
                    await run_db(
                        scanner_upsert_scan_page,
                        scan_id=scan_id,
                        page_url=url,
                        page_title=None,
                        http_status=None,
                        page_status="failed",
                        load_time_ms=duration_ms,
                        issues_count=0,
                        tested_at=now_iso,
                    )

                    record_scan_activity(
                        scan_id,
                        f"Page {page_number} could not be reached.",
                        "warning",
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
                    continue

                pages_tested += 1
                pending_findings: list[dict[str, object]] = []
                page_title: str | None = None

                headers_lower = {k.lower(): v for k, v in response.headers.items()}
                content_type = headers_lower.get("content-type", "")
                if "text/html" in content_type:
                    record_scan_activity(
                        scan_id,
                        f"Page {page_number} loaded; running UI & Visual checks.",
                        "started",
                    )

                    # HTML DOM analysis (Visual)
                    analyzer = PageAnalyzer(str(response.url))
                    analyzer.feed(response.text)
                    page_title = analyzer.title_text.strip() or None

                    if run_visual and "mobile" in viewports and not analyzer.has_viewport_meta:
                        pending_findings.append(
                            {
                                "category": "visual",
                                "severity": "high",
                                "title": "Missing responsive viewport meta tag",
                                "description": f"Page {url} lacks <meta name='viewport'> while mobile viewport testing is enabled.",
                                "element_selector": "head",
                                "confidence": 100.0,
                                "probable_cause": "HTML head is missing responsive viewport configuration.",
                                "impact": "Mobile browsers render the page zoomed out at desktop width.",
                                "recommended_solution": 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0">.',
                            }
                        )

                    if run_visual and visual_tester:
                        record_scan_activity(
                            scan_id,
                            f"Rendering page {page_number} in Playwright ({', '.join(viewports)}).",
                            "started",
                        )
                        browser_findings, captures = await visual_tester.test_page(
                            str(response.url),
                            capture_screenshot=pages_tested <= MAX_SCREENSHOT_PAGES,
                        )
                        pending_findings.extend(browser_findings)
                        record_scan_activity(
                            scan_id,
                            f"Playwright check complete; captured {len(captures)} screenshot(s).",
                            "completed",
                        )
                        for capture in captures:
                            screenshot_info = await run_db(
                                scanner_store_screenshot,
                                scan_id=scan_id,
                                page_url=str(response.url),
                                viewport=str(capture["viewport"]),
                                image_bytes=bytes(capture["image_bytes"]),
                            )
                            changed_percent = screenshot_info["changed_percent"]
                            if changed_percent is not None and changed_percent >= 5:
                                viewport = str(capture["viewport"])
                                pending_findings.append(
                                    {
                                        "category": "visual",
                                        "severity": "low",
                                        "title": f"UI changed from the previous scan at {viewport} viewport",
                                        "description": (
                                            f"{changed_percent:.2f}% of rendered pixels on {url} "
                                            "differ from the most recent completed scan with a "
                                            "matching viewport. Dynamic content can cause expected "
                                            "differences; review the captured screenshots."
                                        ),
                                        "element_selector": None,
                                        "confidence": 65.0,
                                        "probable_cause": "The rendered page differs from its previous captured appearance.",
                                        "impact": "A layout or content change may affect the user experience.",
                                        "recommended_solution": "Compare the current and previous scan screenshots and confirm whether the visual change is intended.",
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
                    affected_url = str(item.get("affected_url", url))
                    await run_db(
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
                        create_investigation=False,
                    )
                    total_issues += 1

                record_scan_activity(
                    scan_id,
                    f"Page {page_number} complete; saved {len(pending_findings)} finding(s).",
                    "completed",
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
        record_scan_activity(
            scan_id,
            f"Scan completed: {pages_tested} page(s), {total_issues} finding(s).",
            "completed",
        )
    except Exception as exc:
        record_scan_activity(
            scan_id,
            f"Scan failed ({type(exc).__name__}).",
            "warning",
        )
        try:
            await run_db(
                scanner_update_scan,
                scan_id,
                {
                    "status": "failed",
                    "error_message": _format_scan_failure_message(exc),
                    "completed_at": datetime.now(timezone.utc).isoformat(),
                },
            )
        except Exception:
            pass
    finally:
        if visual_tester:
            await visual_tester.close()
