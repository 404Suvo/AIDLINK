from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user, get_db, require_roles
from app.models.identity import User, UserAssignment, UserRole
from app.schemas.user import UserAssignmentCreate, UserCreate, UserResponse, UserUpdate
from app.security import get_password_hash

router = APIRouter()


@router.get("/", response_model=List[UserResponse])
async def list_users(
    company_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(User).options(selectinload(User.assignments), selectinload(User.company))
    if current_user.role == UserRole.SUPER_ADMIN:
        if company_id:
            stmt = stmt.where(User.company_id == company_id)
    else:
        stmt = stmt.where(User.company_id == current_user.company_id)

    result = await db.execute(stmt)
    return result.scalars().all()


@router.post("/", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_user(
    user_in: UserCreate,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    target_company_id = user_in.company_id or current_user.company_id
    if current_user.role != UserRole.SUPER_ADMIN and target_company_id != current_user.company_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cross-tenant user creation forbidden")

    # Check email duplicate
    stmt = select(User).where(User.email == user_in.email)
    existing = (await db.execute(stmt)).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")

    user = User(
        email=user_in.email,
        hashed_password=get_password_hash(user_in.password),
        full_name=user_in.full_name,
        role=user_in.role,
        company_id=target_company_id,
        is_active=user_in.is_active,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    stmt = select(User).where(User.id == user.id).options(selectinload(User.assignments))
    user_with_assignments = (await db.execute(stmt)).scalar_one()
    return user_with_assignments


@router.post("/{user_id}/assignments", response_model=UserResponse)
async def assign_user_scope(
    user_id: str,
    assignment_in: UserAssignmentCreate,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(User).where(User.id == user_id).options(selectinload(User.assignments))
    user = (await db.execute(stmt)).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if current_user.role != UserRole.SUPER_ADMIN and user.company_id != current_user.company_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cross-tenant assignment forbidden")

    assignment = UserAssignment(
        user_id=user.id,
        farm_id=assignment_in.farm_id,
        section_id=assignment_in.section_id,
    )
    db.add(assignment)
    await db.commit()

    stmt = select(User).where(User.id == user_id).options(selectinload(User.assignments))
    updated_user = (await db.execute(stmt)).scalar_one()
    return updated_user
