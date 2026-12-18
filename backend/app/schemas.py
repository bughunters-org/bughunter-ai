from typing import Any, Literal
from pydantic import BaseModel, Field, HttpUrl

# Exact CHECK constraint enums matching PostgreSQL / Supabase schema

ScanStatus = Literal["queued", "running", "completed", "failed", "cancelled"]
ScanPageStatus = Literal["pending", "running", "tested", "skipped", "failed"]

FindingCategory = Literal["functional", "visual", "security", "accessibility"]
Severity = Literal["critical", "high", "medium", "low", "info"]
FindingStatus = Literal[
    "open",
    "investigating",
    "repair_suggested",
    "resolved",
    "false_positive",
]

InvestigationStatus = Literal["pending", "processing", "completed", "failed"]

RepairMode = Literal["prompt", "github"]
RepairStatus = Literal[
    "suggested",
    "awaiting_approval",
    "approved",
    "rejected",
    "applied",
    "testing",
    "verified",
    "verification_failed",
    "partially_verified",
    "reverted",
]

ViewportOption = Literal["desktop", "tablet", "mobile"]


# 1. PROFILES

class ProfileResponse(BaseModel):
    id: str
    full_name: str | None = None
    avatar_url: str | None = None
    created_at: str
    updated_at: str


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, max_length=200)
    avatar_url: str | None = Field(default=None, max_length=1000)


# 2. SCANS

class TestingModulesConfig(BaseModel):
    functional: bool = True
    visual: bool = True
    security: bool = True
    accessibility: bool = True
    ai_investigation: bool = True


class ScanCreate(BaseModel):
    website_url: HttpUrl
    target_type: Literal["website", "github", "upload"] = "website"
    source_name: str | None = Field(default=None, max_length=255)
    testing_modules: TestingModulesConfig = Field(default_factory=TestingModulesConfig)
    scan_config: dict[str, Any] = Field(default_factory=dict)
    authorized: bool = True
    page_limit: int = Field(default=20, ge=1, le=100)
    crawl_depth: int = Field(default=2, ge=1, le=5)
    viewports: list[ViewportOption] = Field(
        default_factory=lambda: ["desktop", "tablet", "mobile"]
    )
    repo_full_name: str | None = Field(default=None, max_length=255)
    branch: str | None = Field(default=None, max_length=255)


class ScanResponse(BaseModel):
    id: str
    user_id: str
    website_url: str
    status: ScanStatus
    progress: int = Field(ge=0, le=100)
    testing_modules: dict[str, bool]
    scan_config: dict[str, Any]
    authorized_at: str | None = None
    pages_discovered: int
    pages_tested: int
    pages_skipped: int
    total_issues: int
    error_message: str | None = None
    created_at: str
    started_at: str | None = None
    completed_at: str | None = None


# 3. SCAN PAGES

class ScanPageResponse(BaseModel):
    id: str
    scan_id: str
    page_url: str
    page_title: str | None = None
    http_status: int | None = None
    status: ScanPageStatus
    load_time_ms: int | None = None
    issues_count: int
    tested_at: str | None = None


# 4. FINDINGS

class FindingResponse(BaseModel):
    id: str
    scan_id: str
    page_id: str | None = None
    category: FindingCategory
    severity: Severity
    title: str
    description: str
    affected_url: str
    element_selector: str | None = None
    viewport: str | None = None
    bounding_box: dict[str, Any] | None = None
    evidence: dict[str, Any] | None = None
    detection_source: Literal["deterministic", "ai_recommendation"] | None = None
    suggested_repair: str | None = None
    confidence: float | None = Field(default=None, ge=0, le=100)
    status: FindingStatus
    created_at: str
    updated_at: str
    latest_investigation: "AIInvestigationResponse | None" = None


