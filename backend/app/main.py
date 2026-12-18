import asyncio
import json
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

from .auth import AuthenticatedUser, get_current_user
from .config import load_backend_env
from .db import (
    cancel_scan,
    connect_repository,
    create_investigation,
    create_repair,
    create_scan,
    delete_repository,
    delete_scan,
    generate_investigation_for_finding,
    get_finding,
    get_or_create_profile,
    get_or_create_user_settings,
    get_overview_stats,
    get_repair,
    get_scan,
    list_findings,
    list_investigations,
    list_repair_history,
    list_repairs,
    list_repositories,
    list_scan_pages,
    list_scans,
    run_db,
    update_finding,
    update_profile,
    update_repair,
    update_user_settings,
)
from .scan_events import scan_event_bus
from .scanner import run_scan_job
from .screenshot_service import (
    compare_screenshots_with_pixelmatch,
    temp_screenshot_store,
    to_data_url,
)
from .source_scanner import (
    MAX_ARCHIVE_BYTES,
    parse_github_repository,
    run_source_scan_job,
    validate_source_archive,
)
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
    ScanResponse,
    TestingModulesConfig,
    UserSettingsResponse,
    UserSettingsUpdate,
    VisualCompareResponse,
)
from .supabase_client import is_supabase_configured
from .visual_tester import TargetValidationError, VIEWPORT_SPECS, validate_scan_target_url

# Keep references to active background scan tasks so they are not garbage-collected
_ACTIVE_TASKS: set[asyncio.Task] = set()


@asynccontextmanager
async def lifespan(_: FastAPI):
    load_backend_env()
    yield
    for task in list(_ACTIVE_TASKS):
        task.cancel()
    temp_screenshot_store.cleanup_all()


