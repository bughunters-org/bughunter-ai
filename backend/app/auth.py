"""Supabase JWT verification and authenticated user extraction for FastAPI."""

from dataclasses import dataclass
from typing import Any

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError, PyJWKClient

from .config import get_supabase_settings
from .supabase_client import get_supabase_client

_bearer_scheme = HTTPBearer(auto_error=False)
_jwks_clients: dict[str, PyJWKClient] = {}


@dataclass(frozen=True)
class AuthenticatedUser:
    """Verified user identity extracted from a Supabase access token."""

    id: str
    email: str | None = None
    role: str | None = None
    full_name: str | None = None
    avatar_url: str | None = None


def _get_jwks_client(supabase_url: str) -> PyJWKClient:
    jwks_url = f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
    if jwks_url not in _jwks_clients:
        _jwks_clients[jwks_url] = PyJWKClient(jwks_url, cache_keys=True)
    return _jwks_clients[jwks_url]


def verify_supabase_jwt(token: str) -> AuthenticatedUser:
    """Verify a Supabase access token and return the authenticated user identity."""
    settings = get_supabase_settings()
    if not settings.is_configured or not settings.url:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase is not configured on the backend.",
        )

    expected_issuer = f"{settings.url.rstrip('/')}/auth/v1"
    payload: dict[str, Any] | None = None

    try:
        header = jwt.get_unverified_header(token)
        alg = str(header.get("alg", "")).upper()
    except InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    if alg.startswith(("ES", "RS", "PS")):
        try:
            jwks_client = _get_jwks_client(settings.url)
            signing_key = jwks_client.get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                audience="authenticated",
                issuer=expected_issuer,
            )
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired authentication token.",
                headers={"WWW-Authenticate": "Bearer"},
            ) from exc
    elif alg == "HS256" and settings.jwt_secret:
        try:
            payload = jwt.decode(
                token,
                settings.jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
                issuer=expected_issuer,
            )
        except InvalidTokenError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired authentication token.",
                headers={"WWW-Authenticate": "Bearer"},
            ) from exc
    else:
        # Fallback for HS256 projects without SUPABASE_JWT_SECRET: verify via Supabase Auth API
        client = get_supabase_client()
        if client is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Supabase is not configured on the backend.",
            )
        try:
            user_response = client.auth.get_user(token)
            sb_user = getattr(user_response, "user", None)
            if sb_user is None:
                raise ValueError("Missing user in auth response")
            meta = getattr(sb_user, "user_metadata", None) or {}
            return AuthenticatedUser(
                id=str(sb_user.id),
                email=getattr(sb_user, "email", None),
                role=getattr(sb_user, "role", None),
                full_name=meta.get("full_name") or meta.get("name"),
                avatar_url=meta.get("avatar_url"),
            )
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired authentication token.",
                headers={"WWW-Authenticate": "Bearer"},
            ) from exc

    sub = payload.get("sub") if payload else None
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token is missing subject claim.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_meta = payload.get("user_metadata") if isinstance(payload.get("user_metadata"), dict) else {}
    return AuthenticatedUser(
        id=str(sub),
        email=payload.get("email"),
        role=payload.get("role"),
        full_name=user_meta.get("full_name") or user_meta.get("name"),
        avatar_url=user_meta.get("avatar_url"),
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> AuthenticatedUser:
    """FastAPI dependency requiring a valid Supabase Bearer token."""
    if not get_supabase_settings().is_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase is not configured on the backend.",
        )

    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return verify_supabase_jwt(credentials.credentials)
