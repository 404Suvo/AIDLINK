from typing import Optional
from pydantic import BaseModel, EmailStr
from app.models.identity import UserRole


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    refresh_token: Optional[str] = None
    role: UserRole
    company_id: Optional[str] = None
    user_id: str
    full_name: str
    email: str


class TokenPayload(BaseModel):
    sub: str  # user_id
    role: UserRole
    company_id: Optional[str] = None
    email: Optional[str] = None
    exp: Optional[int] = None


class LoginRequest(BaseModel):
    email: str
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str
