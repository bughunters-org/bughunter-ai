# BugHunter AI Backend

Minimal FastAPI backend managed with Poetry.

## Setup

```bash
cd backend
poetry install
```

## Run Server

```bash
cd backend
poetry run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

API docs are available at `http://localhost:8000/docs`.
