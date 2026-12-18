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

## Core API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Service and SQLite database health check |
| `GET` | `/api/overview` | Aggregated scan, finding, and repair counts |
| `GET` / `POST` | `/api/scans` | List scans or start a new live website scan |
| `GET` / `PATCH` | `/api/findings` | Filter findings or update investigation status |
| `GET` / `POST` / `PATCH` | `/api/repairs` | Manage prompt and GitHub repair workflows |
