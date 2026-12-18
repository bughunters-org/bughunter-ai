import io
import re
import stat
import zipfile
from datetime import datetime, timezone
from pathlib import PurePosixPath
from typing import Literal
from urllib.parse import quote, urlparse

import httpx

from .db import (
    run_db,
    scanner_get_scan_status,
    scanner_insert_finding_and_investigation,
    scanner_update_scan,
    scanner_upsert_scan_page,
    scanner_upsert_source_file,
)
from .scanner import PageAnalyzer
from .source_redaction import _SECRET_PATTERNS, redact_source_secrets
from .source_context import MAX_SOURCE_CONTEXT_FILE_BYTES

MAX_ARCHIVE_BYTES = 50 * 1024 * 1024
MAX_EXPANDED_BYTES = 150 * 1024 * 1024
MAX_ARCHIVE_ENTRIES = 10_000
MAX_SOURCE_FILE_BYTES = 5 * 1024 * 1024

_SOURCE_EXTENSIONS = {
    ".c",
    ".cc",
    ".cfg",
    ".conf",
    ".cpp",
    ".cs",
    ".css",
    ".dart",
    ".ex",
    ".exs",
    ".go",
    ".gradle",
    ".h",
    ".hpp",
    ".htm",
    ".html",
    ".java",
    ".js",
    ".json",
    ".jsx",
    ".kt",
    ".md",
    ".mjs",
    ".php",
    ".properties",
    ".py",
    ".rb",
    ".rs",
    ".sass",
    ".scss",
    ".sh",
    ".sql",
    ".svelte",
    ".swift",
    ".tf",
    ".toml",
    ".ts",
    ".tsx",
    ".txt",
    ".vue",
    ".xml",
    ".yaml",
    ".yml",
}
_SOURCE_FILENAMES = {"dockerfile", "makefile", "procfile"}

_UNSAFE_SOURCE_PATTERNS = (
    (
        "Dynamic code evaluation",
        re.compile(r"\beval\s*\(|\bnew\s+Function\s*\("),
        "Review dynamic code evaluation; it can execute attacker-controlled input.",
        "Replace dynamic evaluation with explicit, validated operations.",
    ),
    (
        "Unsafe HTML injection",
        re.compile(r"\b(?:innerHTML|outerHTML)\s*="),
        "Review HTML injection sinks and ensure untrusted values are sanitized.",
        "Prefer textContent or a framework-safe rendering path for untrusted values.",
    ),
)

_ADDITIONAL_SECURITY_PATTERNS = (
    (
        "TLS certificate verification disabled",
        re.compile(
            r"""(?i)(?:\bverify\s*=\s*False\b|"""
            r"""\brejectUnauthorized\s*:\s*false\b|"""
            r"""\bNODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0\b)"""
        ),
        "high",
        "TLS certificate verification is disabled, allowing an intermediary to impersonate the server.",
        "Enable certificate verification and remove any NODE_TLS_REJECT_UNAUTHORIZED override.",
    ),
    (
        "Potential unsafe shell command execution",
        re.compile(
            r"""(?i)(?:\bos\.system\s*\(|"""
            r"""\bsubprocess\.(?:run|Popen|call|check_output)\s*\([^)]*\bshell\s*=\s*True)"""
        ),
        "high",
        "Shell command execution can become exploitable when command arguments contain untrusted input.",
        "Use argument arrays with shell=False and validate any values passed to process execution.",
    ),
    (
        "Potential unsafe deserialization",
        re.compile(
            r"""\bpickle\.loads?\s*\(|\byaml\.load\s*\([^,)]*\)"""
        ),
        "high",
        "Deserializing untrusted data with this API can execute code or construct unsafe objects.",
        "Use a safe data format or a safe loader, and never deserialize data from untrusted sources.",
    ),
    (
        "Permissive cross-origin resource sharing",
        re.compile(
            r"""(?i)(?:Access-Control-Allow-Origin["']?\s*[:=]\s*["']\*|"""
            r"""\ballow_origins\s*=\s*\[[^\]]*["']\*)"""
        ),
        "medium",
        "A wildcard CORS origin may expose authenticated responses to untrusted websites.",
        "Restrict allowed origins to the specific trusted websites that need access.",
    ),
    (
        "Unsafe framework HTML rendering",
        re.compile(r"\bdangerouslySetInnerHTML\s*="),
        "medium",
        "Review this HTML rendering sink and ensure its value is sanitized before insertion.",
        "Prefer framework-safe text rendering, or sanitize trusted HTML with a maintained sanitizer.",
    ),
)


