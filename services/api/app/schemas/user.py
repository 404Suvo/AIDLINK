from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, EmailStr
from app.models.identity import UserRole


class UserAssignmentSchema(BaseModel):
    id: str
    farm_id: Optional[str] = None
    section_id: Optional[str] = None

    class Config:
        from_attributes = True


class UserBase(BaseModel):
    email: str
    full_name: str
    role: UserRole
    company_id: Optional[str] = None
    is_active: bool = True


class UserCreate(UserBase):
    password: str


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None
    password: Optional[str] = None
    role: Optional[UserRole] = None
    is_active: Optional[bool] = None


class UserAssignmentCreate(BaseModel):
    farm_id: Optional[str] = None
    section_id: Optional[str] = None


class UserResponse(UserBase):
    id: str
    created_at: datetime
    updated_at: datetime
    assignments: List[UserAssignmentSchema] = []

    class Config:
        from_attributes = True
