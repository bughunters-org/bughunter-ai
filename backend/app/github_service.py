"""Real GitHub REST API client for branch creation, commits, and Pull Requests."""

import base64
from typing import Any

import httpx
from fastapi import HTTPException, status

from .config import get_github_token

GITHUB_API = "https://api.github.com"


def _github_headers(token: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }


def _require_github_token() -> str:
    token = get_github_token()
    if not token:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="GITHUB_TOKEN is not configured on the backend.",
        )
    return token


def fetch_file_content(
    owner: str, repo: str, file_path: str, branch: str = "main"
) -> tuple[str | None, str | None]:
    """Fetch a file's decoded text and blob SHA from GitHub, or (None, None) if unavailable."""
    token = get_github_token()
    if not token or not file_path:
        return None, None
    clean_path = file_path.lstrip("/")
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(
                f"{GITHUB_API}/repos/{owner}/{repo}/contents/{clean_path}",
                params={"ref": branch},
                headers=_github_headers(token),
            )
            if resp.status_code != 200:
                return None, None
            data = resp.json()
            encoded = data.get("content")
            sha = data.get("sha")
            if not encoded:
                return None, sha
            decoded = base64.b64decode(encoded).decode("utf-8", errors="replace")
            return decoded, sha
    except Exception:
        return None, None


def create_repair_branch_and_pr(
    *,
    owner: str,
    repo: str,
    base_branch: str,
    repair_branch: str,
    title: str,
    body: str,
    target_file_path: str | None,
    file_content: str,
) -> dict[str, str]:
    """Create a branch on GitHub, commit the repair, and open a Pull Request."""
    token = _require_github_token()
    headers = _github_headers(token)

    try:
        with httpx.Client(timeout=25.0) as client:
            # 1. Get base branch SHA
            ref_resp = client.get(
                f"{GITHUB_API}/repos/{owner}/{repo}/git/ref/heads/{base_branch}",
                headers=headers,
            )
            if ref_resp.status_code >= 400:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"GitHub base branch '{base_branch}' lookup failed: {ref_resp.text[:200]}",
                )
            base_sha = ref_resp.json()["object"]["sha"]

            # 2. Create repair branch (or reuse if already present)
            create_ref_resp = client.post(
                f"{GITHUB_API}/repos/{owner}/{repo}/git/refs",
                headers=headers,
                json={"ref": f"refs/heads/{repair_branch}", "sha": base_sha},
            )
            if create_ref_resp.status_code not in (201, 422):
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"GitHub branch creation failed: {create_ref_resp.text[:200]}",
                )

            # 3. Commit file update (or repair patch record if no file path)
            commit_path = (target_file_path or "").lstrip("/") or f".bughunter/{repair_branch.replace('/', '_')}.md"
            existing_resp = client.get(
                f"{GITHUB_API}/repos/{owner}/{repo}/contents/{commit_path}",
                params={"ref": repair_branch},
                headers=headers,
            )
            existing_sha = (
                existing_resp.json().get("sha") if existing_resp.status_code == 200 else None
            )

            put_payload: dict[str, Any] = {
                "message": f"fix(bughunter): {title[:68]}",
                "content": base64.b64encode(file_content.encode("utf-8")).decode("ascii"),
                "branch": repair_branch,
            }
            if existing_sha:
                put_payload["sha"] = existing_sha

            put_resp = client.put(
                f"{GITHUB_API}/repos/{owner}/{repo}/contents/{commit_path}",
                headers=headers,
                json=put_payload,
            )
            if put_resp.status_code not in (200, 201):
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"GitHub commit failed: {put_resp.text[:200]}",
                )
            repair_commit_sha = put_resp.json()["commit"]["sha"]

            # 4. Open Pull Request
            pr_resp = client.post(
                f"{GITHUB_API}/repos/{owner}/{repo}/pulls",
                headers=headers,
                json={
                    "title": f"[BugHunter AI] {title[:80]}",
                    "head": repair_branch,
                    "base": base_branch,
                    "body": body,
                },
            )
            if pr_resp.status_code == 422:
                # PR might already exist for this head->base
                existing_prs = client.get(
                    f"{GITHUB_API}/repos/{owner}/{repo}/pulls",
                    params={"head": f"{owner}:{repair_branch}", "base": base_branch, "state": "open"},
                    headers=headers,
                )
                if existing_prs.status_code == 200 and existing_prs.json():
                    pr_url = existing_prs.json()[0]["html_url"]
                else:
                    raise HTTPException(
                        status_code=status.HTTP_502_BAD_GATEWAY,
                        detail=f"GitHub PR creation failed: {pr_resp.text[:200]}",
                    )
            elif pr_resp.status_code not in (200, 201):
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"GitHub PR creation failed: {pr_resp.text[:200]}",
                )
            else:
                pr_url = pr_resp.json()["html_url"]

            return {
                "base_commit_sha": base_sha,
                "repair_commit_sha": repair_commit_sha,
                "repair_branch": repair_branch,
                "pull_request_url": pr_url,
            }
    except HTTPException:
        raise
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"GitHub API request failed: {exc}",
        ) from exc
