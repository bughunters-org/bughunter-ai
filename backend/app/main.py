import asyncio
import json
import sqlite3
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from urllib.parse import urlparse
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from .db import get_connection, init_db
from .scanner import default_modules, run_scan_job
from .schemas import (
    FindingResponse,
    FindingUpdate,
    OverviewStats,
    RepairCreate,
    RepairResponse,
    RepairUpdate,
    ScanCreate,
    ScanResponse,
)

# Keep references to active background tasks so they are not garbage-collected
_ACTIVE_TASKS: set[asyncio.Task] = set()


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield
    for task in list(_ACTIVE_TASKS):
        task.cancel()


app = FastAPI(
    title="BugHunter AI Backend",
    version="0.2.0",
    description="FastAPI backend for BugHunter AI with SQLite persistence and live website scanning",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _row_to_scan(row: sqlite3.Row) -> ScanResponse:
    return ScanResponse(
        id=row["id"],
        website_url=row["website_url"],
        website_domain=row["website_domain"],
        started_at=row["started_at"],
        completed_at=row["completed_at"],
        pages_tested=row["pages_tested"],
        pages_discovered=row["pages_discovered"],
        pages_skipped=row["pages_skipped"],
        page_limit=row["page_limit"],
        crawl_depth=row["crawl_depth"],
        viewports=json.loads(row["viewports_json"]),
        issues_found=row["issues_found"],
        status=row["status"],
        repo_full_name=row["repo_full_name"],
        branch=row["branch"],
        modules=json.loads(row["modules_json"]),
        error_message=row["error_message"],
    )


def _row_to_finding(row: sqlite3.Row) -> FindingResponse:
    return FindingResponse(
        id=row["id"],
        scan_id=row["scan_id"],
        title=row["title"],
        category=row["category"],
        severity=row["severity"],
        page_url=row["page_url"],
        confidence=row["confidence"],
        status=row["status"],
        detected_at=row["detected_at"],
        description=row["description"],
        confirmed_evidence=json.loads(row["evidence_json"]),
        ai_hypothesis=json.loads(row["hypothesis_json"]),
    )


def _row_to_repair(row: sqlite3.Row) -> RepairResponse:
    diff_raw = row["diff_lines_json"]
    return RepairResponse(
        id=row["id"],
        finding_id=row["finding_id"],
        finding_title=row["finding_title"],
        mode=row["mode"],
        repository=row["repository"],
        original_branch=row["original_branch"],
        repair_branch=row["repair_branch"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        status=row["status"],
        verification_result=row["verification_result"],
        pr_url=row["pr_url"],
        file_path=row["file_path"],
        diff_lines=json.loads(diff_raw) if diff_raw else None,
        prompt_text=row["prompt_text"],
        timeline=json.loads(row["timeline_json"]),
    )


@app.get("/")
def root() -> dict[str, str]:
    return {"service": "bughunter-ai-backend", "status": "running"}


@app.get("/health")
def health_check() -> dict[str, str]:
    with get_connection() as conn:
        conn.execute("SELECT 1")
    return {"status": "ok", "database": "connected"}


@app.get("/api/overview", response_model=OverviewStats)
def get_overview() -> OverviewStats:
    with get_connection() as conn:
        scan_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_scans,
                SUM(CASE WHEN status IN ('queued', 'running') THEN 1 ELSE 0 END) AS active_scans,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_scans
            FROM scans
            """
        ).fetchone()
        finding_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_findings,
                SUM(CASE WHEN status IN ('open', 'investigating', 'repair_ready') THEN 1 ELSE 0 END) AS open_findings,
                SUM(CASE WHEN severity = 'critical' AND status != 'dismissed' THEN 1 ELSE 0 END) AS critical_findings,
                SUM(CASE WHEN severity = 'high' AND status != 'dismissed' THEN 1 ELSE 0 END) AS high_findings
            FROM findings
            """
        ).fetchone()
        repair_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_repairs,
                SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END) AS verified_repairs
            FROM repairs
            """
        ).fetchone()

    return OverviewStats(
        total_scans=scan_row["total_scans"] or 0,
        active_scans=scan_row["active_scans"] or 0,
        completed_scans=scan_row["completed_scans"] or 0,
        total_findings=finding_row["total_findings"] or 0,
        open_findings=finding_row["open_findings"] or 0,
        critical_findings=finding_row["critical_findings"] or 0,
        high_findings=finding_row["high_findings"] or 0,
        total_repairs=repair_row["total_repairs"] or 0,
        verified_repairs=repair_row["verified_repairs"] or 0,
    )


@app.get("/api/scans", response_model=list[ScanResponse])
def list_scans(status: str | None = Query(default=None)) -> list[ScanResponse]:
    with get_connection() as conn:
        if status:
            rows = conn.execute(
                "SELECT * FROM scans WHERE status = ? ORDER BY started_at DESC",
                (status,),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM scans ORDER BY started_at DESC").fetchall()
    return [_row_to_scan(r) for r in rows]


@app.post("/api/scans", response_model=ScanResponse, status_code=201)
async def create_scan(payload: ScanCreate) -> ScanResponse:
    scan_id = f"scan-{uuid4().hex[:8]}"
    url_str = str(payload.website_url)
    domain = urlparse(url_str).netloc
    now = datetime.now(timezone.utc).isoformat()
    modules = default_modules()

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO scans (
                id, website_url, website_domain, started_at,
                pages_tested, pages_discovered, pages_skipped,
                page_limit, crawl_depth, viewports_json,
                issues_found, status, repo_full_name, branch, modules_json
            ) VALUES (?, ?, ?, ?, 0, 1, 0, ?, ?, ?, 0, 'queued', ?, ?, ?)
            """,
            (
                scan_id,
                url_str,
                domain,
                now,
                payload.page_limit,
                payload.crawl_depth,
                json.dumps(payload.viewports),
                payload.repo_full_name,
                payload.branch,
                json.dumps([m.model_dump() for m in modules]),
            ),
        )
        row = conn.execute("SELECT * FROM scans WHERE id = ?", (scan_id,)).fetchone()

    task = asyncio.create_task(
        run_scan_job(
            scan_id=scan_id,
            start_url=url_str,
            page_limit=payload.page_limit,
            crawl_depth=payload.crawl_depth,
            viewports=payload.viewports,
        )
    )
    _ACTIVE_TASKS.add(task)
    task.add_done_callback(_ACTIVE_TASKS.discard)

    return _row_to_scan(row)