def _source_entries(archive_bytes: bytes) -> list[zipfile.ZipInfo]:
    if len(archive_bytes) > MAX_ARCHIVE_BYTES:
        raise ValueError("The ZIP archive exceeds the 50 MB upload limit.")
    if not zipfile.is_zipfile(io.BytesIO(archive_bytes)):
        raise ValueError("The upload is not a valid ZIP archive.")

    entries: list[zipfile.ZipInfo] = []
    seen_paths: set[str] = set()
    expanded_size = 0
    with zipfile.ZipFile(io.BytesIO(archive_bytes)) as archive:
        archive_infos = archive.infolist()
        if len(archive_infos) > MAX_ARCHIVE_ENTRIES:
            raise ValueError("The ZIP archive contains too many entries.")

        for info in archive_infos:
            normalized_name = info.filename.replace("\\", "/")
            source_path = PurePosixPath(normalized_name)
            if (
                not normalized_name
                or source_path.is_absolute()
                or re.match(r"^[A-Za-z]:", normalized_name) is not None
                or any(part in {"", ".", ".."} for part in source_path.parts)
            ):
                raise ValueError("The ZIP archive contains an unsafe file path.")
            if info.is_dir():
                continue
            if info.flag_bits & 0x1:
                raise ValueError("Encrypted ZIP archives are not supported.")

            mode = info.external_attr >> 16
            if stat.S_ISLNK(mode):
                raise ValueError("ZIP archives containing symbolic links are not supported.")

            expanded_size += info.file_size
            if expanded_size > MAX_EXPANDED_BYTES:
                raise ValueError("The ZIP archive expands beyond the 150 MB processing limit.")

            canonical_path = source_path.as_posix()
            if canonical_path in seen_paths:
                raise ValueError("The ZIP archive contains duplicate file paths.")
            seen_paths.add(canonical_path)

            is_source_file = (
                source_path.suffix.lower() in _SOURCE_EXTENSIONS
                or source_path.name.lower() in _SOURCE_FILENAMES
                or source_path.name.lower().startswith(".env.")
                or source_path.name.lower() == ".env"
            )
            if is_source_file and info.file_size > MAX_SOURCE_FILE_BYTES:
                raise ValueError(
                    "A source file exceeds the 5 MB per-file processing limit."
                )
            if is_source_file:
                entries.append(info)

    if not entries:
        raise ValueError("The ZIP archive contains no supported source or text files.")
    return sorted(entries, key=lambda item: item.filename.lower())


def validate_source_archive(archive_bytes: bytes) -> int:
    """Validate an archive before accepting it and return its scannable file count."""
    return len(_source_entries(archive_bytes))


