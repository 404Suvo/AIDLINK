import json
import uuid
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import enforce_tenant_boundary, get_current_user, get_db, require_roles
from app.models.identity import User, UserRole
from app.models.device import Device, DeviceAvailabilityLog, DeviceCommand, SensorModule, SensorModuleType
from app.models.hierarchy import Section
from app.models.telemetry import TelemetryReading
from app.schemas.device import (
    DeviceCommandCreate,
    DeviceCommandResponse,
    DeviceCreate,
    DeviceResponse,
    DeviceUpdate,
)
from app.schemas.telemetry import TelemetryReadingResponse
from app.services.device_service import compute_device_status
from app.services.mqtt_publisher import publish_device_command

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

    # Add default sensor modules for ESP32 DevKit V1 hardware suite
    modules = [
        SensorModule(device_id=device.id, module_type=SensorModuleType.TEMPERATURE, unit="°C", is_physical=True),
        SensorModule(device_id=device.id, module_type=SensorModuleType.HUMIDITY, unit="% RH", is_physical=True),
        SensorModule(device_id=device.id, module_type=SensorModuleType.LIGHT, unit="lux", is_physical=True),
        SensorModule(device_id=device.id, module_type=SensorModuleType.SOIL_MOISTURE, unit="%", is_physical=True),
        SensorModule(device_id=device.id, module_type=SensorModuleType.SMOKE_GAS, unit="raw ADC", is_physical=True),
        SensorModule(device_id=device.id, module_type=SensorModuleType.FLAME, unit="status", is_physical=True),
    ]
    db.add_all(modules)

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


async def _dispatch_command_internal(
    device_id: str,
    command_type: str,
    payload: Optional[dict],
    current_user: User,
    db: AsyncSession,
) -> DeviceCommand:
    stmt = select(Device).where((Device.device_id == device_id) | (Device.id == device_id))
    device = (await db.execute(stmt)).scalar_one_or_none()
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Device '{device_id}' not found.")

    enforce_tenant_boundary(current_user, device.company_id)

    command_id = f"cmd-{uuid.uuid4().hex[:8]}"
    payload_str = json.dumps(payload) if payload else None

    # Record command in database
    cmd = DeviceCommand(
        device_id=device.id,
        command_id=command_id,
        command_type=command_type,
        command_payload=payload_str,
        requested_by=current_user.id,
        execution_status="PENDING",
    )
    db.add(cmd)
    await db.flush()

    # Dispatch to Mosquitto / EMQX MQTT broker
    published = publish_device_command(
        device_id=device.device_id,
        command_id=command_id,
        command_type=command_type,
        payload=payload,
    )

    if published:
        cmd.execution_status = "SENT"
    else:
        cmd.execution_status = "FAILED"
        cmd.response_message = "MQTT broker publish failed"

    await db.commit()
    await db.refresh(cmd)
    return cmd


@router.get("/{device_id}", response_model=DeviceResponse)
async def get_device(
    device_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Device)
        .where((Device.id == device_id) | (Device.device_id == device_id))
        .options(selectinload(Device.sensor_modules), selectinload(Device.section))
    )
    device = (await db.execute(stmt)).scalar_one_or_none()
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Device '{device_id}' not found.")
    enforce_tenant_boundary(current_user, device.company_id)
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


@router.get("/{device_id}/status")
async def get_device_status(
    device_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Device)
        .where((Device.id == device_id) | (Device.device_id == device_id))
    )
    device = (await db.execute(stmt)).scalar_one_or_none()
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Device '{device_id}' not found.")
    enforce_tenant_boundary(current_user, device.company_id)

    # Get latest command
    cmd_stmt = (
        select(DeviceCommand)
        .where(DeviceCommand.device_id == device.id)
        .order_by(desc(DeviceCommand.created_at))
        .limit(1)
    )
    last_cmd = (await db.execute(cmd_stmt)).scalar_one_or_none()

    # Get latest availability
    avail_stmt = (
        select(DeviceAvailabilityLog)
        .where(DeviceAvailabilityLog.device_id == device.id)
        .order_by(desc(DeviceAvailabilityLog.timestamp))
        .limit(1)
    )
    last_avail = (await db.execute(avail_stmt)).scalar_one_or_none()

    return {
        "device_id": device.device_id,
        "name": device.name,
        "is_enabled": device.is_enabled,
        "connection_status": compute_device_status(device),
        "last_seen_at": device.last_seen_at,
        "last_sequence": device.last_sequence,
        "last_availability": last_avail.status if last_avail else ("ONLINE" if device.last_seen_at else "OFFLINE"),
        "last_command": {
            "command_id": last_cmd.command_id,
            "command_type": last_cmd.command_type,
            "status": last_cmd.execution_status,
            "dispatched_at": last_cmd.dispatched_at,
            "acknowledged_at": last_cmd.acknowledged_at,
            "response_message": last_cmd.response_message,
        } if last_cmd else None,
    }


