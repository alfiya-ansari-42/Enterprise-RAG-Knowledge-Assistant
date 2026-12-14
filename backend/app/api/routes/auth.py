
import secrets

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.security import create_access_token


router = APIRouter()


class PinVerificationRequest(BaseModel):
    pin: str = Field(min_length=4, max_length=20)


class PinVerificationResponse(BaseModel):
    success: bool
    access_token: str
    token_type: str
    expires_in: int
    message: str


@router.post(
    "/verify-pin",
    response_model=PinVerificationResponse
)
def verify_pin(request: PinVerificationRequest):

    # Compare PINs securely
    if not secrets.compare_digest(
        request.pin,
        settings.access_pin
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect access PIN."
        )

    # Generate a signed session token
    access_token, expires_in = create_access_token()

    return PinVerificationResponse(
        success=True,
        access_token=access_token,
        token_type="bearer",
        expires_in=expires_in,
        message="Access granted successfully."
    )
