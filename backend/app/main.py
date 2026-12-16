import asyncio
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware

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
from .scanner import run_scan_job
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
    UserSettingsResponse,
    UserSettingsUpdate,
)
from .supabase_client import is_supabase_configured

# Keep references to active background scan tasks so they are not garbage-collected
_ACTIVE_TASKS: set[asyncio.Task] = set()


@asynccontextmanager
async def lifespan(_: FastAPI):
    load_backend_env()
    yield
    for task in list(_ACTIVE_TASKS):
        task.cancel()


app = FastAPI(
    title="BugHunter AI Backend",
    version="0.3.0",
    description="FastAPI backend for BugHunter AI backed by Supabase Auth & PostgreSQL",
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
async def post_scan(
    payload: ScanCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ScanResponse:
    scan = await run_db(create_scan, current_user.id, payload)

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
    return await run_db(cancel_scan, current_user.id, scan_id)


@app.delete("/api/scans/{scan_id}", status_code=204)
async def delete_scan_by_id(
    scan_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> None:
    await run_db(delete_scan, current_user.id, scan_id)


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