@router.post("/{device_id}/commands/alert-on", response_model=DeviceCommandResponse, status_code=status.HTTP_201_CREATED)
async def activate_device_alert(
    device_id: str,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.COMPANY_STAFF, UserRole.FARMER])),
    db: AsyncSession = Depends(get_db),
):
    """
    Direction B: Website -> FastAPI -> MQTT -> ESP32
    Activate physical alert buzzer/siren.
    """
    return await _dispatch_command_internal(
        device_id=device_id,
        command_type="ALERT_ON",
        payload={"action": "ACTIVATE_ALERT", "duration_sec": 30},
        current_user=current_user,
        db=db,
    )


@router.post("/{device_id}/commands/alert-off", response_model=DeviceCommandResponse, status_code=status.HTTP_201_CREATED)
async def deactivate_device_alert(
    device_id: str,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.COMPANY_STAFF, UserRole.FARMER])),
    db: AsyncSession = Depends(get_db),
):
    """
    Direction B: Website -> FastAPI -> MQTT -> ESP32
    Deactivate/Silence physical alert buzzer/siren.
    """
    return await _dispatch_command_internal(
        device_id=device_id,
        command_type="ALERT_OFF",
        payload={"action": "DEACTIVATE_ALERT"},
        current_user=current_user,
        db=db,
    )


@router.post("/{device_id}/commands", response_model=DeviceCommandResponse, status_code=status.HTTP_201_CREATED)
async def send_device_command(
    device_id: str,
    cmd_in: DeviceCommandCreate,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.COMPANY_STAFF, UserRole.FARMER])),
    db: AsyncSession = Depends(get_db),
):
    """
    Dispatch a remote hardware command to the physical ESP32 via MQTT.
    """
    return await _dispatch_command_internal(
        device_id=device_id,
        command_type=cmd_in.command_type,
        payload=cmd_in.payload,
        current_user=current_user,
        db=db,
    )


@router.get("/{device_id}/commands", response_model=List[DeviceCommandResponse])
async def list_device_commands(
    device_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Fetch command audit log and execution status for a specific device.
    """
    stmt = select(Device).where(Device.device_id == device_id)
    device = (await db.execute(stmt)).scalar_one_or_none()
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Device '{device_id}' not found.")

    enforce_tenant_boundary(current_user, device.company_id)

    cmd_stmt = (
        select(DeviceCommand)
        .where(DeviceCommand.device_id == device.id)
        .order_by(desc(DeviceCommand.created_at))
        .limit(50)
    )
    commands = (await db.execute(cmd_stmt)).scalars().all()
    return commands


@router.get("/{device_id}/telemetry", response_model=List[TelemetryReadingResponse])
async def get_device_telemetry_history(
    device_id: str,
    limit: int = 50,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Fetch recent telemetry readings emitted by this physical device.
    """
    stmt = select(Device).where(Device.device_id == device_id)
    device = (await db.execute(stmt)).scalar_one_or_none()
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Device '{device_id}' not found.")

    enforce_tenant_boundary(current_user, device.company_id)

    tel_stmt = (
        select(TelemetryReading)
        .where(TelemetryReading.device_id == device.id)
        .order_by(desc(TelemetryReading.received_at))
        .limit(limit)
    )
    readings = (await db.execute(tel_stmt)).scalars().all()
    return readings

