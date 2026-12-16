import json
import time
from collections import deque
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse
from uuid import uuid4

import httpx

from .db import get_connection
from .schemas import ScanModuleProgress


class PageAnalyzer(HTMLParser):
    """Lightweight HTML parser to extract links and common quality/accessibility signals."""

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
        self.internal_links: set[str] = set()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = {k.lower(): v for k, v in attrs}

        if tag == "html":
            self.html_lang = attr_map.get("lang")
        elif tag == "title":
            self.in_title = True
        elif tag == "meta":
            if (attr_map.get("name") or "").lower() == "viewport":
                self.has_viewport_meta = True
        elif tag == "img":
            if "alt" not in attr_map:
                self.images_missing_alt += 1
        elif tag == "form":
            action = attr_map.get("action") or ""
            if action.startswith("http://") and self.base_url.startswith("https://"):
                self.insecure_forms.append(action)
        elif tag == "a":
            href = attr_map.get("href")
            if not href or href.startswith(("#", "mailto:", "tel:", "javascript:")):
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

    def handle_data(self, data: str) -> None:
        if self.in_title:
            self.title_text += data
            if self.title_text.strip():
                self.has_title = True


def default_modules() -> list[ScanModuleProgress]:
    return [
        ScanModuleProgress(
            category="functional",
            label="Functional & HTTP",
            status="pending",
            progress=0,
            summary="Waiting to crawl pages",
        ),
        ScanModuleProgress(
            category="security",
            label="Security Headers",
            status="pending",
            progress=0,
            summary="Waiting for HTTP responses",
        ),
        ScanModuleProgress(
            category="accessibility",
            label="Accessibility",
            status="pending",
            progress=0,
            summary="Waiting for HTML analysis",
        ),
        ScanModuleProgress(
            category="ui_visual",
            label="Viewport & Responsive",
            status="pending",
            progress=0,
            summary="Waiting for DOM inspection",
        ),
    ]


def _update_scan_state(
    scan_id: str,
    *,
    status: str | None = None,
    pages_tested: int | None = None,
    pages_discovered: int | None = None,
    pages_skipped: int | None = None,
    issues_found: int | None = None,
    modules: list[ScanModuleProgress] | None = None,
    completed_at: str | None = None,
    error_message: str | None = None,
) -> None:
    fields: list[str] = []
    values: list[object] = []
    if status is not None:
        fields.append("status = ?")
        values.append(status)
    if pages_tested is not None:
        fields.append("pages_tested = ?")
        values.append(pages_tested)
    if pages_discovered is not None:
        fields.append("pages_discovered = ?")
        values.append(pages_discovered)
    if pages_skipped is not None:
        fields.append("pages_skipped = ?")
        values.append(pages_skipped)
    if issues_found is not None:
        fields.append("issues_found = ?")
        values.append(issues_found)
    if modules is not None:
        fields.append("modules_json = ?")
        values.append(json.dumps([m.model_dump() for m in modules]))
    if completed_at is not None:
        fields.append("completed_at = ?")
        values.append(completed_at)
    if error_message is not None:
        fields.append("error_message = ?")
        values.append(error_message)

    if not fields:
        return

    values.append(scan_id)
    with get_connection() as conn:
        conn.execute(f"UPDATE scans SET {', '.join(fields)} WHERE id = ?", values)


def _insert_finding(
    *,
    scan_id: str,
    title: str,
    category: str,
    severity: str,
    page_url: str,
    confidence: int,
    description: str,
    summary: str,
    recommended_solution: str,
    probable_cause: str,
    impact: str,
    network_info: dict | None = None,
    console_logs: list[str] | None = None,
) -> None:
    finding_id = f"finding-{uuid4().hex[:8]}"
    now = datetime.now(timezone.utc).isoformat()
    evidence = {
        "summary": summary,
        "console_logs": console_logs or [],
        "network_info": network_info,
        "source_file": None,
        "line_number": None,
    }
    hypothesis = {
        "status": "completed",
        "probable_cause": probable_cause,
        "impact": impact,
        "recommended_solution": recommended_solution,
        "investigation_steps": [
            f"Fetched {page_url}",
            summary,
        ],
        "suggested_code": None,
        "file_path": None,
        "diff_lines": None,
        "confidence_note": "Observed directly from live HTTP response and HTML DOM.",
    }
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO findings (
                id, scan_id, title, category, severity, page_url,
                confidence, status, detected_at, description,
                evidence_json, hypothesis_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                finding_id,
                scan_id,
                title,
                category,
                severity,
                page_url,
                confidence,
                "open",
                now,
                description,
                json.dumps(evidence),
                json.dumps(hypothesis),
            ),
        )


