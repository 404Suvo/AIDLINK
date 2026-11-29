from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import check_farm_scope_access, enforce_tenant_boundary, get_current_user, get_db, require_roles
from app.models.identity import User, UserRole
from app.models.hierarchy import Farm, Shed, Section, Flock, EntityStatus, FlockStatus
from app.schemas.hierarchy import (
    FarmCreate,
    FarmResponse,
    FarmUpdate,
    FlockCreate,
    FlockResponse,
    FlockUpdate,
    SectionCreate,
    SectionResponse,
    SectionUpdate,
    ShedCreate,
    ShedResponse,
    ShedUpdate,
)

router = APIRouter()


# ==================== FARMS ====================
@router.get("/", response_model=List[FarmResponse])
async def list_farms(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Farm)
        .options(
            selectinload(Farm.sheds).selectinload(Shed.sections).selectinload(Section.flocks)
        )
    )
    if current_user.role != UserRole.SUPER_ADMIN:
        stmt = stmt.where(Farm.company_id == current_user.company_id)

    result = await db.execute(stmt)
    farms = result.scalars().all()
    return farms


@router.post("/", response_model=FarmResponse, status_code=status.HTTP_201_CREATED)
async def create_farm(
    farm_in: FarmCreate,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    farm = Farm(
        company_id=current_user.company_id,
        name=farm_in.name,
        location=farm_in.location,
        status=farm_in.status,
    )
    db.add(farm)
    await db.commit()
    await db.refresh(farm)

    stmt = (
        select(Farm)
        .where(Farm.id == farm.id)
        .options(selectinload(Farm.sheds).selectinload(Shed.sections).selectinload(Section.flocks))
    )
    return (await db.execute(stmt)).scalar_one()


@router.get("/flocks/all", response_model=List[FlockResponse])
async def list_flocks(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Flock)
    if current_user.role != UserRole.SUPER_ADMIN:
        stmt = stmt.where(Flock.company_id == current_user.company_id)
    result = await db.execute(stmt)
    return result.scalars().all()


@router.get("/{farm_id}", response_model=FarmResponse)
async def get_farm(
    farm_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Farm)
        .where(Farm.id == farm_id)
        .options(selectinload(Farm.sheds).selectinload(Shed.sections).selectinload(Section.flocks))
    )
    farm = (await db.execute(stmt)).scalar_one_or_none()
    if not farm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm not found")

    enforce_tenant_boundary(current_user, farm.company_id)
    await check_farm_scope_access(current_user, farm.id, db)
    return farm


# ==================== SHEDS ====================
@router.post("/{farm_id}/sheds", response_model=ShedResponse, status_code=status.HTTP_201_CREATED)
async def create_shed(
    farm_id: str,
    shed_in: ShedCreate,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Farm).where(Farm.id == farm_id)
    farm = (await db.execute(stmt)).scalar_one_or_none()
    if not farm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm not found")
    enforce_tenant_boundary(current_user, farm.company_id)

    shed = Shed(
        company_id=current_user.company_id,
        farm_id=farm.id,
        name=shed_in.name,
        status=shed_in.status,
    )
    db.add(shed)
    await db.commit()
    await db.refresh(shed)

    stmt = (
        select(Shed)
        .where(Shed.id == shed.id)
        .options(selectinload(Shed.sections).selectinload(Section.flocks))
    )
    return (await db.execute(stmt)).scalar_one()


# ==================== SECTIONS ====================
@router.post("/sheds/{shed_id}/sections", response_model=SectionResponse, status_code=status.HTTP_201_CREATED)
async def create_section(
    shed_id: str,
    section_in: SectionCreate,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Shed).where(Shed.id == shed_id)
    shed = (await db.execute(stmt)).scalar_one_or_none()
    if not shed:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shed not found")
    enforce_tenant_boundary(current_user, shed.company_id)

    section = Section(
        company_id=current_user.company_id,
        shed_id=shed.id,
        name=section_in.name,
        status=section_in.status,
    )
    db.add(section)
    await db.commit()
    await db.refresh(section)

    stmt = (
        select(Section)
        .where(Section.id == section.id)
        .options(selectinload(Section.flocks))
    )
    return (await db.execute(stmt)).scalar_one()


# ==================== FLOCKS ====================
@router.post("/sections/{section_id}/flocks", response_model=FlockResponse, status_code=status.HTTP_201_CREATED)
async def create_flock(
    section_id: str,
    flock_in: FlockCreate,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Section).where(Section.id == section_id)
    section = (await db.execute(stmt)).scalar_one_or_none()
    if not section:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Section not found")
    enforce_tenant_boundary(current_user, section.company_id)

    flock = Flock(
        company_id=current_user.company_id,
        section_id=section.id,
        batch_identifier=flock_in.batch_identifier,
        bird_count=flock_in.bird_count,
        initial_count=flock_in.initial_count,
        placement_date=flock_in.placement_date,
        status=flock_in.status,
        notes=flock_in.notes,
    )
    db.add(flock)
    await db.commit()
    await db.refresh(flock)
    return flock
