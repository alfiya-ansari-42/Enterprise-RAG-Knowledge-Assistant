
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import settings


# Read Bearer token from incoming requests
bearer_scheme = HTTPBearer(auto_error=False)


def create_access_token() -> tuple[str, int]:
    """
    Generate a signed JWT access token.

    The token expires after the configured session duration.
    """

    expiry_hours = settings.session_expiry_hours

    expires_at = datetime.now(timezone.utc) + timedelta(
        hours=expiry_hours
    )

    payload = {
        "sub": "authorized_user",
        "exp": expires_at
    }

    token = jwt.encode(
        payload,
        settings.session_secret_key,
        algorithm="HS256"
    )

    return token, expiry_hours * 3600


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme)
):
    """
    Validate the JWT token supplied in the Authorization header.
    """

    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please enter the access PIN.",
            headers={"WWW-Authenticate": "Bearer"}
        )

    token = credentials.credentials

    try:
        payload = jwt.decode(
            token,
            settings.session_secret_key,
            algorithms=["HS256"]
        )

        user_id = payload.get("sub")

        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication token."
            )

        return {"user_id": user_id}

    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your session has expired. Please enter the access PIN again.",
            headers={"WWW-Authenticate": "Bearer"}
        )

    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"}
        )
