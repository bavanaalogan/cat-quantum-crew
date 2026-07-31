from pydantic import BaseModel

from app.models import UserRole


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: UserRole
    full_name: str
    operator_id: str | None = None


class MeResponse(BaseModel):
    username: str
    role: UserRole
    full_name: str
    operator_id: str | None = None
