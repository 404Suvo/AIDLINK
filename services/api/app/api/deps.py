from typing import List, Optional
from fastapi import Cookie, Depends, Header, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import settings
from app.database import get_db
from app.models.identity import User, UserAssignment, UserRole
from app.models.hierarchy import Farm, Shed, Section
from app.schemas.auth import TokenPayload
from app.security import decode_token

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_STR}/auth/login",
    auto_error=False,
)


async def get_token_from_header_or_cookie(
    auth_header: Optional[str] = Header(None, alias="Authorization"),
    cookie_token: Optional[str] = Cookie(None, alias="access_token"),
    bearer_token: Optional[str] = Depends(oauth2_scheme),
) -> Optional[str]:
    if auth_header and auth_header.startswith("Bearer "):
        return auth_header[7:]
    if bearer_token:
        return bearer_token
    if cookie_token:
        return cookie_token
    return None


async def get_current_user(
    token: Optional[str] = Depends(get_token_from_header_or_cookie),
    db: AsyncSession = Depends(get_db),
) -> User:
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token missing or invalid",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload_data = decode_token(token)
    if not payload_data or payload_data.get("type") != "access":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user_id = payload_data.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
        )

    stmt = (
        select(User)
        .where(User.id == user_id)
        .options(selectinload(User.assignments), selectinload(User.company))
    )
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Inactive user account",
        )
    return user


def require_roles(allowed_roles: List[UserRole]):
    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role == UserRole.SUPER_ADMIN:
            return current_user
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Required role in {[r.value for r in allowed_roles]}, user has {current_user.role.value}",
            )
        return current_user
    return role_checker


def enforce_tenant_boundary(user: User, target_company_id: Optional[str]):
    """Strict check: Non-superadmins can only access records matching their company_id."""
    if user.role == UserRole.SUPER_ADMIN:
        return
    if not target_company_id or user.company_id != target_company_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cross-tenant access forbidden. You cannot access another company's resources.",
        )


async def check_farm_scope_access(user: User, farm_id: str, db: AsyncSession):
    """Enforces farm assignment scope for COMPANY_STAFF and FARMER."""
    if user.role in (UserRole.SUPER_ADMIN, UserRole.COMPANY_ADMIN):
        return
    # Check if assigned
    stmt = select(UserAssignment).where(
        UserAssignment.user_id == user.id,
        UserAssignment.farm_id == farm_id
    )
    result = await db.execute(stmt)
    if not result.scalar_one_or_none():
        # Also check if assigned via section
        section_stmt = (
            select(UserAssignment)
            .join(Section, UserAssignment.section_id == Section.id)
            .join(Shed, Section.shed_id == Shed.id)
            .where(UserAssignment.user_id == user.id, Shed.farm_id == farm_id)
        )
        sec_res = await db.execute(section_stmt)
        if not sec_res.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You are not assigned to this farm.",
            )