async def run_scan_job(
    scan_id: str,
    start_url: str,
    page_limit: int,
    crawl_depth: int,
    viewports: list[str],
) -> None:
    modules = default_modules()
    for mod in modules:
        mod.status = "running"
        mod.summary = "Scanning target pages..."

    _update_scan_state(scan_id, status="running", modules=modules)

    visited: set[str] = set()
    discovered: set[str] = {start_url}
    queue: deque[tuple[str, int]] = deque([(start_url, 0)])
    pages_tested = 0
    pages_skipped = 0
    issues_found = 0

    try:
        async with httpx.AsyncClient(
            follow_redirects=True,
            timeout=10.0,
            headers={"User-Agent": "BugHunterAI-Scanner/0.1"},
        ) as client:
            while queue and pages_tested < page_limit:
                url, depth = queue.popleft()
                if url in visited:
                    continue
                visited.add(url)

                started = time.perf_counter()
                try:
                    response = await client.get(url)
                    duration_ms = int((time.perf_counter() - started) * 1000)
                except httpx.HTTPError as exc:
                    duration_ms = int((time.perf_counter() - started) * 1000)
                    pages_tested += 1
                    _insert_finding(
                        scan_id=scan_id,
                        title=f"Request failed for {url}",
                        category="functional",
                        severity="critical",
                        page_url=url,
                        confidence=100,
                        description=f"HTTP client raised {type(exc).__name__}: {exc}",
                        summary=f"Failed to fetch {url} ({type(exc).__name__})",
                        probable_cause="Target endpoint is unreachable, timed out, or refused connection.",
                        impact="Users cannot load this page.",
                        recommended_solution="Verify server availability, DNS, TLS certificate, and firewall rules.",
                    )
                    issues_found += 1
                    _update_scan_state(
                        scan_id,
                        pages_tested=pages_tested,
                        pages_discovered=len(discovered),
                        issues_found=issues_found,
                    )
                    continue

                pages_tested += 1
                net_info = {
                    "method": "GET",
                    "url": str(response.url),
                    "status": response.status_code,
                    "duration_ms": duration_ms,
                }

                # 1. Functional checks
                if response.status_code >= 400:
                    severity = "critical" if response.status_code >= 500 else "high"
                    _insert_finding(
                        scan_id=scan_id,
                        title=f"HTTP {response.status_code} error on {url}",
                        category="functional",
                        severity=severity,
                        page_url=url,
                        confidence=100,
                        description=f"GET {url} returned status {response.status_code}.",
                        summary=f"Server responded with HTTP {response.status_code} in {duration_ms}ms.",
                        probable_cause="Broken route, missing resource, or unhandled server exception.",
                        impact="Visitors encounter an error page or broken navigation.",
                        recommended_solution="Inspect server route handlers and fix broken internal links.",
                        network_info=net_info,
                    )
                    issues_found += 1
                elif duration_ms > 3000:
                    _insert_finding(
                        scan_id=scan_id,
                        title=f"Slow page response ({duration_ms}ms)",
                        category="functional",
                        severity="medium",
                        page_url=url,
                        confidence=95,
                        description=f"GET {url} took {duration_ms}ms, exceeding 3000ms threshold.",
                        summary=f"Response latency measured at {duration_ms}ms.",
                        probable_cause="Uncached database query, heavy SSR computation, or upstream latency.",
                        impact="Degraded user experience and higher bounce rates.",
                        recommended_solution="Profile backend latency and enable caching or compression.",
                        network_info=net_info,
                    )
                    issues_found += 1

                # 2. Security header checks (on first page or any HTML page)
                headers_lower = {k.lower(): v for k, v in response.headers.items()}
                content_type = headers_lower.get("content-type", "")
                if "text/html" in content_type:
                    missing_headers = []
                    for h in ("content-security-policy", "x-frame-options", "x-content-type-options"):
                        if h not in headers_lower:
                            missing_headers.append(h)
                    if url.startswith("https://") and "strict-transport-security" not in headers_lower:
                        missing_headers.append("strict-transport-security")

                    if missing_headers and pages_tested == 1:
                        _insert_finding(
                            scan_id=scan_id,
                            title="Missing recommended HTTP security headers",
                            category="security",
                            severity="medium",
                            page_url=url,
                            confidence=100,
                            description=f"Response is missing security headers: {', '.join(missing_headers)}.",
                            summary=f"Absent headers: {', '.join(missing_headers)}.",
                            probable_cause="Web server or reverse proxy does not set standard hardening headers.",
                            impact="Increased exposure to clickjacking, MIME-sniffing, or XSS.",
                            recommended_solution="Configure middleware or reverse proxy to emit CSP, X-Frame-Options, X-Content-Type-Options, and HSTS.",
                            network_info=net_info,
                        )
                        issues_found += 1

                    # 3. HTML DOM checks
                    analyzer = PageAnalyzer(str(response.url))
                    analyzer.feed(response.text)

                    if not analyzer.has_title:
                        _insert_finding(
                            scan_id=scan_id,
                            title="Missing or empty <title> element",
                            category="accessibility",
                            severity="medium",
                            page_url=url,
                            confidence=100,
                            description=f"Page {url} does not contain a non-empty <title> tag.",
                            summary="HTML document lacks a descriptive <title>.",
                            probable_cause="Template or route head metadata omitted the title tag.",
                            impact="Screen readers and browser tabs cannot identify the page.",
                            recommended_solution="Add a unique, descriptive <title> inside <head>.",
                            network_info=net_info,
                        )
                        issues_found += 1

                    if not analyzer.html_lang:
                        _insert_finding(
                            scan_id=scan_id,
                            title="Missing lang attribute on <html>",
                            category="accessibility",
                            severity="low",
                            page_url=url,
                            confidence=100,
                            description=f"The <html> element on {url} has no lang attribute.",
                            summary="<html> tag is missing lang attribute.",
                            probable_cause="Root HTML layout does not specify document language.",
                            impact="Assistive technologies may use the wrong pronunciation profile.",
                            recommended_solution='Set lang="en" (or appropriate BCP 47 tag) on <html>.',
                            network_info=net_info,
                        )
                        issues_found += 1

                    if analyzer.images_missing_alt > 0:
                        _insert_finding(
                            scan_id=scan_id,
                            title=f"{analyzer.images_missing_alt} image(s) missing alt attribute",
                            category="accessibility",
                            severity="medium",
                            page_url=url,
                            confidence=100,
                            description=f"Found {analyzer.images_missing_alt} <img> tag(s) without an alt attribute on {url}.",
                            summary=f"{analyzer.images_missing_alt} <img> elements lack alt.",
                            probable_cause="Image components rendered without alternative text.",
                            impact="Screen reader users cannot perceive image content.",
                            recommended_solution='Add descriptive alt="..." text (or alt="" for decorative images).',
                            network_info=net_info,
                        )
                        issues_found += 1

                    if "mobile" in viewports and not analyzer.has_viewport_meta:
                        _insert_finding(
                            scan_id=scan_id,
                            title="Missing responsive viewport meta tag",
                            category="ui_visual",
                            severity="high",
                            page_url=url,
                            confidence=100,
                            description=f"Page {url} lacks <meta name='viewport'> while mobile viewport testing is enabled.",
                            summary="No <meta name='viewport'> found in <head>.",
                            probable_cause="HTML head is missing responsive viewport configuration.",
                            impact="Mobile browsers render the page zoomed out at desktop width.",
                            recommended_solution='Add <meta name="viewport" content="width=device-width, initial-scale=1.0">.',
                            network_info=net_info,
                        )
                        issues_found += 1

                    if depth < crawl_depth:
                        for link in sorted(analyzer.internal_links):
                            if link not in discovered:
                                discovered.add(link)
                                queue.append((link, depth + 1))

                progress = min(95, int((pages_tested / max(1, page_limit)) * 100))
                for mod in modules:
                    mod.progress = progress
                    mod.summary = f"Analyzed {pages_tested} page(s)"

                _update_scan_state(
                    scan_id,
                    pages_tested=pages_tested,
                    pages_discovered=len(discovered),
                    pages_skipped=max(0, len(discovered) - pages_tested - len(queue)),
                    issues_found=issues_found,
                    modules=modules,
                )

        pages_skipped = max(0, len(discovered) - pages_tested)
        for mod in modules:
            mod.status = "completed"
            mod.progress = 100
            mod.summary = f"Completed across {pages_tested} page(s)"

        _update_scan_state(
            scan_id,
            status="completed",
            pages_tested=pages_tested,
            pages_discovered=len(discovered),
            pages_skipped=pages_skipped,
            issues_found=issues_found,
            modules=modules,
            completed_at=datetime.now(timezone.utc).isoformat(),
        )
    except Exception as exc:
        for mod in modules:
            if mod.status != "completed":
                mod.status = "failed"
                mod.summary = f"Scan failed: {exc}"
        _update_scan_state(
            scan_id,
            status="failed",
            modules=modules,
            completed_at=datetime.now(timezone.utc).isoformat(),
            error_message=str(exc),
        )
