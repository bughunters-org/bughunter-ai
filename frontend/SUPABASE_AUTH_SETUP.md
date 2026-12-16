# BugHunter AI — Supabase Authentication & Environment Setup Guide

## 1. Centralized Environment Architecture
All local environment files live inside `backend/` so configuration stays centralized while keeping public and private variables strictly separated:

| File | Tracked by Git? | Purpose | Variables |
| --- | --- | --- | --- |
| `backend/.env` | **No** (gitignored) | Private backend secrets | `SUPABASE_URL`, `SUPABASE_SECRET_KEY` |
| `backend/.env.frontend` | **No** (gitignored) | Public browser config loaded by Vite | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL` |
| `backend/.env.example` | **Yes** | Template for `backend/.env` | Empty placeholders |
| `backend/.env.frontend.example` | **Yes** | Template for `backend/.env.frontend` | Empty Supabase placeholders + `http://localhost:8000` |

### Public vs. Private Variables
- **Public (safe for browser bundle via `VITE_*` allowlist in `frontend/vite.config.ts`)**:
  - `VITE_SUPABASE_URL`: Your Supabase project URL.
  - `VITE_SUPABASE_ANON_KEY`: Your Supabase public `anon` / publishable key.
  - `VITE_API_URL`: FastAPI backend base URL (defaults to `http://localhost:8000` locally).
- **Private (server-side only — NEVER expose to frontend, logs, or API responses)**:
  - `SUPABASE_URL`: Server-side Supabase project URL.
  - `SUPABASE_SECRET_KEY`: Privileged Supabase secret / service-role key.

> `frontend/vite.config.ts` explicitly parses `backend/.env.frontend` and injects only the allowlisted `VITE_*` keys. It never reads `backend/.env`, so `SUPABASE_SECRET_KEY` cannot enter the frontend bundle.

---

## 2. Adding Supabase Project Credentials Later
1. Copy or fill in the centralized files inside `backend/`:
   - **`backend/.env`**:
     ```env
     SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
     SUPABASE_SECRET_KEY=YOUR_SUPABASE_SECRET_OR_SERVICE_ROLE_KEY
     ```
   - **`backend/.env.frontend`**:
     ```env
     VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
     VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
     VITE_API_URL=http://localhost:8000
     ```
2. **Restart both services** after saving environment edits (Vite injects `import.meta.env.*` at startup/build time, and FastAPI loads `backend/.env` on startup):
   - Frontend: stop `npm run dev` and re-run `cd frontend && npm run dev` (and re-run `npm run build` for production builds).
   - Backend: stop Uvicorn and re-run `cd backend && poetry run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000`.
3. When values are blank, both apps still start safely: the frontend displays an unconfigured notice without simulating authentication, and `backend/app/supabase_client.py` returns `None` without crashing existing SQLite/scanner routes.

---

## 3. Deployment Environment Variables
In production (where gitignored `backend/.env` and `backend/.env.frontend` do not exist):
- **Frontend hosting (Vercel, Netlify, Cloudflare Pages, etc.)**: set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_API_URL` in the hosting provider's environment settings. `frontend/vite.config.ts` prioritizes `process.env` values over `backend/.env.frontend`.
- **Backend hosting (Render, Fly.io, Cloud Run, Railway, etc.)**: set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in the server environment. `backend/app/config.py` uses `load_dotenv(..., override=False)` so platform environment variables always take precedence.

---

## 4. Supabase Dashboard & OAuth Setup
1. **Site URL** (`Authentication -> URL Configuration`):
   - Development: `http://localhost:5173`
   - Production: your deployed frontend origin
2. **Redirect URLs**:
   - `http://localhost:5173/auth/callback`
   - `http://localhost:5173/reset-password`
   - Add matching production URLs before deploying.
3. **Email Provider** (`Authentication -> Providers -> Email`):
   - Enable Email provider and **Confirm email** for `/verify-email`.
4. **Google OAuth**: Create a Web OAuth 2.0 Client ID in Google Cloud Console with redirect URI `https://YOUR_PROJECT_ID.supabase.co/auth/v1/callback`, and configure it in Supabase.
5. **GitHub OAuth (Identity Login Only)**: Create a GitHub OAuth App with callback `https://YOUR_PROJECT_ID.supabase.co/auth/v1/callback`. `authService.signInWithOAuth('github')` requests `read:user user:email` only and never grants repository repair permissions (handled separately in `/app/github`).

---

## 5. Frontend-to-FastAPI Token Flow & Pending Backend Auth Tasks
### How Frontend Sends Supabase Tokens
- Once authenticated, the frontend retrieves the active JWT via `authService.getAccessToken()` (from `supabase.auth.getSession()`) and sends it on API requests as:
  ```http
  Authorization: Bearer <access_token>
  ```

### Pending Backend Authentication & Authorization Tasks
The backend team still needs to implement:
1. **JWT Verification Middleware / Dependency**: Verify `Authorization: Bearer <access_token>` signatures against Supabase JWKS (`https://YOUR_PROJECT_ID.supabase.co/auth/v1/.well-known/jwks.json`) or JWT secret, validating `exp`, `aud == "authenticated"`, and `iss` on every protected FastAPI endpoint.
2. **Per-User Resource Ownership**: Extract `user_id` strictly from the verified JWT `sub` claim and scope scans, findings, repairs, and repository records to `user_id` (a privileged `SUPABASE_SECRET_KEY` client bypasses RLS and must never substitute for per-user authorization).
3. **Supabase Postgres Migration & RLS**: Migrate from local SQLite (`bughunter.db`) to Supabase Postgres with Row Level Security (`auth.uid() = user_id`) enabled on all user-owned tables.
4. **Production CORS & Rate Limiting**: Update FastAPI CORS origins for production domains and enforce auth/API rate limits.
