from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import CurrentUser, get_current_user
from app.models import User
from app.schemas.auth import LoginRequest, MeResponse, TokenResponse
from app.security import create_access_token, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _authenticate(db: Session, username: str, password: str) -> User:
    user = db.scalar(select(User).where(User.username == username))
    if user is None or not user.active or not verify_password(password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")
    return user


def _issue_token(user: User) -> TokenResponse:
    token = create_access_token({"uid": user.id, "role": user.role.value})
    return TokenResponse(
        access_token=token,
        role=user.role,
        full_name=user.full_name,
        operator_id=user.operator_id,
    )


@router.post("/login", response_model=TokenResponse)
def login_json(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = _authenticate(db, payload.username, payload.password)
    return _issue_token(user)


@router.post("/token", response_model=TokenResponse)
def login_form(
    form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)
) -> TokenResponse:
    """OAuth2 password-flow form endpoint — lets /docs 'Authorize' work directly."""
    user = _authenticate(db, form_data.username, form_data.password)
    return _issue_token(user)


@router.get("/me", response_model=MeResponse)
def me(current_user: CurrentUser = Depends(get_current_user)) -> MeResponse:
    return MeResponse(
        username=current_user.username,
        role=current_user.role,
        full_name=current_user.full_name,
        operator_id=current_user.operator_id,
    )