def parse_github_repository(repository: str) -> tuple[str, str]:
    candidate = repository.strip()
    if "://" in candidate:
        parsed = urlparse(candidate)
        if (
            parsed.scheme != "https"
            or parsed.hostname != "github.com"
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError("Enter a GitHub repository URL or owner/repository.")
        parts = parsed.path.strip("/").split("/")
    else:
        parts = candidate.strip("/").split("/")

    if len(parts) != 2 or any(
        not part or part in {".", ".."} or not re.fullmatch(r"[A-Za-z0-9_.-]+", part)
        for part in parts
    ):
        raise ValueError("Enter a valid GitHub repository as owner/repository.")
    return parts[0], parts[1].removesuffix(".git")


async def _download_public_repository(
    owner: str,
    repository: str,
    branch: str | None,
) -> tuple[bytes, str]:
    async with httpx.AsyncClient(follow_redirects=True, timeout=30.0) as client:
        api_headers = {
            "Accept": "application/vnd.github+json",
            "User-Agent": "BugHunterAI-SourceScanner/1.0",
            "X-GitHub-Api-Version": "2022-11-28",
        }
        repository_response = await client.get(
            f"https://api.github.com/repos/{quote(owner, safe='')}/{quote(repository, safe='')}",
            headers=api_headers,
        )
        if repository_response.status_code == 404:
            raise ValueError(
                "This repository could not be found or is private. "
                "Only public GitHub repositories are supported."
            )
        repository_response.raise_for_status()
        resolved_branch = branch or repository_response.json().get("default_branch")
        if not isinstance(resolved_branch, str) or not resolved_branch:
            raise ValueError("GitHub did not return a default branch for this repository.")

        path = (
            f"/repos/{quote(owner, safe='')}/{quote(repository, safe='')}/zipball/"
            f"{quote(resolved_branch, safe='')}"
        )
        async with client.stream(
            "GET",
            f"https://api.github.com{path}",
            headers=api_headers,
        ) as response:
            if response.status_code == 404:
                raise ValueError("The GitHub repository or selected branch could not be found.")
            response.raise_for_status()
            content_length = response.headers.get("content-length")
            if content_length and int(content_length) > MAX_ARCHIVE_BYTES:
                raise ValueError("The repository archive exceeds the 50 MB processing limit.")

            chunks: list[bytes] = []
            total_size = 0
            async for chunk in response.aiter_bytes():
                total_size += len(chunk)
                if total_size > MAX_ARCHIVE_BYTES:
                    raise ValueError("The repository archive exceeds the 50 MB processing limit.")
                chunks.append(chunk)
    return b"".join(chunks), resolved_branch


def _make_finding(
    *,
    category: str,
    severity: str,
    title: str,
    description: str,
    recommended_solution: str,
) -> dict[str, object]:
    return {
        "category": category,
        "severity": severity,
        "title": title,
        "description": description,
        "element_selector": None,
        "confidence": 90.0,
        "probable_cause": "A static source inspection identified a pattern that may need review.",
        "impact": description,
        "recommended_solution": recommended_solution,
    }


def _analyze_source(
    *,
    source_path: str,
    content: str,
    page_url: str,
    testing_modules: dict[str, bool],
    viewports: list[str],
) -> tuple[str | None, list[dict[str, object]]]:
    findings: list[dict[str, object]] = []
    page_title: str | None = source_path
    extension = PurePosixPath(source_path).suffix.lower()
    analyzer: PageAnalyzer | None = None

    if extension in {".html", ".htm", ".xhtml"}:
        analyzer = PageAnalyzer(page_url)
        analyzer.feed(content)
        page_title = analyzer.title_text.strip() or source_path

        if testing_modules.get("functional", True) and analyzer.anchors_missing_href:
            findings.append(
                _make_finding(
                    category="functional",
                    severity="medium",
                    title="Anchor element missing href",
                    description=(
                        f"{source_path} contains {analyzer.anchors_missing_href} "
                        "anchor element(s) without an href."
                    ),
                    recommended_solution="Add a valid href or use a button for non-navigation actions.",
                )
            )

        if testing_modules.get("accessibility", True):
            if not analyzer.has_title:
                findings.append(
                    _make_finding(
                        category="accessibility",
                        severity="medium",
                        title="Missing or empty <title> element",
                        description=f"{source_path} does not contain a non-empty <title> element.",
                        recommended_solution="Add a unique, descriptive <title> inside <head>.",
                    )
                )
            if not analyzer.html_lang:
                findings.append(
                    _make_finding(
                        category="accessibility",
                        severity="low",
                        title="Missing lang attribute on <html>",
                        description=f"{source_path} does not declare a document language.",
                        recommended_solution='Set lang="en" or the appropriate BCP 47 language tag on <html>.',
                    )
                )
            if analyzer.images_missing_alt:
                findings.append(
                    _make_finding(
                        category="accessibility",
                        severity="medium",
                        title=f"{analyzer.images_missing_alt} image(s) missing alt attribute",
                        description=f"{source_path} contains images without an alt attribute.",
                        recommended_solution='Add descriptive alt text, or alt="" for decorative images.',
                    )
                )
            if analyzer.controls_missing_labels:
                findings.append(
                    _make_finding(
                        category="accessibility",
                        severity="high",
                        title=f"{analyzer.controls_missing_labels} form control(s) missing labels",
                        description=(
                            f"{source_path} contains form controls without an associated label "
                            "or accessible name."
                        ),
                        recommended_solution=(
                            "Associate each form control with a <label>, aria-label, or "
                            "aria-labelledby attribute."
                        ),
                    )
                )

        if (
            testing_modules.get("visual", True)
            and "mobile" in viewports
            and not analyzer.has_viewport_meta
        ):
            findings.append(
                _make_finding(
                    category="visual",
                    severity="high",
                    title="Missing responsive viewport meta tag",
                    description=f"{source_path} lacks a viewport meta tag while mobile testing is enabled.",
                    recommended_solution='Add <meta name="viewport" content="width=device-width, initial-scale=1.0">.',
                )
            )

    if testing_modules.get("security", True):
        for secret_name, pattern in _SECRET_PATTERNS:
            match = pattern.search(content)
            if match:
                captured_value = match.group(1) if match.lastindex else ""
                if captured_value.lower().startswith(
                    ("your_", "change", "replace", "example", "placeholder")
                ):
                    continue
                findings.append(
                    _make_finding(
                        category="security",
                        severity="critical",
                        title=f"Possible hard-coded {secret_name}",
                        description=(
                            f"A credential-like value was detected in {source_path}. "
                            "The value is not included in this report."
                        ),
                        recommended_solution=(
                            "Remove the credential from source history, rotate it, and load it "
                            "from a server-side secret manager."
                        ),
                    )
                )

        if analyzer and analyzer.insecure_forms:
            findings.append(
                _make_finding(
                    category="security",
                    severity="high",
                    title="Form submits over unencrypted HTTP",
                    description=f"{source_path} submits form data to an HTTP endpoint.",
                    recommended_solution="Use HTTPS for every form action that can receive user data.",
                )
            )

        if analyzer and analyzer.insecure_resources:
            findings.append(
                _make_finding(
                    category="security",
                    severity="medium",
                    title="Mixed-content resource on HTTPS page",
                    description=(
                        f"{source_path} loads {len(analyzer.insecure_resources)} resource(s) "
                        "over unencrypted HTTP."
                    ),
                    recommended_solution=(
                        "Serve page resources over HTTPS to prevent interception or modification."
                    ),
                )
            )

        for title, pattern, description, recommendation in _UNSAFE_SOURCE_PATTERNS:
            if pattern.search(content):
                findings.append(
                    _make_finding(
                        category="security",
                        severity="high" if title == "Dynamic code evaluation" else "medium",
                        title=title,
                        description=f"{description} Pattern found in {source_path}.",
                        recommended_solution=recommendation,
                    )
                )

        for title, pattern, severity, description, recommendation in _ADDITIONAL_SECURITY_PATTERNS:
            if pattern.search(content):
                findings.append(
                    _make_finding(
                        category="security",
                        severity=severity,
                        title=title,
                        description=f"{description} Pattern found in {source_path}.",
                        recommended_solution=recommendation,
                    )
                )

    return page_title, findings


async def run_source_scan_job(
    *,
    scan_id: str,
    source_type: Literal["github", "upload"],
    archive_bytes: bytes | None,
    source_name: str,
    repository: str | None,
    branch: str | None,
    viewports: list[str],
    testing_modules: dict[str, bool],
) -> None:
    try:
        github_owner: str | None = None
        github_repo_name: str | None = None
        if source_type == "github":
            if not repository:
                raise ValueError("A GitHub repository is required.")
            github_owner, github_repo_name = parse_github_repository(repository)
            archive_bytes, branch = await _download_public_repository(
                github_owner,
                github_repo_name,
                branch,
            )
            source_name = f"{github_owner}/{github_repo_name}"
        if archive_bytes is None:
            raise ValueError("No source archive was provided.")

        entries = _source_entries(archive_bytes)
        archive_root: str | None = None
        if source_type == "github":
            first_parts = PurePosixPath(entries[0].filename).parts
            if len(first_parts) > 1 and all(
                PurePosixPath(info.filename).parts[0] == first_parts[0]
                for info in entries
            ):
                archive_root = first_parts[0]
        started_at = datetime.now(timezone.utc).isoformat()
        await run_db(
            scanner_update_scan,
            scan_id,
            {
                "status": "running",
                "progress": 5,
                "started_at": started_at,
                "pages_discovered": len(entries),
            },
        )

        total_issues = 0
        with zipfile.ZipFile(io.BytesIO(archive_bytes)) as archive:
            for index, info in enumerate(entries, start=1):
                current_status = await run_db(scanner_get_scan_status, scan_id)
                if current_status == "cancelled":
                    return

                source_path = info.filename.replace("\\", "/")
                if archive_root:
                    source_path = source_path.removeprefix(f"{archive_root}/")
                raw_content = archive.read(info)
                content = raw_content.decode("utf-8-sig", errors="replace")

                encoded_path = quote(source_path, safe="/")
                if source_type == "github" and github_owner and github_repo_name:
                    ref = quote(branch or "HEAD", safe="")
                    page_url = (
                        f"https://github.com/{github_owner}/{github_repo_name}/blob/"
                        f"{ref}/{encoded_path}"
                    )
                else:
                    page_url = (
                        f"https://source.local/{quote(source_name, safe='')}/{encoded_path}"
                    )

                page_title, findings = _analyze_source(
                    source_path=source_path,
                    content=content,
                    page_url=page_url,
                    testing_modules=testing_modules,
                    viewports=viewports,
                )
                now_iso = datetime.now(timezone.utc).isoformat()
                page_id = await run_db(
                    scanner_upsert_scan_page,
                    scan_id=scan_id,
                    page_url=page_url,
                    page_title=page_title,
                    http_status=None,
                    page_status="tested",
                    load_time_ms=None,
                    issues_count=len(findings),
                    tested_at=now_iso,
                )

                if findings:
                    redacted_content = redact_source_secrets(content)
                    if len(redacted_content.encode("utf-8")) <= MAX_SOURCE_CONTEXT_FILE_BYTES:
                        await run_db(
                            scanner_upsert_source_file,
                            scan_id=scan_id,
                            source_url=page_url,
                            source_path=source_path,
                            source_content=redacted_content,
                        )

                for finding in findings:
                    title = str(finding["title"])
                    probable_cause = str(finding["probable_cause"])
                    impact = str(finding["impact"])
                    recommendation = str(finding["recommended_solution"])
                    await run_db(
                        scanner_insert_finding_and_investigation,
                        scan_id=scan_id,
                        page_id=page_id,
                        category=str(finding["category"]),
                        severity=str(finding["severity"]),
                        title=title,
                        description=str(finding["description"]),
                        affected_url=page_url,
                        element_selector=finding["element_selector"],
                        confidence=float(finding["confidence"]),
                        probable_cause=probable_cause,
                        impact=impact,
                        recommended_solution=recommendation,
                        repair_prompt=(
                            f"Review {title} in {source_path}.\n"
                            f"Probable cause: {probable_cause}\n"
                            f"Recommended solution: {recommendation}"
                        ),
                        create_investigation=testing_modules.get("ai_investigation", True),
                    )
                total_issues += len(findings)
                await run_db(
                    scanner_update_scan,
                    scan_id,
                    {
                        "progress": min(95, max(10, int(index / len(entries) * 100))),
                        "pages_tested": index,
                        "pages_discovered": len(entries),
                        "pages_skipped": 0,
                        "total_issues": total_issues,
                    },
                )

        await run_db(
            scanner_update_scan,
            scan_id,
            {
                "status": "completed",
                "progress": 100,
                "pages_tested": len(entries),
                "pages_discovered": len(entries),
                "pages_skipped": 0,
                "total_issues": total_issues,
                "completed_at": datetime.now(timezone.utc).isoformat(),
            },
        )
    except Exception as exc:
        await run_db(
            scanner_update_scan,
            scan_id,
            {
                "status": "failed",
                "error_message": str(exc),
                "completed_at": datetime.now(timezone.utc).isoformat(),
            },
        )
