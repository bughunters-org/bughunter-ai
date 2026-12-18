"""Supabase PostgreSQL repository layer with strict per-user ownership checks."""

import asyncio
import base64
import errno
import hashlib
import json
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import httpx
from fastapi import HTTPException, status
from supabase import Client

from .ai_service import generate_repair_with_ai, investigate_finding_with_ai
from .auth import AuthenticatedUser
from .config import get_nvidia_api_key
from .github_service import create_repair_branch_and_pr, fetch_file_content
from .schemas import (
    AIInvestigationCreate,
    AIInvestigationResponse,
    FindingResponse,
    FindingUpdate,
    OverviewStats,
    ProfileResponse,
    ProfileUpdate,
    RepairCreate,
    RepairHistoryResponse,
    RepairResponse,
    RepairUpdate,
    RepositoryCreate,
    RepositoryResponse,
    ScanCreate,
    ScanPageResponse,
    ScanScreenshotResponse,
    ScanResponse,
    UserSettingsResponse,
    UserSettingsUpdate,
)
from .source_context import (
    MAX_SCAN_SOURCE_CONTEXT_BYTES,
    MAX_SCAN_SOURCE_CONTEXT_FILES,
    MAX_SOURCE_CONTEXT_FILE_BYTES,
)
from .supabase_client import get_supabase_client, reset_supabase_client

_VISUAL_DIFF_SCRIPT = Path(__file__).with_name("visual_diff.mjs")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def require_supabase_client() -> Client:
    client = get_supabase_client()
    if client is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase is not configured on the backend.",
        )
    return client


# ---------------------------------------------------------------------------
# Row Mappers
# ---------------------------------------------------------------------------

def _to_profile(row: dict[str, Any]) -> ProfileResponse:
    return ProfileResponse(
        id=str(row["id"]),
        full_name=row.get("full_name"),
        avatar_url=row.get("avatar_url"),
        created_at=str(row["created_at"]),
        updated_at=str(row["updated_at"]),
    )


def _to_user_settings(row: dict[str, Any]) -> UserSettingsResponse:
    return UserSettingsResponse(
        user_id=str(row["user_id"]),
        default_scan_config=row.get("default_scan_config") or {},
        email_notifications=bool(row.get("email_notifications", True)),
        created_at=str(row["created_at"]),
        updated_at=str(row["updated_at"]),
    )


def _to_scan(row: dict[str, Any]) -> ScanResponse:
    return ScanResponse(
        id=str(row["id"]),
        user_id=str(row["user_id"]),
        website_url=row["website_url"],
        status=row["status"],
        progress=int(row.get("progress", 0)),
        testing_modules=row.get("testing_modules") or {},
        scan_config=row.get("scan_config") or {},
        authorized_at=row.get("authorized_at"),
        pages_discovered=int(row.get("pages_discovered", 0)),
        pages_tested=int(row.get("pages_tested", 0)),
        pages_skipped=int(row.get("pages_skipped", 0)),
        total_issues=int(row.get("total_issues", 0)),
        error_message=row.get("error_message"),
        created_at=str(row["created_at"]),
        started_at=row.get("started_at"),
        completed_at=row.get("completed_at"),
    )


def _to_scan_page(row: dict[str, Any]) -> ScanPageResponse:
    return ScanPageResponse(
        id=str(row["id"]),
        scan_id=str(row["scan_id"]),
        page_url=row["page_url"],
        page_title=row.get("page_title"),
        http_status=row.get("http_status"),
        status=row["status"],
        load_time_ms=row.get("load_time_ms"),
        issues_count=int(row.get("issues_count", 0)),
        tested_at=row.get("tested_at"),
        screenshots=row.get("screenshots") or [],
    )


def _to_investigation(row: dict[str, Any]) -> AIInvestigationResponse:
    confidence = row.get("confidence")
    return AIInvestigationResponse(
        id=str(row["id"]),
        finding_id=str(row["finding_id"]),
        probable_cause=row.get("probable_cause"),
        impact=row.get("impact"),
        recommended_solution=row.get("recommended_solution"),
        repair_prompt=row.get("repair_prompt"),
        suggested_code=row.get("suggested_code"),
        confidence=float(confidence) if confidence is not None else None,
        model_name=row.get("model_name"),
        status=row["status"],
        created_at=str(row["created_at"]),
    )


def _to_finding(
    row: dict[str, Any],
    latest_investigation: AIInvestigationResponse | None = None,
) -> FindingResponse:
    confidence = row.get("confidence")
    return FindingResponse(
        id=str(row["id"]),
        scan_id=str(row["scan_id"]),
        page_id=str(row["page_id"]) if row.get("page_id") else None,
        category=row["category"],
        severity=row["severity"],
        title=row["title"],
        description=row["description"],
        affected_url=row["affected_url"],
        element_selector=row.get("element_selector"),
        confidence=float(confidence) if confidence is not None else None,
        status=row["status"],
        created_at=str(row["created_at"]),
        updated_at=str(row["updated_at"]),
        latest_investigation=latest_investigation,
    )


def _to_repository(row: dict[str, Any]) -> RepositoryResponse:
    return RepositoryResponse(
        id=str(row["id"]),
        user_id=str(row["user_id"]),
        github_repo_id=int(row["github_repo_id"]),
        owner=row["owner"],
        repo_name=row["repo_name"],
        repo_url=row["repo_url"],
        default_branch=row.get("default_branch"),
        installation_id=row.get("installation_id"),
        connected_at=str(row["connected_at"]),
    )


def _to_repair_history(row: dict[str, Any]) -> RepairHistoryResponse:
    return RepairHistoryResponse(
        id=str(row["id"]),
        repair_id=str(row["repair_id"]),
        action=row["action"],
        previous_status=row.get("previous_status"),
        new_status=row.get("new_status"),
        verification_result=row.get("verification_result"),
        performed_by=str(row["performed_by"]) if row.get("performed_by") else None,
        created_at=str(row["created_at"]),
    )