@app.get("/api/scans/{scan_id}", response_model=ScanResponse)
def get_scan(scan_id: str) -> ScanResponse:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM scans WHERE id = ?", (scan_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Scan not found")
    return _row_to_scan(row)


@app.delete("/api/scans/{scan_id}", status_code=204)
def delete_scan(scan_id: str) -> None:
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM scans WHERE id = ?", (scan_id,))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Scan not found")


@app.get("/api/findings", response_model=list[FindingResponse])
def list_findings(
    scan_id: str | None = Query(default=None),
    category: str | None = Query(default=None),
    severity: str | None = Query(default=None),
    status: str | None = Query(default=None),
) -> list[FindingResponse]:
    clauses: list[str] = []
    params: list[object] = []
    if scan_id:
        clauses.append("scan_id = ?")
        params.append(scan_id)
    if category:
        clauses.append("category = ?")
        params.append(category)
    if severity:
        clauses.append("severity = ?")
        params.append(severity)
    if status:
        clauses.append("status = ?")
        params.append(status)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with get_connection() as conn:
        rows = conn.execute(
            f"SELECT * FROM findings {where_sql} ORDER BY detected_at DESC",
            params,
        ).fetchall()
    return [_row_to_finding(r) for r in rows]


@app.get("/api/findings/{finding_id}", response_model=FindingResponse)
def get_finding(finding_id: str) -> FindingResponse:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM findings WHERE id = ?", (finding_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Finding not found")
    return _row_to_finding(row)


