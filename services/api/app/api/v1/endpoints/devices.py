from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import enforce_tenant_boundary, get_current_user, get_db, require_roles
from app.models.identity import User, UserRole
from app.models.device import Device, SensorModule, SensorModuleType
from app.models.hierarchy import Section
from app.schemas.device import DeviceCreate, DeviceResponse, DeviceUpdate
from app.services.device_service import compute_device_status

router = APIRouter()


@router.get("/", response_model=List[DeviceResponse])
async def list_devices(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Device).options(selectinload(Device.sensor_modules), selectinload(Device.section))
    if current_user.role != UserRole.SUPER_ADMIN:
        stmt = stmt.where(Device.company_id == current_user.company_id)

    result = await db.execute(stmt)
    devices = result.scalars().all()

    response_list = []
    for d in devices:
        status_enum = compute_device_status(d)
        d_dict = {
            "id": d.id,
            "company_id": d.company_id,
            "device_id": d.device_id,
            "name": d.name,
            "device_type": d.device_type,
            "section_id": d.section_id,
            "firmware_version": d.firmware_version,
            "is_enabled": d.is_enabled,
            "last_seen_at": d.last_seen_at,
            "last_sequence": d.last_sequence,
            "total_readings_count": d.total_readings_count,
            "connection_status": status_enum,
            "created_at": d.created_at,
            "updated_at": d.updated_at,
            "sensor_modules": d.sensor_modules,
        }
        response_list.append(DeviceResponse(**d_dict))

    return response_list


@router.post("/", response_model=DeviceResponse, status_code=status.HTTP_201_CREATED)
async def register_device(
    device_in: DeviceCreate,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    # Check device_id uniqueness
    stmt = select(Device).where(Device.device_id == device_in.device_id)
    existing = (await db.execute(stmt)).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Device ID '{device_in.device_id}' is already registered.",
        )

    # Validate section belongs to company if provided
    if device_in.section_id:
        sec_stmt = select(Section).where(Section.id == device_in.section_id)
        sec = (await db.execute(sec_stmt)).scalar_one_or_none()
        if not sec:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mapped Section not found")
        enforce_tenant_boundary(current_user, sec.company_id)

    device = Device(
        company_id=current_user.company_id,
        device_id=device_in.device_id,
        name=device_in.name,
        device_type=device_in.device_type,
        section_id=device_in.section_id,
        firmware_version=device_in.firmware_version,
        is_enabled=device_in.is_enabled,
        last_seen_at=None,
        last_sequence=0,
        total_readings_count=0,
    )
    db.add(device)
    await db.flush()

    # Add default sensor modules for ESP32 DevKit V1 + DHT22
    mod_temp = SensorModule(device_id=device.id, module_type=SensorModuleType.TEMPERATURE, unit="°C", is_physical=True)
    mod_hum = SensorModule(device_id=device.id, module_type=SensorModuleType.HUMIDITY, unit="% RH", is_physical=True)
    db.add_all([mod_temp, mod_hum])

    await db.commit()
    await db.refresh(device)

    stmt = select(Device).where(Device.id == device.id).options(selectinload(Device.sensor_modules))
    refreshed = (await db.execute(stmt)).scalar_one()

    return DeviceResponse(
        id=refreshed.id,
        company_id=refreshed.company_id,
        device_id=refreshed.device_id,
        name=refreshed.name,
        device_type=refreshed.device_type,
        section_id=refreshed.section_id,
        firmware_version=refreshed.firmware_version,
        is_enabled=refreshed.is_enabled,
        last_seen_at=refreshed.last_seen_at,
        last_sequence=refreshed.last_sequence,
        total_readings_count=refreshed.total_readings_count,
        connection_status=compute_device_status(refreshed),
        created_at=refreshed.created_at,
        updated_at=refreshed.updated_at,
        sensor_modules=refreshed.sensor_modules,
    )


@router.put("/{device_id}", response_model=DeviceResponse)
async def update_device(
    device_id: str,
    update_in: DeviceUpdate,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Device).where(Device.id == device_id).options(selectinload(Device.sensor_modules))
    device = (await db.execute(stmt)).scalar_one_or_none()
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")
    enforce_tenant_boundary(current_user, device.company_id)

    if update_in.name is not None:
        device.name = update_in.name
    if update_in.is_enabled is not None:
        device.is_enabled = update_in.is_enabled
    if update_in.firmware_version is not None:
        device.firmware_version = update_in.firmware_version
    if update_in.section_id is not None:
        if update_in.section_id != "":
            sec_stmt = select(Section).where(Section.id == update_in.section_id)
            sec = (await db.execute(sec_stmt)).scalar_one_or_none()
            if not sec:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target Section not found")
            enforce_tenant_boundary(current_user, sec.company_id)
            device.section_id = update_in.section_id
        else:
            device.section_id = None

    await db.commit()
    await db.refresh(device)

    return DeviceResponse(
        id=device.id,
        company_id=device.company_id,
        device_id=device.device_id,
        name=device.name,
        device_type=device.device_type,
        section_id=device.section_id,
        firmware_version=device.firmware_version,
        is_enabled=device.is_enabled,
        last_seen_at=device.last_seen_at,
        last_sequence=device.last_sequence,
        total_readings_count=device.total_readings_count,
        connection_status=compute_device_status(device),
        created_at=device.created_at,
        updated_at=device.updated_at,
        sensor_modules=device.sensor_modules,
    )
