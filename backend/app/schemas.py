from typing import Literal
from pydantic import BaseModel, Field, HttpUrl

TestingCategory = Literal[
    "functional",
    "ui_visual",
    "security",
    "accessibility",
    "ai_investigation",
]
Severity = Literal["critical", "high", "medium", "low"]
FindingStatus = Literal[
    "open",
    "investigating",
    "repair_ready",
    "verified",
    "dismissed",
]
ScanStatus = Literal["queued", "running", "completed", "failed"]
ModuleStatus = Literal["pending", "running", "completed", "failed"]
RepairStatus = Literal[
    "suggested",
    "awaiting_approval",
    "applied_to_branch",
    "testing",
    "verified",
    "verification_failed",
    "rejected",
]
ViewportOption = Literal["desktop", "tablet", "mobile"]


class ScanModuleProgress(BaseModel):
    category: TestingCategory
    label: str
    status: ModuleStatus
    progress: int = Field(ge=0, le=100)
    summary: str


class ScanCreate(BaseModel):
    website_url: HttpUrl
    page_limit: int = Field(default=10, ge=1, le=100)
    crawl_depth: int = Field(default=2, ge=1, le=5)
    viewports: list[ViewportOption] = Field(default_factory=lambda: ["desktop", "mobile"])
    repo_full_name: str | None = None
    branch: str | None = None


class ScanResponse(BaseModel):
    id: str
    website_url: str
    website_domain: str
    started_at: str
    completed_at: str | None = None
    pages_tested: int
    pages_discovered: int
    pages_skipped: int
    page_limit: int
    crawl_depth: int
    viewports: list[ViewportOption]
    issues_found: int
    status: ScanStatus
    repo_full_name: str | None = None
    branch: str | None = None
    modules: list[ScanModuleProgress]
    error_message: str | None = None


class NetworkInfo(BaseModel):
    method: str
    url: str
    status: int
    duration_ms: int


class ConfirmedEvidence(BaseModel):
    summary: str
    console_logs: list[str] = Field(default_factory=list)
    network_info: NetworkInfo | None = None
    source_file: str | None = None
    line_number: int | None = None


class DiffLine(BaseModel):
    type: Literal["context", "added", "removed"]
    old_line: int | None = None
    new_line: int | None = None
    content: str


class AIHypothesis(BaseModel):
    status: Literal["completed", "pending", "needs_source"]
    probable_cause: str
    impact: str
    recommended_solution: str
    investigation_steps: list[str] = Field(default_factory=list)
    suggested_code: str | None = None
    file_path: str | None = None
    diff_lines: list[DiffLine] | None = None
    confidence_note: str


class FindingResponse(BaseModel):
    id: str
    scan_id: str
    title: str
    category: TestingCategory
    severity: Severity
    page_url: str
    confidence: int = Field(ge=0, le=100)
    status: FindingStatus
    detected_at: str
    description: str
    confirmed_evidence: ConfirmedEvidence
    ai_hypothesis: AIHypothesis


class FindingUpdate(BaseModel):
    status: FindingStatus | None = None
    recommended_solution: str | None = None
    probable_cause: str | None = None


class RepairTimelineEvent(BaseModel):
    timestamp: str
    event: str
    detail: str


class RepairCreate(BaseModel):
    finding_id: str
    mode: Literal["prompt", "github"] = "prompt"
    repository: str | None = None
    original_branch: str | None = None
    repair_branch: str | None = None
    file_path: str | None = None
    prompt_text: str | None = None


class RepairUpdate(BaseModel):
    status: RepairStatus | None = None
    verification_result: Literal["Passed", "Failed", "Pending", "Not Run"] | None = None
    pr_url: str | None = None
    timeline_note: str | None = None


class RepairResponse(BaseModel):
    id: str
    finding_id: str
    finding_title: str
    mode: Literal["prompt", "github"]
    repository: str | None = None
    original_branch: str | None = None
    repair_branch: str | None = None
    created_at: str
    updated_at: str
    status: RepairStatus
    verification_result: Literal["Passed", "Failed", "Pending", "Not Run"]
    pr_url: str | None = None
    file_path: str | None = None
    diff_lines: list[DiffLine] | None = None
    prompt_text: str | None = None
    timeline: list[RepairTimelineEvent]


class OverviewStats(BaseModel):
    total_scans: int
    active_scans: int
    completed_scans: int
    total_findings: int
    open_findings: int
    critical_findings: int
    high_findings: int
    total_repairs: int
    verified_repairs: int
