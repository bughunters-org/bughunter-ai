# BugHunter AI — Supabase Authentication & Backend Integration Guide

## 1. Frontend Environment Variables
Create `frontend/.env.local` from `frontend/.env.example`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

Security rules:
- **Never** put `SUPABASE_SERVICE_ROLE_KEY`, JWT secrets, or OAuth client secrets in `frontend/.env*` or client code.
- If `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` is missing, the frontend disables auth requests and shows a configuration notice instead of simulating login.

---

## 2. Supabase Dashboard Configuration
1. **Site URL** (`Authentication -> URL Configuration`):
   - Development: `http://localhost:5173`
   - Production: your deployed frontend origin
2. **Redirect URLs**:
   - `http://localhost:5173/auth/callback`
   - `http://localhost:5173/reset-password`
   - Add matching production URLs before deploying.
3. **Email Provider** (`Authentication -> Providers -> Email`):
   - Enable Email provider and enable **Confirm email** for verification via `/verify-email`.
4. **Rate Limiting & Abuse Protection** (`Authentication -> Rate Limits`):
   - Configure Supabase auth rate limits for sign-up, login, OTP/email sends, and password recovery.

---

## 3. Google OAuth Setup
1. In Google Cloud Console, create an **OAuth 2.0 Client ID** (Web application).
2. Add Supabase's callback URL as an Authorized redirect URI:
   `https://YOUR_PROJECT_ID.supabase.co/auth/v1/callback`
3. Add the Google Client ID and Client Secret in **Supabase -> Authentication -> Providers -> Google**.

---

## 4. GitHub OAuth Setup (Identity Login Only)
1. In GitHub Developer Settings, create an **OAuth App**.
2. Set Authorization callback URL to:
   `https://YOUR_PROJECT_ID.supabase.co/auth/v1/callback`
3. Add the GitHub Client ID and Client Secret in **Supabase -> Authentication -> Providers -> GitHub**.
4. **Least-Privilege Separation**:
   - `authService.signInWithOAuth('github')` explicitly requests `read:user user:email` only.
   - Signing in with GitHub does **not** grant BugHunter AI permission to read private repositories, create repair branches, or open pull requests.
   - Repository permissions must be requested separately through the GitHub App / Integration workflow (`/app/github`).

---

## 5. FastAPI Backend & Database Requirements
Frontend route protection (`ProtectedRoute`) only controls UI navigation. The FastAPI backend must independently enforce authentication, authorization, and data isolation:

1. **JWT Verification on Every Protected Endpoint**:
   - Frontend clients obtain the current bearer token via `authService.getAccessToken()` (from `supabase.auth.getSession()`) and pass `Authorization: Bearer <access_token>`.
   - FastAPI must verify the JWT signature against your Supabase project's JWKS (`https://YOUR_PROJECT_ID.supabase.co/auth/v1/.well-known/jwks.json`) or JWT secret, validating `exp`, `aud == "authenticated"`, and `iss`.
   - Reject missing, expired, or invalid tokens with `401 Unauthorized`.

2. **Per-User Resource Ownership**:
   - Extract `user_id` strictly from the verified JWT `sub` claim—never trust a `user_id` sent in a request body or query parameter.
   - Scope all queries and mutations for scans, findings, AI investigations, repair prompts, GitHub repository links, and repair history to `user_id`.

3. **Supabase Postgres Row Level Security (RLS)**:
   - Enable RLS on all user-owned tables in Supabase Postgres:
   ```sql
   ALTER TABLE public.scans ENABLE ROW LEVEL SECURITY;

   CREATE POLICY "Users can manage their own scans"
   ON public.scans
   FOR ALL
   USING (auth.uid() = user_id)
   WITH CHECK (auth.uid() = user_id);
   ```
   - Apply equivalent `auth.uid() = user_id` policies to `findings`, `repairs`, `github_connections`, and `user_settings` tables.

4. **CORS & Backend Secrets**:
   - Restrict FastAPI CORS `allow_origins` to known frontend origins (`http://localhost:5173` in dev, production domain in prod).
   - Keep `SUPABASE_SERVICE_ROLE_KEY`, Gemini API keys, and GitHub App private keys strictly on the backend.
