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

- **Website URL**: crawls reachable pages, checks HTTP responses and HTML, and inspects up to 10 same-origin JavaScript/CSS assets per page.
- **Public GitHub repository**: downloads the repository archive and statically inspects source files. Private repositories are not supported until GitHub App access is configured.
- **ZIP or folder upload**: select a ZIP or a folder; folders are compressed locally in the browser before upload. Uploaded source code is never executed by the backend.

Source archives are limited to 50 MB compressed, 150 MB expanded, 10,000 ZIP entries, and 5 MB per source file. The static scan reviews common text and source formats, including HTML, CSS, JavaScript/TypeScript, Python, and configuration files. Checks are best-effort, not a substitute for language-specific security tools.

## Core API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Service and SQLite database health check |
| `GET` | `/api/overview` | Aggregated scan, finding, and repair counts |
| `GET` / `POST` | `/api/scans` | List scans or start a website / public GitHub scan |
| `POST` | `/api/scans/upload` | Upload and statically scan a ZIP archive |
| `GET` / `PATCH` | `/api/findings` | Filter findings or update investigation status |
| `GET` / `POST` / `PATCH` | `/api/repairs` | Manage prompt and GitHub repair workflows |
