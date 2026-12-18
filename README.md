# BugHunter AI

Automated web application scanner for functional, security, accessibility, and responsive UI issues, paired with an investigation and repair workflow.

## Project Structure

```text
bughunter-ai/
├── backend/    # FastAPI, Poetry, SQLite, and async httpx scanner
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
poetry run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- API base URL: `http://127.0.0.1:8000`
- Interactive Swagger docs: `http://127.0.0.1:8000/docs`
- Health check: `GET /health`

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

- **Website URL**: crawls linked pages within the configured page/depth limits, checks HTTP responses and HTML, and inspects up to 10 same-origin JavaScript/CSS assets per page. Checks are passive; the scanner does not submit forms or send exploit payloads.
- **Public GitHub repository**: downloads the repository archive and statically inspects source files. Private repositories are not supported until GitHub App access is configured.
- **ZIP or folder upload**: select a ZIP or a folder; folders are compressed locally in the browser before upload. Uploaded source code is never executed by the backend.

The scanner is not an unlimited or browser-driven security test: website scans are capped at 100 pages and depth 5, inspect at most 10 linked source assets per page, and do not execute JavaScript, render screenshots, interact with controls, or actively probe vulnerabilities. Source scans use local heuristic checks; they do not install dependencies or run uploaded code.

Source archives are limited to 50 MB compressed, 150 MB expanded, 10,000 ZIP entries, and 5 MB per source file. The static scan reviews common text and source formats, including HTML, CSS, JavaScript/TypeScript, Python, and configuration files. The optional AI Investigation module uses NVIDIA NIM only when `NVIDIA_API_KEY` is configured; without it, deterministic checks still run, but scan findings receive no automatic AI investigation. Checks are best-effort, not a substitute for language-specific security tools.

### Source-aware AI repairs

Before deploying the source-aware repair flow, run `backend/migrations/20261218_finding_source_context.sql` in the Supabase SQL Editor. It creates a private source-context table and adds repair provenance metadata. Only files with findings are retained, capped at 128 KB per file, 100 files per scan, and 5 MB total per scan. Recognized credentials and private-key blocks are redacted before storage. When a user requests a repair, a relevant source excerpt (up to 6,000 characters) is sent to the configured AI provider. Repairs without available source context receive an explanation, not a fabricated patch.

## Core API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Service and SQLite database health check |
| `GET` | `/api/overview` | Aggregated scan, finding, and repair counts |
| `GET` / `POST` | `/api/scans` | List scans or start a website / public GitHub scan |
| `POST` | `/api/scans/upload` | Upload and statically scan a ZIP archive |
| `GET` / `PATCH` | `/api/findings` | Filter findings or update investigation status |
| `GET` / `POST` / `PATCH` | `/api/repairs` | Manage prompt and GitHub repair workflows |