def _to_repair(
    row: dict[str, Any],
    *,
    finding_title: str | None = None,
    repository_name: str | None = None,
    history: list[RepairHistoryResponse] | None = None,
) -> RepairResponse:
    return RepairResponse(
        id=str(row["id"]),
        finding_id=str(row["finding_id"]),
        repository_id=str(row["repository_id"]) if row.get("repository_id") else None,
        repair_mode=row["repair_mode"],
        base_branch=row.get("base_branch"),
        repair_branch=row.get("repair_branch"),
        base_commit_sha=row.get("base_commit_sha"),
        repair_commit_sha=row.get("repair_commit_sha"),
        patch_diff=row.get("patch_diff"),
        files_changed=row.get("files_changed") or [],
        explanation=row.get("explanation"),
        status=row["status"],
        pull_request_url=row.get("pull_request_url"),
        created_at=str(row["created_at"]),
        approved_at=row.get("approved_at"),
        verified_at=row.get("verified_at"),
        finding_title=finding_title,
        repository_name=repository_name,
        source_context_available=bool(row.get("source_context_available", False)),
        history=history or [],
    )


# ---------------------------------------------------------------------------
# Ownership Helpers
# ---------------------------------------------------------------------------

def _get_owned_scan_row(client: Client, scan_id: str, user_id: str) -> dict[str, Any]:
    res = (
        client.table("scans")
        .select("*")
        .eq("id", scan_id)
        .eq("user_id", user_id)
        .limit(1)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found")
    return res.data[0]


def _get_owned_finding_row(client: Client, finding_id: str, user_id: str) -> dict[str, Any]:
    res = (
        client.table("findings")
        .select("*")
        .eq("id", finding_id)
        .limit(1)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Finding not found")
    finding_row = res.data[0]
    _get_owned_scan_row(client, str(finding_row["scan_id"]), user_id)
    return finding_row


def _get_owned_repair_row(
    client: Client, repair_id: str, user_id: str
) -> tuple[dict[str, Any], dict[str, Any]]:
    res = (
        client.table("repairs")
        .select("*")
        .eq("id", repair_id)
        .limit(1)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repair not found")
    repair_row = res.data[0]
    finding_row = _get_owned_finding_row(client, str(repair_row["finding_id"]), user_id)
    return repair_row, finding_row


# ---------------------------------------------------------------------------
# 1. Profiles & 9. User Settings
# ---------------------------------------------------------------------------

def get_or_create_profile(user: AuthenticatedUser) -> ProfileResponse:
    client = require_supabase_client()
    res = client.table("profiles").select("*").eq("id", user.id).limit(1).execute()
    if res.data:
        return _to_profile(res.data[0])

    now = _now_iso()
    created = (
        client.table("profiles")
        .upsert(
            {
                "id": user.id,
                "full_name": user.full_name,
                "avatar_url": user.avatar_url,
                "created_at": now,
                "updated_at": now,
            },
            on_conflict="id",
        )
        .execute()
    )
    return _to_profile(created.data[0])


def update_profile(user: AuthenticatedUser, payload: ProfileUpdate) -> ProfileResponse:
    client = require_supabase_client()
    get_or_create_profile(user)
    updates: dict[str, Any] = {"updated_at": _now_iso()}
    if payload.full_name is not None:
        updates["full_name"] = payload.full_name.strip() or None
    if payload.avatar_url is not None:
        updates["avatar_url"] = payload.avatar_url.strip() or None

    res = client.table("profiles").update(updates).eq("id", user.id).execute()
    return _to_profile(res.data[0])


def get_or_create_user_settings(user_id: str) -> UserSettingsResponse:
    client = require_supabase_client()
    res = client.table("user_settings").select("*").eq("user_id", user_id).limit(1).execute()
    if res.data:
        return _to_user_settings(res.data[0])

    now = _now_iso()
    created = (
        client.table("user_settings")
        .upsert(
            {
                "user_id": user_id,
                "email_notifications": True,
                "created_at": now,
                "updated_at": now,
            },
            on_conflict="user_id",
        )
        .execute()
    )
    return _to_user_settings(created.data[0])


def update_user_settings(user_id: str, payload: UserSettingsUpdate) -> UserSettingsResponse:
    client = require_supabase_client()
    get_or_create_user_settings(user_id)
    updates: dict[str, Any] = {"updated_at": _now_iso()}
    if payload.default_scan_config is not None:
        updates["default_scan_config"] = payload.default_scan_config
    if payload.email_notifications is not None:
        updates["email_notifications"] = payload.email_notifications

    res = client.table("user_settings").update(updates).eq("user_id", user_id).execute()
    return _to_user_settings(res.data[0])


# ---------------------------------------------------------------------------
# 2. Scans & 3. Scan Pages
# ---------------------------------------------------------------------------

def list_scans(user_id: str, status_filter: str | None = None) -> list[ScanResponse]:
    client = require_supabase_client()
    query = client.table("scans").select("*").eq("user_id", user_id)
    if status_filter:
        query = query.eq("status", status_filter)
    res = query.order("created_at", desc=True).execute()
    return [_to_scan(r) for r in (res.data or [])]


def create_scan(user_id: str, payload: ScanCreate) -> ScanResponse:
    client = require_supabase_client()
    if not payload.authorized:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Website testing authorization is required.",
        )

    now = _now_iso()
    merged_config = {
        **payload.scan_config,
        "target_type": payload.target_type,
        "source_name": payload.source_name,
        "page_limit": payload.page_limit,
        "crawl_depth": payload.crawl_depth,
        "viewports": payload.viewports,
    }
    if payload.repo_full_name:
        merged_config["repo_full_name"] = payload.repo_full_name
    if payload.branch:
        merged_config["branch"] = payload.branch

    record = {
        "user_id": user_id,
        "website_url": str(payload.website_url),
        "status": "queued",
        "progress": 0,
        "testing_modules": payload.testing_modules.model_dump(),
        "scan_config": merged_config,
        "authorized_at": now,
        "pages_discovered": 0,
        "pages_tested": 0,
        "pages_skipped": 0,
        "total_issues": 0,
    }
    res = client.table("scans").insert(record).execute()
    return _to_scan(res.data[0])


def get_scan(user_id: str, scan_id: str) -> ScanResponse:
    client = require_supabase_client()
    row = _get_owned_scan_row(client, scan_id, user_id)
    return _to_scan(row)


def cancel_scan(user_id: str, scan_id: str) -> ScanResponse:
    client = require_supabase_client()
    row = _get_owned_scan_row(client, scan_id, user_id)
    if row["status"] in ("completed", "failed", "cancelled"):
        return _to_scan(row)
    res = (
        client.table("scans")
        .update({"status": "cancelled", "completed_at": _now_iso()})
        .eq("id", scan_id)
        .eq("user_id", user_id)
        .execute()
    )
    return _to_scan(res.data[0])


def delete_scan(user_id: str, scan_id: str) -> None:
    client = require_supabase_client()
    _get_owned_scan_row(client, scan_id, user_id)
    derived_screenshots = (
        client.table("scan_screenshots")
        .select("diff_object_path")
        .eq("baseline_scan_id", scan_id)
        .eq("user_id", user_id)
        .execute()
    )
    derived_paths = [
        str(row["diff_object_path"])
        for row in (derived_screenshots.data or [])
        if row.get("diff_object_path")
    ]
    if derived_paths:
        client.storage.from_("scan-screenshots").remove(derived_paths)
    (
        client.table("scan_screenshots")
        .update(
            {
                "baseline_scan_id": None,
                "baseline_object_path": None,
                "diff_object_path": None,
                "changed_percent": None,
            }
        )
        .eq("baseline_scan_id", scan_id)
        .eq("user_id", user_id)
        .execute()
    )
    screenshots_res = (
        client.table("scan_screenshots")
        .select("object_path,diff_object_path")
        .eq("scan_id", scan_id)
        .eq("user_id", user_id)
        .execute()
    )
    object_paths = [
        path
        for row in (screenshots_res.data or [])
        for path in (row.get("object_path"), row.get("diff_object_path"))
        if path
    ]
    if object_paths:
        client.storage.from_("scan-screenshots").remove(object_paths)
    client.table("scans").delete().eq("id", scan_id).eq("user_id", user_id).execute()


def list_scan_pages(user_id: str, scan_id: str) -> list[ScanPageResponse]:
    client = require_supabase_client()
    _get_owned_scan_row(client, scan_id, user_id)
    res = (
        client.table("scan_pages")
        .select("*")
        .eq("scan_id", scan_id)
        .order("page_url", desc=False)
        .execute()
    )
    page_rows = res.data or []
    screenshot_res = (
        client.table("scan_screenshots")
        .select(
            "page_url,viewport,object_path,diff_object_path,baseline_object_path,"
            "baseline_scan_id,changed_percent"
        )
        .eq("scan_id", scan_id)
        .eq("user_id", user_id)
        .execute()
    )
    screenshots_by_page: dict[str, list[ScanScreenshotResponse]] = {}
    storage = client.storage.from_("scan-screenshots")
    screenshot_rows = screenshot_res.data or []
    object_paths = list(
        dict.fromkeys(
            str(path)
            for row in screenshot_rows
            for path in (
                row.get("object_path"),
                row.get("baseline_object_path"),
                row.get("diff_object_path"),
            )
            if path
        )
    )
    signed_urls: dict[str, str] = {}
    if object_paths:
        signed_results = storage.create_signed_urls(object_paths, 3600)
        for result in signed_results:
            path = str(result.get("path") or "")
            signed_url = result.get("signedURL") or result.get("signedUrl")
            if not path or not signed_url:
                raise RuntimeError("Supabase failed to sign a scan screenshot URL.")
            signed_urls[path] = str(signed_url)

    for row in screenshot_rows:
        screenshot_path = str(row["object_path"])
        signed_url = signed_urls.get(screenshot_path)
        if not signed_url:
            raise RuntimeError("Supabase did not return a signed URL for a scan screenshot.")
        baseline_url: str | None = None
        if row.get("baseline_object_path"):
            baseline_url = signed_urls.get(str(row["baseline_object_path"]))
            if not baseline_url:
                raise RuntimeError("Supabase did not return a signed URL for a visual baseline.")
        diff_url: str | None = None
        if row.get("diff_object_path"):
            diff_url = signed_urls.get(str(row["diff_object_path"]))
            if not diff_url:
                raise RuntimeError("Supabase did not return a signed URL for a pixel diff.")
        screenshots_by_page.setdefault(str(row["page_url"]), []).append(
            ScanScreenshotResponse(
                viewport=row["viewport"],
                url=str(signed_url),
                baseline_scan_id=str(row["baseline_scan_id"])
                if row.get("baseline_scan_id")
                else None,
                baseline_url=str(baseline_url) if baseline_url else None,
                diff_url=str(diff_url) if diff_url else None,
                changed_percent=float(row["changed_percent"])
                if row.get("changed_percent") is not None
                else None,
            )
        )
    return [
        _to_scan_page(
            {
                **row,
                "screenshots": screenshots_by_page.get(str(row["page_url"]), []),
            }
        )
        for row in page_rows
    ]


# Scanner internal persistence helpers (called via asyncio.to_thread)

def scanner_get_scan_status(scan_id: str) -> str | None:
    client = require_supabase_client()
    res = client.table("scans").select("status").eq("id", scan_id).limit(1).execute()
    return str(res.data[0]["status"]) if res.data else None


def scanner_update_scan(scan_id: str, fields: dict[str, Any]) -> None:
    if not fields:
        return
    client = require_supabase_client()
    client.table("scans").update(fields).eq("id", scan_id).execute()


def scanner_upsert_source_file(
    *,
    scan_id: str,
    source_url: str,
    source_path: str,
    source_content: str,
) -> bool:
    content_bytes = len(source_content.encode("utf-8"))
    if not source_content or content_bytes > MAX_SOURCE_CONTEXT_FILE_BYTES:
        return False

    client = require_supabase_client()
    scan_res = (
        client.table("scans")
        .select("user_id")
        .eq("id", scan_id)
        .limit(1)
        .execute()
    )
    if not scan_res.data:
        raise ValueError("Cannot store source context for an unknown scan.")

    rows = (
        client.table("scan_source_files")
        .select("source_url,content_bytes")
        .eq("scan_id", scan_id)
        .execute()
        .data
        or []
    )
    existing = next((row for row in rows if row["source_url"] == source_url), None)
    if existing is None and len(rows) >= MAX_SCAN_SOURCE_CONTEXT_FILES:
        return False
    current_total = sum(int(row["content_bytes"]) for row in rows)
    previous_bytes = int(existing["content_bytes"]) if existing else 0
    if current_total - previous_bytes + content_bytes > MAX_SCAN_SOURCE_CONTEXT_BYTES:
        return False

    client.table("scan_source_files").upsert(
        {
            "scan_id": scan_id,
            "user_id": str(scan_res.data[0]["user_id"]),
            "source_url": source_url,
            "source_path": source_path,
            "source_content": source_content,
            "content_bytes": content_bytes,
        },
        on_conflict="scan_id,source_url",
    ).execute()
    return True


def scanner_upsert_scan_page(
    *,
    scan_id: str,
    page_url: str,
    page_title: str | None,
    http_status: int | None,
    page_status: str,
    load_time_ms: int | None,
    issues_count: int,
    tested_at: str | None,
) -> str:
    client = require_supabase_client()
    payload = {
        "scan_id": scan_id,
        "page_url": page_url,
        "page_title": page_title,
        "http_status": http_status,
        "status": page_status,
        "load_time_ms": load_time_ms,
        "issues_count": issues_count,
        "tested_at": tested_at,
    }
    res = (
        client.table("scan_pages")
        .upsert(payload, on_conflict="scan_id,page_url")
        .execute()
    )
    return str(res.data[0]["id"])


def _pixelmatch_result(
    current_image: bytes,
    baseline_image: bytes | None,
) -> dict[str, Any]:
    request = {
        "current": base64.b64encode(current_image).decode("ascii"),
        "baseline": (
            base64.b64encode(baseline_image).decode("ascii")
            if baseline_image is not None
            else None
        ),
    }
    try:
        result = subprocess.run(
            ["node", str(_VISUAL_DIFF_SCRIPT)],
            input=json.dumps(request),
            capture_output=True,
            check=False,
            text=True,
            timeout=60,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise RuntimeError(
            "Pixel comparison could not run. Install Node.js and the backend npm dependencies."
        ) from exc
    if result.returncode != 0:
        raise RuntimeError(f"Pixel comparison failed: {result.stderr[:500]}")
    try:
        decoded = json.loads(result.stdout)
        if not isinstance(decoded, dict):
            raise ValueError("Pixel comparison returned an invalid response.")
        return decoded
    except (json.JSONDecodeError, ValueError) as exc:
        raise RuntimeError("Pixel comparison returned invalid JSON.") from exc


def scanner_store_screenshot(
    *,
    scan_id: str,
    page_url: str,
    viewport: str,
    image_bytes: bytes,
) -> dict[str, Any]:
    client = require_supabase_client()
    scan_res = (
        client.table("scans")
        .select("user_id")
        .eq("id", scan_id)
        .limit(1)
        .execute()
    )
    if not scan_res.data:
        raise RuntimeError("Cannot store a screenshot for a scan that no longer exists.")
    user_id = str(scan_res.data[0]["user_id"])

    previous_scans = (
        client.table("scans")
        .select("id")
        .eq("user_id", user_id)
        .eq("status", "completed")
        .neq("id", scan_id)
        .order("created_at", desc=True)
        .limit(25)
        .execute()
    )
    baseline_row: dict[str, Any] | None = None
    previous_ids = [str(row["id"]) for row in (previous_scans.data or [])]
    if previous_ids:
        previous_screenshot = (
            client.table("scan_screenshots")
            .select("scan_id,object_path")
            .in_("scan_id", previous_ids)
            .eq("user_id", user_id)
            .eq("page_url", page_url)
            .eq("viewport", viewport)
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        if previous_screenshot.data:
            baseline_row = previous_screenshot.data[0]

    baseline_bytes: bytes | None = None
    if baseline_row:
        baseline_bytes = client.storage.from_("scan-screenshots").download(
            str(baseline_row["object_path"])
        )
    comparison = _pixelmatch_result(image_bytes, baseline_bytes)
    changed_percent = comparison.get("changedPercent")
    current_png = base64.b64decode(comparison.get("currentPng") or "")
    if not current_png:
        raise RuntimeError("Pixel comparison returned no current screenshot.")
    diff_bytes = (
        base64.b64decode(comparison["diffPng"])
        if comparison.get("diffPng")
        else None
    )
    if len(current_png) > 4 * 1024 * 1024 or (
        diff_bytes and len(diff_bytes) > 4 * 1024 * 1024
    ):
        raise RuntimeError("A rendered screenshot exceeds the 4 MB storage limit.")

    page_hash = hashlib.sha256(page_url.encode("utf-8")).hexdigest()[:20]
    object_path = f"{user_id}/{scan_id}/{page_hash}-{viewport}.png"
    diff_object_path = (
        f"{user_id}/{scan_id}/{page_hash}-{viewport}-diff.png"
        if diff_bytes
        else None
    )
    storage = client.storage.from_("scan-screenshots")
    storage.upload(
        object_path,
        current_png,
        {"content-type": "image/png", "upsert": "true"},
    )
    try:
        if diff_object_path and diff_bytes:
            storage.upload(
                diff_object_path,
                diff_bytes,
                {"content-type": "image/png", "upsert": "true"},
            )
        client.table("scan_screenshots").upsert(
            {
                "scan_id": scan_id,
                "user_id": user_id,
                "page_url": page_url,
                "viewport": viewport,
                "object_path": object_path,
                "diff_object_path": diff_object_path,
                "baseline_object_path": (
                    str(baseline_row["object_path"]) if baseline_row else None
                ),
                "baseline_scan_id": str(baseline_row["scan_id"]) if baseline_row else None,
                "changed_percent": changed_percent,
            },
            on_conflict="scan_id,page_url,viewport",
        ).execute()
    except Exception:
        storage.remove([path for path in (object_path, diff_object_path) if path])
        raise

    return {
        "baseline_scan_id": str(baseline_row["scan_id"]) if baseline_row else None,
        "changed_percent": changed_percent,
        "dimensions_changed": bool(comparison.get("dimensionsChanged")),
    }


def scanner_insert_finding_and_investigation(
    *,
    scan_id: str,
    page_id: str | None,
    category: str,
    severity: str,
    title: str,
    description: str,
    affected_url: str,
    element_selector: str | None,
    confidence: float,
    probable_cause: str | None,
    impact: str | None,
    recommended_solution: str | None,
    repair_prompt: str | None,
    create_investigation: bool,
) -> str:
    client = require_supabase_client()
    now = _now_iso()
    finding_res = (
        client.table("findings")
        .insert(
            {
                "scan_id": scan_id,
                "page_id": page_id,
                "category": category,
                "severity": severity,
                "title": title,
                "description": description,
                "affected_url": affected_url,
                "element_selector": element_selector,
                "confidence": confidence,
                "status": "open",
                "created_at": now,
                "updated_at": now,
            }
        )
        .execute()
    )
    finding_id = str(finding_res.data[0]["id"])

    if create_investigation and get_nvidia_api_key():
        try:
            ai_res = investigate_finding_with_ai(
                title=title,
                category=category,
                severity=severity,
                description=description,
                affected_url=affected_url,
                element_selector=element_selector,
            )
            client.table("ai_investigations").insert(
                {
                    "finding_id": finding_id,
                    "probable_cause": ai_res["probable_cause"],
                    "impact": ai_res["impact"],
                    "recommended_solution": ai_res["recommended_solution"],
                    "repair_prompt": ai_res["repair_prompt"],
                    "suggested_code": ai_res["suggested_code"],
                    "confidence": ai_res["confidence"],
                    "model_name": ai_res["model_name"],
                    "status": "completed",
                }
            ).execute()
        except Exception:
            pass

    return finding_id


# ---------------------------------------------------------------------------
# 4. Findings & 5. AI Investigations
# ---------------------------------------------------------------------------

def _load_latest_investigations(
    client: Client, finding_ids: list[str]
) -> dict[str, AIInvestigationResponse]:
    if not finding_ids:
        return {}
    res = (
        client.table("ai_investigations")
        .select("*")
        .in_("finding_id", finding_ids)
        .order("created_at", desc=True)
        .execute()
    )
    latest: dict[str, AIInvestigationResponse] = {}
    for row in res.data or []:
        fid = str(row["finding_id"])
        if fid not in latest:
            latest[fid] = _to_investigation(row)
    return latest


def list_findings(
    user_id: str,
    *,
    scan_id: str | None = None,
    category: str | None = None,
    severity: str | None = None,
    status_filter: str | None = None,
) -> list[FindingResponse]:
    client = require_supabase_client()

    if scan_id:
        _get_owned_scan_row(client, scan_id, user_id)
        scan_ids = [scan_id]
    else:
        scans_res = client.table("scans").select("id").eq("user_id", user_id).execute()
        scan_ids = [str(s["id"]) for s in (scans_res.data or [])]
        if not scan_ids:
            return []

    query = client.table("findings").select("*").in_("scan_id", scan_ids)
    if category:
        query = query.eq("category", category)
    if severity:
        query = query.eq("severity", severity)
    if status_filter:
        query = query.eq("status", status_filter)

    res = query.order("created_at", desc=True).execute()
    rows = res.data or []
    latest_map = _load_latest_investigations(client, [str(r["id"]) for r in rows])
    return [_to_finding(r, latest_map.get(str(r["id"]))) for r in rows]


def get_finding(user_id: str, finding_id: str) -> FindingResponse:
    client = require_supabase_client()
    row = _get_owned_finding_row(client, finding_id, user_id)
    latest_map = _load_latest_investigations(client, [finding_id])
    return _to_finding(row, latest_map.get(finding_id))


def update_finding(
    user_id: str, finding_id: str, payload: FindingUpdate
) -> FindingResponse:
    client = require_supabase_client()
    _get_owned_finding_row(client, finding_id, user_id)

    updates: dict[str, Any] = {"updated_at": _now_iso()}
    if payload.status is not None:
        updates["status"] = payload.status
    if payload.element_selector is not None:
        updates["element_selector"] = payload.element_selector

    res = client.table("findings").update(updates).eq("id", finding_id).execute()
    latest_map = _load_latest_investigations(client, [finding_id])
    return _to_finding(res.data[0], latest_map.get(finding_id))


def list_investigations(user_id: str, finding_id: str) -> list[AIInvestigationResponse]:
    client = require_supabase_client()
    _get_owned_finding_row(client, finding_id, user_id)
    res = (
        client.table("ai_investigations")
        .select("*")
        .eq("finding_id", finding_id)
        .order("created_at", desc=True)
        .execute()
    )
    return [_to_investigation(r) for r in (res.data or [])]


def create_investigation(
    user_id: str, finding_id: str, payload: AIInvestigationCreate
) -> AIInvestigationResponse:
    client = require_supabase_client()
    _get_owned_finding_row(client, finding_id, user_id)

    res = (
        client.table("ai_investigations")
        .insert(
            {
                "finding_id": finding_id,
                "probable_cause": payload.probable_cause,
                "impact": payload.impact,
                "recommended_solution": payload.recommended_solution,
                "repair_prompt": payload.repair_prompt,
                "suggested_code": payload.suggested_code,
                "confidence": payload.confidence,
                "model_name": payload.model_name,
                "status": payload.status,
            }
        )
        .execute()
    )
    return _to_investigation(res.data[0])


def generate_investigation_for_finding(
    user_id: str, finding_id: str
) -> AIInvestigationResponse:
    """Run a real NVIDIA NIM AI investigation for a finding and persist it."""
    client = require_supabase_client()
    finding = _get_owned_finding_row(client, finding_id, user_id)

    ai_res = investigate_finding_with_ai(
        title=str(finding["title"]),
        category=str(finding["category"]),
        severity=str(finding["severity"]),
        description=str(finding["description"]),
        affected_url=str(finding["affected_url"]),
        element_selector=finding.get("element_selector"),
    )

    res = (
        client.table("ai_investigations")
        .insert(
            {
                "finding_id": finding_id,
                "probable_cause": ai_res["probable_cause"],
                "impact": ai_res["impact"],
                "recommended_solution": ai_res["recommended_solution"],
                "repair_prompt": ai_res["repair_prompt"],
                "suggested_code": ai_res["suggested_code"],
                "confidence": ai_res["confidence"],
                "model_name": ai_res["model_name"],
                "status": "completed",
            }
        )
        .execute()
    )
    return _to_investigation(res.data[0])


# ---------------------------------------------------------------------------
# 6. Connected GitHub Repositories
# ---------------------------------------------------------------------------

def list_repositories(user_id: str) -> list[RepositoryResponse]:
    client = require_supabase_client()
    res = (
        client.table("repositories")
        .select("*")
        .eq("user_id", user_id)
        .order("connected_at", desc=True)
        .execute()
    )
    return [_to_repository(r) for r in (res.data or [])]


def connect_repository(user_id: str, payload: RepositoryCreate) -> RepositoryResponse:
    client = require_supabase_client()
    res = (
        client.table("repositories")
        .upsert(
            {
                "user_id": user_id,
                "github_repo_id": payload.github_repo_id,
                "owner": payload.owner,
                "repo_name": payload.repo_name,
                "repo_url": str(payload.repo_url),
                "default_branch": payload.default_branch,
                "installation_id": payload.installation_id,
            },
            on_conflict="user_id,github_repo_id",
        )
        .execute()
    )
    return _to_repository(res.data[0])


def delete_repository(user_id: str, repo_id: str) -> None:
    client = require_supabase_client()
    res = (
        client.table("repositories")
        .select("id")
        .eq("id", repo_id)
        .eq("user_id", user_id)
        .limit(1)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found")
    client.table("repositories").delete().eq("id", repo_id).eq("user_id", user_id).execute()


# ---------------------------------------------------------------------------
# 7. AI Repairs & 8. Repair History
# ---------------------------------------------------------------------------

def _load_repair_histories(
    client: Client, repair_ids: list[str]
) -> dict[str, list[RepairHistoryResponse]]:
    if not repair_ids:
        return {}
    res = (
        client.table("repair_history")
        .select("*")
        .in_("repair_id", repair_ids)
        .order("created_at", desc=False)
        .execute()
    )
    grouped: dict[str, list[RepairHistoryResponse]] = {}
    for row in res.data or []:
        rid = str(row["repair_id"])
        grouped.setdefault(rid, []).append(_to_repair_history(row))
    return grouped


def list_repairs(
    user_id: str,
    *,
    finding_id: str | None = None,
    status_filter: str | None = None,
) -> list[RepairResponse]:
    client = require_supabase_client()

    if finding_id:
        finding = _get_owned_finding_row(client, finding_id, user_id)
        finding_map = {str(finding["id"]): finding}
        finding_ids = [finding_id]
    else:
        owned_findings = list_findings(user_id)
        if not owned_findings:
            return []
        finding_map = {f.id: {"id": f.id, "title": f.title} for f in owned_findings}
        finding_ids = [f.id for f in owned_findings]

    query = client.table("repairs").select("*").in_("finding_id", finding_ids)
    if status_filter:
        query = query.eq("status", status_filter)
    res = query.order("created_at", desc=True).execute()
    rows = res.data or []
    histories = _load_repair_histories(client, [str(r["id"]) for r in rows])

    repos_res = client.table("repositories").select("id,owner,repo_name").eq("user_id", user_id).execute()
    repo_names = {
        str(r["id"]): f"{r['owner']}/{r['repo_name']}" for r in (repos_res.data or [])
    }

    return [
        _to_repair(
            row,
            finding_title=finding_map.get(str(row["finding_id"]), {}).get("title"),
            repository_name=repo_names.get(str(row.get("repository_id"))),
            history=histories.get(str(row["id"]), []),
        )
        for row in rows
    ]


def create_repair(user_id: str, payload: RepairCreate) -> RepairResponse:
    client = require_supabase_client()
    finding = _get_owned_finding_row(client, payload.finding_id, user_id)

    repo_name: str | None = None
    repo_row: dict[str, Any] | None = None
    if payload.repository_id:
        repo_res = (
            client.table("repositories")
            .select("*")
            .eq("id", payload.repository_id)
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )
        if not repo_res.data:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found"
            )
        repo_row = repo_res.data[0]
        repo_name = f"{repo_row['owner']}/{repo_row['repo_name']}"

    patch_diff = payload.patch_diff
    explanation = payload.explanation
    files_changed = list(payload.files_changed)
    source_context_available = False

    if not patch_diff or not explanation:
        latest_inv = _load_latest_investigations(client, [payload.finding_id]).get(
            payload.finding_id
        )
        target_file = files_changed[0] if files_changed else None
        file_content: str | None = None
        source_res = (
            client.table("scan_source_files")
            .select("source_path,source_content")
            .eq("scan_id", str(finding["scan_id"]))
            .eq("user_id", user_id)
            .eq("source_url", str(finding["affected_url"]))
            .limit(1)
            .execute()
        )
        if source_res.data:
            source_row = source_res.data[0]
            source_path = str(source_row["source_path"])
            if not target_file or target_file == source_path:
                target_file = source_path
                file_content = str(source_row["source_content"])
        if repo_row and target_file:
            if file_content is None:
                file_content, _ = fetch_file_content(
                    repo_row["owner"],
                    repo_row["repo_name"],
                    target_file,
                    payload.base_branch or repo_row.get("default_branch") or "main",
                )
        source_context_available = bool(target_file and file_content)
        ai_repair = generate_repair_with_ai(
            title=str(finding["title"]),
            category=str(finding["category"]),
            severity=str(finding["severity"]),
            description=str(finding["description"]),
            affected_url=str(finding["affected_url"]),
            element_selector=finding.get("element_selector"),
            recommended_solution=latest_inv.recommended_solution if latest_inv else None,
            repo_full_name=repo_name,
            target_file_path=target_file,
            file_content=file_content,
        )
        if not patch_diff:
            patch_diff = ai_repair["patch_diff"]
        if not explanation:
            explanation = ai_repair["explanation"]
        if not files_changed and ai_repair["files_changed"]:
            files_changed = ai_repair["files_changed"]
        source_context_available = bool(target_file and file_content)

    initial_status = "awaiting_approval" if payload.repair_mode == "github" else "suggested"
    repair_res = (
        client.table("repairs")
        .insert(
            {
                "finding_id": payload.finding_id,
                "repository_id": payload.repository_id,
                "repair_mode": payload.repair_mode,
                "base_branch": payload.base_branch,
                "repair_branch": payload.repair_branch,
                "patch_diff": patch_diff,
                "files_changed": files_changed,
                "explanation": explanation,
                "status": initial_status,
                "source_context_available": source_context_available,
            }
        )
        .execute()
    )
    repair_row = repair_res.data[0]
    repair_id = str(repair_row["id"])

    history_res = (
        client.table("repair_history")
        .insert(
            {
                "repair_id": repair_id,
                "action": "repair_created",
                "previous_status": None,
                "new_status": initial_status,
                "performed_by": user_id,
            }
        )
        .execute()
    )

    if finding["status"] == "open":
        client.table("findings").update(
            {"status": "repair_suggested", "updated_at": _now_iso()}
        ).eq("id", payload.finding_id).execute()

    return _to_repair(
        repair_row,
        finding_title=finding.get("title"),
        repository_name=repo_name,
        history=[_to_repair_history(h) for h in (history_res.data or [])],
    )


def get_repair(user_id: str, repair_id: str) -> RepairResponse:
    client = require_supabase_client()
    repair_row, finding_row = _get_owned_repair_row(client, repair_id, user_id)
    histories = _load_repair_histories(client, [repair_id])
    return _to_repair(
        repair_row,
        finding_title=finding_row.get("title"),
        history=histories.get(repair_id, []),
    )


def update_repair(
    user_id: str, repair_id: str, payload: RepairUpdate
) -> RepairResponse:
    client = require_supabase_client()
    repair_row, finding_row = _get_owned_repair_row(client, repair_id, user_id)
    now = _now_iso()

    prev_status = str(repair_row["status"])
    new_status = payload.status or prev_status

    updates: dict[str, Any] = {"status": new_status}
    if payload.base_commit_sha is not None:
        updates["base_commit_sha"] = payload.base_commit_sha
    if payload.repair_commit_sha is not None:
        updates["repair_commit_sha"] = payload.repair_commit_sha
    if payload.patch_diff is not None:
        updates["patch_diff"] = payload.patch_diff
    if payload.files_changed is not None:
        updates["files_changed"] = payload.files_changed
    if payload.explanation is not None:
        updates["explanation"] = payload.explanation
    if payload.pull_request_url is not None:
        updates["pull_request_url"] = payload.pull_request_url
    if new_status == "approved" and not repair_row.get("approved_at"):
        updates["approved_at"] = now
    if new_status == "verified" and not repair_row.get("verified_at"):
        updates["verified_at"] = now

    verification_result = payload.verification_result

    # Real GitHub branch + commit + PR creation on approval/apply
    if (
        repair_row.get("repair_mode") == "github"
        and new_status in ("approved", "applied")
        and not repair_row.get("pull_request_url")
    ):
        repo_id = repair_row.get("repository_id")
        if not repo_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Connect a GitHub repository before approving a GitHub repair.",
            )
        repo_res = (
            client.table("repositories")
            .select("*")
            .eq("id", str(repo_id))
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )
        if not repo_res.data:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found"
            )
        repo_row = repo_res.data[0]
        base_branch = str(repair_row.get("base_branch") or repo_row.get("default_branch") or "main")
        repair_branch = str(
            repair_row.get("repair_branch") or f"bughunter/fix-{repair_id[:8]}"
        )
        files = repair_row.get("files_changed") or []
        target_file = str(files[0]) if files else None
        patch_text = str(
            updates.get("patch_diff") or repair_row.get("patch_diff") or ""
        )
        explanation_text = str(
            updates.get("explanation") or repair_row.get("explanation") or ""
        )

        commit_content = (
            f"# BugHunter AI Repair\n\n"
            f"**Finding:** {finding_row.get('title')}\n"
            f"**URL:** {finding_row.get('affected_url')}\n\n"
            f"## Explanation\n{explanation_text}\n\n"
            f"## Patch Diff\n```diff\n{patch_text}\n```\n"
        )
        if target_file:
            existing_content, _ = fetch_file_content(
                repo_row["owner"], repo_row["repo_name"], target_file, base_branch
            )
            if existing_content is not None and get_nvidia_api_key():
                ai_file = generate_repair_with_ai(
                    title=str(finding_row["title"]),
                    category=str(finding_row["category"]),
                    severity=str(finding_row["severity"]),
                    description=str(finding_row["description"]),
                    affected_url=str(finding_row["affected_url"]),
                    element_selector=finding_row.get("element_selector"),
                    recommended_solution=explanation_text,
                    repo_full_name=f"{repo_row['owner']}/{repo_row['repo_name']}",
                    target_file_path=target_file,
                    file_content=existing_content,
                )
                if ai_file.get("updated_file_content"):
                    commit_content = ai_file["updated_file_content"]

        pr_info = create_repair_branch_and_pr(
            owner=repo_row["owner"],
            repo=repo_row["repo_name"],
            base_branch=base_branch,
            repair_branch=repair_branch,
            title=str(finding_row.get("title") or "Automated fix"),
            body=f"{explanation_text}\n\nGenerated by BugHunter AI for finding `{finding_row['id']}`.",
            target_file_path=target_file if commit_content != "" and target_file and not commit_content.startswith("# BugHunter AI Repair") else None,
            file_content=commit_content,
        )
        updates["base_commit_sha"] = pr_info["base_commit_sha"]
        updates["repair_commit_sha"] = pr_info["repair_commit_sha"]
        updates["repair_branch"] = pr_info["repair_branch"]
        updates["pull_request_url"] = pr_info["pull_request_url"]

    # Real HTTP verification check when marking verified
    if new_status == "verified" and not verification_result:
        affected_url = str(finding_row.get("affected_url") or "")
        if affected_url.startswith(("http://", "https://")) and "uploaded-source.local" not in affected_url:
            try:
                with httpx.Client(timeout=10.0, follow_redirects=True) as http_client:
                    check_resp = http_client.get(affected_url)
                verification_result = {
                    "result": "Passed" if check_resp.status_code < 400 else "Failed",
                    "http_status": check_resp.status_code,
                    "checked_url": affected_url,
                }
            except httpx.HTTPError as exc:
                verification_result = {
                    "result": "Failed",
                    "error": str(exc),
                    "checked_url": affected_url,
                }

    updated_res = (
        client.table("repairs").update(updates).eq("id", repair_id).execute()
    )

    client.table("repair_history").insert(
        {
            "repair_id": repair_id,
            "action": payload.action or f"status_{new_status}",
            "previous_status": prev_status,
            "new_status": new_status,
            "verification_result": verification_result,
            "performed_by": user_id,
        }
    ).execute()

    if new_status == "verified":
        client.table("findings").update(
            {"status": "resolved", "updated_at": now}
        ).eq("id", str(repair_row["finding_id"])).execute()

    histories = _load_repair_histories(client, [repair_id])
    return _to_repair(
        updated_res.data[0],
        finding_title=finding_row.get("title"),
        history=histories.get(repair_id, []),
    )


def list_repair_history(user_id: str, repair_id: str) -> list[RepairHistoryResponse]:
    client = require_supabase_client()
    _get_owned_repair_row(client, repair_id, user_id)
    histories = _load_repair_histories(client, [repair_id])
    return histories.get(repair_id, [])


# ---------------------------------------------------------------------------
# Overview Stats (Per-User)
# ---------------------------------------------------------------------------

def get_overview_stats(user_id: str) -> OverviewStats:
    scans = list_scans(user_id)
    findings = list_findings(user_id)
    repairs = list_repairs(user_id)

    domains = {
        urlparse(scan.website_url).netloc
        for scan in scans
        if scan.website_url and scan.scan_config.get("target_type", "website") == "website"
    }
    return OverviewStats(
        total_scans=len(scans),
        active_scans=sum(1 for s in scans if s.status in ("queued", "running")),
        completed_scans=sum(1 for s in scans if s.status == "completed"),
        websites_tested=len(domains),
        total_findings=len(findings),
        open_findings=sum(
            1 for f in findings if f.status in ("open", "investigating", "repair_suggested")
        ),
        critical_findings=sum(
            1 for f in findings if f.severity == "critical" and f.status != "false_positive"
        ),
        high_findings=sum(
            1 for f in findings if f.severity == "high" and f.status != "false_positive"
        ),
        total_repairs=len(repairs),
        verified_repairs=sum(1 for r in repairs if r.status == "verified"),
    )


def _is_transient_transport_error(exc: BaseException) -> bool:
    """Return True when an exception looks like a transient socket or HTTP transport error."""
    if isinstance(exc, HTTPException):
        return False
    if isinstance(exc, (OSError, httpx.TransportError, httpx.TimeoutException)):
        return True
    err_no = getattr(exc, "errno", None)
    if err_no in (errno.EAGAIN, getattr(errno, "EWOULDBLOCK", errno.EAGAIN)):
        return True
    return "resource temporarily unavailable" in str(exc).lower()


def _run_with_transient_retry(fn: Any, *args: Any, **kwargs: Any) -> Any:
    """Execute a synchronous DB call with brief backoff and client reset on transient transport errors."""
    last_exc: BaseException | None = None
    for attempt in range(3):
        try:
            return fn(*args, **kwargs)
        except Exception as exc:
            if not _is_transient_transport_error(exc) or attempt == 2:
                raise
            last_exc = exc
            reset_supabase_client()
            time.sleep(0.15 * (attempt + 1))
    if last_exc is not None:  # pragma: no cover - defensive fallback
        raise last_exc


# Async wrapper helper for non-blocking execution in async routes/background tasks
async def run_db(fn: Any, *args: Any, **kwargs: Any) -> Any:
    return await asyncio.to_thread(_run_with_transient_retry, fn, *args, **kwargs)