app = FastAPI(
    title="BugHunter AI Backend",
    version="0.3.0",
    description="FastAPI backend for BugHunter AI backed by Supabase Auth & PostgreSQL",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://bughunter-ai-x6zz.onrender.com",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def limit_upload_request_size(request: Request, call_next):
    if request.url.path == "/api/scans/upload":
        content_length = request.headers.get("content-length")
        if content_length:
            if not content_length.isdigit():
                return JSONResponse(
                    status_code=400,
                    content={"detail": "Invalid Content-Length header."},
                )
            if int(content_length) > MAX_ARCHIVE_BYTES + 1024 * 1024:
                return JSONResponse(
                    status_code=413,
                    content={"detail": "The ZIP upload request exceeds the size limit."},
                )
    return await call_next(request)


@app.get("/")
def root() -> dict[str, str]:
    return {"service": "bughunter-ai-backend", "status": "running"}


@app.get("/health")
def health_check() -> dict[str, object]:
    configured = is_supabase_configured()
    return {
        "status": "ok",
        "supabase_configured": configured,
        "database": "supabase-postgres" if configured else "unconfigured",
    }


# ---------------------------------------------------------------------------
# Profile & Settings
# ---------------------------------------------------------------------------

@app.get("/api/profile", response_model=ProfileResponse)
async def get_my_profile(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ProfileResponse:
    return await run_db(get_or_create_profile, current_user)


@app.patch("/api/profile", response_model=ProfileResponse)
async def patch_my_profile(
    payload: ProfileUpdate,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ProfileResponse:
    return await run_db(update_profile, current_user, payload)


@app.get("/api/settings", response_model=UserSettingsResponse)
async def get_my_settings(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> UserSettingsResponse:
    return await run_db(get_or_create_user_settings, current_user.id)


@app.patch("/api/settings", response_model=UserSettingsResponse)
async def patch_my_settings(
    payload: UserSettingsUpdate,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> UserSettingsResponse:
    return await run_db(update_user_settings, current_user.id, payload)


# ---------------------------------------------------------------------------
# Overview
# ---------------------------------------------------------------------------

@app.get("/api/overview", response_model=OverviewStats)
async def get_overview(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> OverviewStats:
    return await run_db(get_overview_stats, current_user.id)


# ---------------------------------------------------------------------------
# Scans & Scan Pages
# ---------------------------------------------------------------------------

@app.get("/api/scans", response_model=list[ScanResponse])
async def get_scans(
    status: str | None = Query(default=None),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[ScanResponse]:
    return await run_db(list_scans, current_user.id, status)


@app.post("/api/scans", response_model=ScanResponse, status_code=201)
async def post_scan(payload: ScanCreate, current_user: AuthenticatedUser = Depends(get_current_user)) -> ScanResponse:
    if payload.target_type == "upload":
        raise HTTPException(
            status_code=400,
            detail="Upload scans must use the /api/scans/upload endpoint.",
        )

    if payload.target_type == "website":
        try:
            validate_scan_target_url(str(payload.website_url))
        except TargetValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    if payload.target_type == "github":
        try:
            owner, repository = parse_github_repository(
                payload.repo_full_name or str(payload.website_url)
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        repo_full_name = f"{owner}/{repository}"
        payload = ScanCreate(
            website_url=f"https://github.com/{repo_full_name}",
            target_type="github",
            source_name=repo_full_name,
            testing_modules=payload.testing_modules,
            scan_config=payload.scan_config,
            authorized=payload.authorized,
            page_limit=payload.page_limit,
            crawl_depth=payload.crawl_depth,
            viewports=payload.viewports,
            repo_full_name=repo_full_name,
            branch=payload.branch,
        )

    scan = await run_db(create_scan, current_user.id, payload)

    if payload.target_type == "website":
        try:
            validate_scan_target_url(str(payload.website_url))
        except TargetValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    if payload.target_type == "github":
        task = asyncio.create_task(
            run_source_scan_job(
                scan_id=scan.id,
                source_type="github",
                archive_bytes=None,
                source_name=payload.source_name or payload.repo_full_name or "GitHub repository",
                repository=payload.repo_full_name,
                branch=payload.branch,
                viewports=payload.viewports,
                testing_modules=scan.testing_modules,
            )
        )
    else:
        task = asyncio.create_task(
            run_scan_job(
                scan_id=scan.id,
                start_url=scan.website_url,
                page_limit=payload.page_limit,
                crawl_depth=payload.crawl_depth,
                viewports=payload.viewports,
                testing_modules=scan.testing_modules,
            )
        )
    _ACTIVE_TASKS.add(task)
    task.add_done_callback(_ACTIVE_TASKS.discard)

    return scan


@app.post("/api/scans/upload", response_model=ScanResponse, status_code=201)
async def post_uploaded_scan(
    file: UploadFile = File(...),
    authorized: bool = Form(...),
    page_limit: int = Form(default=25, ge=1, le=100),
    crawl_depth: int = Form(default=3, ge=1, le=5),
    viewports: str = Form(default="desktop,tablet,mobile"),
    functional: bool = Form(default=True),
    visual: bool = Form(default=True),
    security: bool = Form(default=True),
    accessibility: bool = Form(default=True),
    ai_investigation: bool = Form(default=True),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ScanResponse:
    filename = (file.filename or "source.zip").replace("\\", "/").rsplit("/", 1)[-1]
    if len(filename) > 255:
        await file.close()
        raise HTTPException(status_code=400, detail="The ZIP filename is too long.")
    if not filename.lower().endswith(".zip"):
        await file.close()
        raise HTTPException(status_code=400, detail="Upload a ZIP archive.")

    try:
        archive_bytes = await file.read(MAX_ARCHIVE_BYTES + 1)
    finally:
        await file.close()
    if len(archive_bytes) > MAX_ARCHIVE_BYTES:
        raise HTTPException(status_code=413, detail="The ZIP archive exceeds the 50 MB upload limit.")
    try:
        await asyncio.to_thread(validate_source_archive, archive_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    selected_viewports = list(dict.fromkeys(
        item.strip() for item in viewports.split(",") if item.strip()
    ))
    allowed_viewports = {"desktop", "tablet", "mobile"}
    if not selected_viewports or not set(selected_viewports).issubset(allowed_viewports):
        raise HTTPException(status_code=422, detail="Select valid viewports for the scan.")

    payload = ScanCreate(
        website_url="https://uploaded-source.local/",
        target_type="upload",
        source_name=filename,
        authorized=authorized,
        page_limit=page_limit,
        crawl_depth=crawl_depth,
        viewports=selected_viewports,
        testing_modules=TestingModulesConfig(
            functional=functional,
            visual=visual,
            security=security,
            accessibility=accessibility,
            ai_investigation=ai_investigation,
        ),
    )
    scan = await run_db(create_scan, current_user.id, payload)

    task = asyncio.create_task(
        run_source_scan_job(
            scan_id=scan.id,
            source_type="upload",
            archive_bytes=archive_bytes,
            source_name=filename,
            repository=None,
            branch=None,
            viewports=payload.viewports,
            testing_modules=scan.testing_modules,
        )
    )
    _ACTIVE_TASKS.add(task)
    task.add_done_callback(_ACTIVE_TASKS.discard)
    return scan


@app.get("/api/scans/{scan_id}", response_model=ScanResponse)
async def get_scan_by_id(
    scan_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ScanResponse:
    return await run_db(get_scan, current_user.id, scan_id)


@app.post("/api/scans/{scan_id}/cancel", response_model=ScanResponse)
async def post_cancel_scan(
    scan_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ScanResponse:
    scan = await run_db(cancel_scan, current_user.id, scan_id)
    scan_event_bus.publish(
        scan_id,
        "scan_cancelled",
        {"scan_id": scan_id, "message": "Scan cancelled by user."},
    )
    temp_screenshot_store.cleanup_scan(scan_id)
    return scan


@app.delete("/api/scans/{scan_id}", status_code=204)
async def delete_scan_by_id(
    scan_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> None:
    await run_db(delete_scan, current_user.id, scan_id)
    temp_screenshot_store.cleanup_scan(scan_id)
    scan_event_bus.clear_scan(scan_id)


@app.get("/api/scans/{scan_id}/events")
async def stream_scan_events(
    scan_id: str,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> StreamingResponse:
    scan = await run_db(get_scan, current_user.id, scan_id)
    snapshot, queue, already_terminal, unsubscribe = scan_event_bus.subscribe(scan_id)

    def _format_sse(event_obj: dict[str, object]) -> str:
        payload = json.dumps(event_obj)
        return f"id: {event_obj.get('id', '')}\nevent: {event_obj.get('type', 'message')}\ndata: {payload}\n\n"

    async def event_generator():
        try:
            for item in snapshot:
                yield _format_sse(item)

            if scan.status in ("completed", "failed", "cancelled") and not already_terminal:
                for vp in (scan.scan_config.get("viewports") or ["desktop", "tablet", "mobile"]):
                    shot = temp_screenshot_store.get_screenshot_bytes(scan_id, str(vp))
                    if shot is not None:
                        img_bytes, entry = shot
                        yield _format_sse(
                            {
                                "id": f"snapshot-{vp}",
                                "type": "screenshot_preview",
                                "timestamp": scan.completed_at or scan.created_at,
                                "data": {
                                    "viewport": entry.viewport,
                                    "page_url": entry.page_url,
                                    "mime_type": entry.mime_type,
                                    "image_data_url": to_data_url(img_bytes, entry.mime_type),
                                    "annotated": entry.annotated,
                                    "findings_count": entry.findings_count,
                                },
                            }
                        )
                terminal_type = (
                    "scan_completed"
                    if scan.status == "completed"
                    else "scan_cancelled"
                    if scan.status == "cancelled"
                    else "scan_failed"
                )
                yield _format_sse(
                    {
                        "id": "terminal",
                        "type": terminal_type,
                        "timestamp": scan.completed_at or scan.created_at,
                        "data": {
                            "scan_id": scan.id,
                            "status": scan.status,
                            "progress": scan.progress,
                            "pages_tested": scan.pages_tested,
                            "pages_discovered": scan.pages_discovered,
                            "pages_skipped": scan.pages_skipped,
                            "total_issues": scan.total_issues,
                            "error_message": scan.error_message,
                        },
                    }
                )
                return

            if already_terminal:
                return

            while True:
                if await request.is_disconnected():
                    break
                try:
                    event_obj = await asyncio.wait_for(queue.get(), timeout=10.0)
                    yield _format_sse(event_obj)
                    if event_obj.get("type") in ("scan_completed", "scan_failed", "scan_cancelled"):
                        break
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            unsubscribe()

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/api/scans/{scan_id}/screenshots/{viewport}")
async def get_temporary_scan_screenshot(
    scan_id: str,
    viewport: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    if viewport not in VIEWPORT_SPECS:
        raise HTTPException(status_code=400, detail="Unsupported viewport name.")
    await run_db(get_scan, current_user.id, scan_id)
    shot = temp_screenshot_store.get_screenshot_bytes(scan_id, viewport)
    if shot is None:
        raise HTTPException(
            status_code=404,
            detail="Temporary screenshot expired or unavailable for this viewport.",
        )
    image_bytes, entry = shot
    return Response(
        content=image_bytes,
        media_type=entry.mime_type,
        headers={"Cache-Control": "no-store"},
    )


@app.post("/api/visual/compare", response_model=VisualCompareResponse)
async def post_compare_visual_screenshots(
    before_image: UploadFile = File(...),
    after_image: UploadFile = File(...),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> VisualCompareResponse:
    _ = current_user
    max_image_bytes = 10 * 1024 * 1024
    try:
        before_bytes = await before_image.read(max_image_bytes + 1)
        after_bytes = await after_image.read(max_image_bytes + 1)
    finally:
        await before_image.close()
        await after_image.close()

    if len(before_bytes) > max_image_bytes or len(after_bytes) > max_image_bytes:
        raise HTTPException(status_code=413, detail="Comparison image exceeds 10 MB limit.")
    if not before_bytes or not after_bytes:
        raise HTTPException(status_code=400, detail="Both before and after screenshots are required.")

    try:
        result = await asyncio.to_thread(
            compare_screenshots_with_pixelmatch,
            before_bytes,
            after_bytes,
            output_format="PNG",
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid screenshot image: {exc}") from exc

    return VisualCompareResponse(
        mismatch_pixels=result["mismatch_pixels"],
        total_pixels=result["total_pixels"],
        mismatch_percentage=result["mismatch_percentage"],
        dimensions_matched=result["dimensions_matched"],
        before_dimensions=result["before_dimensions"],
        after_dimensions=result["after_dimensions"],
        diff_data_url=to_data_url(result["diff_bytes"], result["diff_mime_type"]),
    )


@app.get("/api/scans/{scan_id}/pages", response_model=list[ScanPageResponse])
async def get_scan_pages_by_scan(
    scan_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[ScanPageResponse]:
    return await run_db(list_scan_pages, current_user.id, scan_id)


# ---------------------------------------------------------------------------
# Findings & AI Investigations
# ---------------------------------------------------------------------------

@app.get("/api/findings", response_model=list[FindingResponse])
async def get_findings(
    scan_id: str | None = Query(default=None),
    category: str | None = Query(default=None),
    severity: str | None = Query(default=None),
    status: str | None = Query(default=None),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[FindingResponse]:
    return await run_db(
        list_findings,
        current_user.id,
        scan_id=scan_id,
        category=category,
        severity=severity,
        status_filter=status,
    )


@app.get("/api/findings/{finding_id}", response_model=FindingResponse)
async def get_finding_by_id(
    finding_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> FindingResponse:
    return await run_db(get_finding, current_user.id, finding_id)


@app.patch("/api/findings/{finding_id}", response_model=FindingResponse)
async def patch_finding(
    finding_id: str,
    payload: FindingUpdate,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> FindingResponse:
    return await run_db(update_finding, current_user.id, finding_id, payload)


@app.get("/api/findings/{finding_id}/investigations", response_model=list[AIInvestigationResponse])
async def get_finding_investigations(
    finding_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[AIInvestigationResponse]:
    return await run_db(list_investigations, current_user.id, finding_id)


@app.post(
    "/api/findings/{finding_id}/investigations",
    response_model=AIInvestigationResponse,
    status_code=201,
)
async def post_finding_investigation(
    finding_id: str,
    payload: AIInvestigationCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> AIInvestigationResponse:
    return await run_db(create_investigation, current_user.id, finding_id, payload)


@app.post(
    "/api/findings/{finding_id}/investigate",
    response_model=AIInvestigationResponse,
    status_code=201,
)
async def post_run_ai_investigation(
    finding_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> AIInvestigationResponse:
    return await run_db(generate_investigation_for_finding, current_user.id, finding_id)


# ---------------------------------------------------------------------------
# Repositories
# ---------------------------------------------------------------------------

@app.get("/api/repositories", response_model=list[RepositoryResponse])
async def get_repositories(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[RepositoryResponse]:
    return await run_db(list_repositories, current_user.id)


@app.post("/api/repositories", response_model=RepositoryResponse, status_code=201)
async def post_repository(
    payload: RepositoryCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> RepositoryResponse:
    return await run_db(connect_repository, current_user.id, payload)


@app.delete("/api/repositories/{repo_id}", status_code=204)
async def delete_repository_by_id(
    repo_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> None:
    await run_db(delete_repository, current_user.id, repo_id)


# ---------------------------------------------------------------------------
# Repairs & Repair History
# ---------------------------------------------------------------------------

@app.get("/api/repairs", response_model=list[RepairResponse])
async def get_repairs(
    finding_id: str | None = Query(default=None),
    status: str | None = Query(default=None),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[RepairResponse]:
    return await run_db(
        list_repairs,
        current_user.id,
        finding_id=finding_id,
        status_filter=status,
    )


@app.post("/api/repairs", response_model=RepairResponse, status_code=201)
async def post_repair(
    payload: RepairCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> RepairResponse:
    return await run_db(create_repair, current_user.id, payload)


@app.get("/api/repairs/{repair_id}", response_model=RepairResponse)
async def get_repair_by_id(
    repair_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> RepairResponse:
    return await run_db(get_repair, current_user.id, repair_id)


@app.patch("/api/repairs/{repair_id}", response_model=RepairResponse)
async def patch_repair(
    repair_id: str,
    payload: RepairUpdate,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> RepairResponse:
    return await run_db(update_repair, current_user.id, repair_id, payload)


@app.get("/api/repairs/{repair_id}/history", response_model=list[RepairHistoryResponse])
async def get_repair_history(
    repair_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[RepairHistoryResponse]:
    return await run_db(list_repair_history, current_user.id, repair_id)