@app.patch("/api/findings/{finding_id}", response_model=FindingResponse)
def update_finding(finding_id: str, payload: FindingUpdate) -> FindingResponse:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM findings WHERE id = ?", (finding_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Finding not found")

        new_status = payload.status or row["status"]
        hypothesis = json.loads(row["hypothesis_json"])
        if payload.recommended_solution is not None:
            hypothesis["recommended_solution"] = payload.recommended_solution
        if payload.probable_cause is not None:
            hypothesis["probable_cause"] = payload.probable_cause

        conn.execute(
            "UPDATE findings SET status = ?, hypothesis_json = ? WHERE id = ?",
            (new_status, json.dumps(hypothesis), finding_id),
        )
        updated = conn.execute("SELECT * FROM findings WHERE id = ?", (finding_id,)).fetchone()
    return _row_to_finding(updated)


@app.get("/api/repairs", response_model=list[RepairResponse])
def list_repairs(
    finding_id: str | None = Query(default=None),
    status: str | None = Query(default=None),
) -> list[RepairResponse]:
    clauses: list[str] = []
    params: list[object] = []
    if finding_id:
        clauses.append("finding_id = ?")
        params.append(finding_id)
    if status:
        clauses.append("status = ?")
        params.append(status)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with get_connection() as conn:
        rows = conn.execute(
            f"SELECT * FROM repairs {where_sql} ORDER BY created_at DESC",
            params,
        ).fetchall()
    return [_row_to_repair(r) for r in rows]


@app.post("/api/repairs", response_model=RepairResponse, status_code=201)
def create_repair(payload: RepairCreate) -> RepairResponse:
    repair_id = f"repair-{uuid4().hex[:8]}"
    now = datetime.now(timezone.utc).isoformat()

    with get_connection() as conn:
        finding = conn.execute(
            "SELECT id, title FROM findings WHERE id = ?",
            (payload.finding_id,),
        ).fetchone()
        if not finding:
            raise HTTPException(status_code=404, detail="Finding not found")

        timeline = [
            {
                "timestamp": now,
                "event": "repair_created",
                "detail": f"Created {payload.mode} repair workflow",
            }
        ]
        conn.execute(
            """
            INSERT INTO repairs (
                id, finding_id, finding_title, mode, repository,
                original_branch, repair_branch, created_at, updated_at,
                status, verification_result, file_path, prompt_text, timeline_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                repair_id,
                finding["id"],
                finding["title"],
                payload.mode,
                payload.repository,
                payload.original_branch,
                payload.repair_branch,
                now,
                now,
                "suggested",
                "Not Run",
                payload.file_path,
                payload.prompt_text,
                json.dumps(timeline),
            ),
        )
        conn.execute(
            "UPDATE findings SET status = 'repair_ready' WHERE id = ? AND status = 'open'",
            (finding["id"],),
        )
        row = conn.execute("SELECT * FROM repairs WHERE id = ?", (repair_id,)).fetchone()
    return _row_to_repair(row)


@app.get("/api/repairs/{repair_id}", response_model=RepairResponse)
def get_repair(repair_id: str) -> RepairResponse:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM repairs WHERE id = ?", (repair_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Repair not found")
    return _row_to_repair(row)


@app.patch("/api/repairs/{repair_id}", response_model=RepairResponse)
def update_repair(repair_id: str, payload: RepairUpdate) -> RepairResponse:
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM repairs WHERE id = ?", (repair_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Repair not found")

        new_status = payload.status or row["status"]
        new_verification = payload.verification_result or row["verification_result"]
        new_pr_url = payload.pr_url if payload.pr_url is not None else row["pr_url"]
        timeline = json.loads(row["timeline_json"])
        timeline.append(
            {
                "timestamp": now,
                "event": f"status_{new_status}",
                "detail": payload.timeline_note or f"Updated status to {new_status}",
            }
        )

        conn.execute(
            """
            UPDATE repairs
            SET status = ?, verification_result = ?, pr_url = ?, updated_at = ?, timeline_json = ?
            WHERE id = ?
            """,
            (
                new_status,
                new_verification,
                new_pr_url,
                now,
                json.dumps(timeline),
                repair_id,
            ),
        )
        if new_status == "verified":
            conn.execute(
                "UPDATE findings SET status = 'verified' WHERE id = ?",
                (row["finding_id"],),
            )
        updated = conn.execute("SELECT * FROM repairs WHERE id = ?", (repair_id,)).fetchone()
    return _row_to_repair(updated)
