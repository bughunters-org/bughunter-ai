# BugHunter AI

Automated web application scanner for functional, security, accessibility, and responsive UI issues, paired with an investigation and repair workflow.

## Project Structure

```text
bughunter-ai/
├── backend/    # FastAPI, Poetry, Supabase, Playwright, and pixel-diff engine
└── frontend/   # React, TypeScript, Vite, and Tailwind CSS UI
```

## Prerequisites

- **Python** `>=3.11` and **Poetry**
- **Node.js** `>=18` and **npm**

## Setup & Execution

### 1. Backend

```bash
cd backend
poetry install
npm ci --omit=dev
poetry run playwright install chromium
poetry run uvicorn app.main:app --host 127.0.0.1 --port 8000
```

- API base URL: `http://127.0.0.1:8000`
- Interactive Swagger docs: `http://127.0.0.1:8000/docs`
- Health check: `GET /health`

On Windows, do not add `--reload`: Uvicorn's reload mode selects a selector event loop that cannot launch the subprocess used by Playwright. On macOS or Linux, `--reload` may be added for development.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

- App URL: `http://localhost:5173`
- Build for production: `npm run build`
- Type-check: `npm run lint`

## Scan Sources

Start a scan with one of three sources:

- **Website URL**: crawls linked pages within the configured page/depth limits, checks HTTP responses and HTML, and inspects up to 10 same-origin JavaScript/CSS assets per page. When UI & Visual Testing is selected, headless Chromium renders each HTML page at the selected desktop/tablet/mobile dimensions, checks horizontal overflow and off-screen controls, and reports JavaScript runtime errors. It captures viewport screenshots for up to the first 10 pages. Later scans compare matching page/viewport screenshots to the latest completed scan using `pixelmatch`; changes of at least 5% are reported for review. The first capture becomes the baseline. This is a review aid, not an assertion that every pixel change is a defect. The browser does not submit forms or send exploit payloads, and blocks requests resolving to non-public IP addresses.
- **Public GitHub repository**: downloads the repository archive and statically inspects source files. Private repositories are not supported until GitHub App access is configured.
- **ZIP or folder upload**: select a ZIP or a folder; folders are compressed locally in the browser before upload. Uploaded source code is never executed by the backend.

Website scans are capped at 100 pages and depth 5 and inspect at most 10 linked source assets per page. Browser rendering applies only to website URL scans; GitHub and uploaded projects receive static source checks and are never executed. Checks are best-effort and do not actively probe vulnerabilities.

Source archives are limited to 50 MB compressed, 150 MB expanded, 10,000 ZIP entries, and 5 MB per source file. The static scan reviews common text and source formats, including HTML, CSS, JavaScript/TypeScript, Python, and configuration files. The optional AI Investigation module uses NVIDIA NIM only when `NVIDIA_API_KEY` is configured; without it, deterministic checks still run, but scan findings receive no automatic AI investigation. Checks are best-effort, not a substitute for language-specific security tools.

### Source-aware AI repairs

Before deploying, run both `backend/migrations/20261218_finding_source_context.sql` and `backend/migrations/20261218_scan_visual_screenshots.sql` in the Supabase SQL Editor. The screenshot migration creates a private bucket and per-user screenshot metadata table. Screenshots are returned through short-lived signed URLs and removed when their scan is deleted. Only files with findings are retained for source-aware repairs, capped at 128 KB per file, 100 files per scan, and 5 MB total per scan. Recognized credentials and private-key blocks are redacted before storage. When a user requests a repair, a relevant source excerpt (up to 6,000 characters) is sent to the configured AI provider. Repairs without available source context receive an explanation, not a fabricated patch.

The backend deployment must include Node.js, install `backend/package-lock.json` dependencies (`npm ci --omit=dev`), and install the matching Playwright Chromium browser (`poetry run playwright install chromium`). On Linux deployments, also install Playwright's required OS libraries using the platform's supported system-package mechanism. The browser scan fails explicitly if Chromium or the Node pixel-diff dependencies are unavailable.

## Core API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Service and Supabase configuration status |
| `GET` | `/api/overview` | Aggregated scan, finding, and repair counts |
| `GET` / `POST` | `/api/scans` | List scans or start a website / public GitHub scan |
| `POST` | `/api/scans/upload` | Upload and statically scan a ZIP archive |
| `GET` / `PATCH` | `/api/findings` | Filter findings or update investigation status |
| `GET` / `POST` / `PATCH` | `/api/repairs` | Manage prompt and GitHub repair workflows |
| `GET` | `/api/scans/{scan_id}/pages` | Scanned pages and signed rendered-screenshot URLs |