class VisualCompareResponse(BaseModel):
    mismatch_pixels: int
    total_pixels: int
    mismatch_percentage: float
    dimensions_matched: bool
    before_dimensions: dict[str, int]
    after_dimensions: dict[str, int]
    diff_data_url: str


class FindingUpdate(BaseModel):
    status: FindingStatus | None = None
    element_selector: str | None = None


# 5. AI INVESTIGATIONS

class AIInvestigationCreate(BaseModel):
    probable_cause: str | None = None
    impact: str | None = None
    recommended_solution: str | None = None
    repair_prompt: str | None = None
    suggested_code: str | None = None
    confidence: float | None = Field(default=None, ge=0, le=100)
    model_name: str | None = None
    status: InvestigationStatus = "completed"


class AIInvestigationResponse(BaseModel):
    id: str
    finding_id: str
    probable_cause: str | None = None
    impact: str | None = None
    recommended_solution: str | None = None
    repair_prompt: str | None = None
    suggested_code: str | None = None
    confidence: float | None = None
    model_name: str | None = None
    status: InvestigationStatus
    created_at: str


# 6. REPOSITORIES

class RepositoryCreate(BaseModel):
    github_repo_id: int
    owner: str = Field(min_length=1, max_length=200)
    repo_name: str = Field(min_length=1, max_length=200)
    repo_url: HttpUrl
    default_branch: str = "main"
    installation_id: int | None = None


class RepositoryResponse(BaseModel):
    id: str
    user_id: str
    github_repo_id: int
    owner: str
    repo_name: str
    repo_url: str
    default_branch: str | None = "main"
    installation_id: int | None = None
    connected_at: str


# 7 & 8. REPAIRS & REPAIR HISTORY

class RepairHistoryResponse(BaseModel):
    id: str
    repair_id: str
    action: str
    previous_status: str | None = None
    new_status: str | None = None
    verification_result: dict[str, Any] | list[Any] | None = None
    performed_by: str | None = None
    created_at: str


class RepairCreate(BaseModel):
    finding_id: str
    repository_id: str | None = None
    repair_mode: RepairMode = "prompt"
    base_branch: str | None = None
    repair_branch: str | None = None
    patch_diff: str | None = None
    files_changed: list[str] = Field(default_factory=list)
    explanation: str | None = None


class RepairUpdate(BaseModel):
    status: RepairStatus | None = None
    base_commit_sha: str | None = None
    repair_commit_sha: str | None = None
    patch_diff: str | None = None
    files_changed: list[str] | None = None
    explanation: str | None = None
    pull_request_url: str | None = None
    verification_result: dict[str, Any] | None = None
    action: str | None = None


class RepairResponse(BaseModel):
    id: str
    finding_id: str
    repository_id: str | None = None
    repair_mode: RepairMode
    base_branch: str | None = None
    repair_branch: str | None = None
    base_commit_sha: str | None = None
    repair_commit_sha: str | None = None
    patch_diff: str | None = None
    files_changed: list[Any] = Field(default_factory=list)
    explanation: str | None = None
    status: RepairStatus
    pull_request_url: str | None = None
    created_at: str
    approved_at: str | None = None
    verified_at: str | None = None
    finding_title: str | None = None
    repository_name: str | None = None
    source_context_available: bool = False
    history: list[RepairHistoryResponse] = Field(default_factory=list)


# 9. USER SETTINGS

class UserSettingsUpdate(BaseModel):
    default_scan_config: dict[str, Any] | None = None
    email_notifications: bool | None = None


class UserSettingsResponse(BaseModel):
    user_id: str
    default_scan_config: dict[str, Any]
    email_notifications: bool
    created_at: str
    updated_at: str


# OVERVIEW AGGREGATE

class OverviewStats(BaseModel):
    total_scans: int
    active_scans: int
    completed_scans: int
    websites_tested: int
    total_findings: int
    open_findings: int
    critical_findings: int
    high_findings: int
    total_repairs: int
    verified_repairs: int


FindingResponse.model_rebuild()
