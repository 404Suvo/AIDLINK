from datetime import datetime, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import check_farm_scope_access, get_current_user, get_db
from app.models.identity import User, UserRole
from app.models.hierarchy import Farm, Shed, Section
from app.models.device import Device
from app.models.telemetry import TelemetryMetric, TelemetryReading, TelemetrySource
from app.schemas.telemetry import LatestTelemetryOverview, TelemetryReadingResponse
from app.services.device_service import compute_device_status

router = APIRouter()


@router.get("/latest", response_model=List[LatestTelemetryOverview])
async def get_latest_telemetry_overview(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Fetch sections scoped to company
    stmt = (
        select(Section)
        .join(Shed, Section.shed_id == Shed.id)
        .join(Farm, Shed.farm_id == Farm.id)
        .options(
            selectinload(Section.shed).selectinload(Shed.farm),
            selectinload(Section.devices),
        )
    )
    if current_user.role != UserRole.SUPER_ADMIN:
        stmt = stmt.where(Section.company_id == current_user.company_id)

    sections = (await db.execute(stmt)).scalars().all()
    overview_list = []

    for sec in sections:
        # Get latest readings strictly from physical hardware (source = PHYSICAL)
        reading_stmt = (
            select(TelemetryReading)
            .where(
                TelemetryReading.section_id == sec.id,
                TelemetryReading.source == TelemetrySource.PHYSICAL,
            )
            .order_by(TelemetryReading.received_at.desc())
            .limit(20)
        )
        readings = (await db.execute(reading_stmt)).scalars().all()

        latest_map = {}
        has_physical = len(readings) > 0
        last_time = None

        for r in readings:
            if not last_time or r.received_at > last_time:
                last_time = r.received_at
            if r.metric not in latest_map:
                latest_map[r.metric] = r.value

        active_dev = sec.devices[0].device_id if sec.devices else None
        conn_status = compute_device_status(sec.devices[0]).value if sec.devices else None
        flame_val = latest_map.get(TelemetryMetric.FLAME)

        overview_list.append(
            LatestTelemetryOverview(
                section_id=sec.id,
                section_name=sec.name,
                shed_id=sec.shed.id,
                shed_name=sec.shed.name,
                farm_id=sec.shed.farm.id,
                farm_name=sec.shed.farm.name,
                temperature_c=latest_map.get(TelemetryMetric.TEMPERATURE),
                humidity_pct=latest_map.get(TelemetryMetric.HUMIDITY),
                light_lux=latest_map.get(TelemetryMetric.LIGHT),
                soil_moisture_pct=latest_map.get(TelemetryMetric.SOIL_MOISTURE),
                smoke_gas_ppm=latest_map.get(TelemetryMetric.SMOKE_GAS),
                smoke_raw=int(latest_map.get(TelemetryMetric.SMOKE_GAS)) if latest_map.get(TelemetryMetric.SMOKE_GAS) is not None else None,
                flame_detected=(flame_val is not None and flame_val > 0.5),
                connection_status=conn_status,
                last_reading_at=last_time,
                has_physical_data=has_physical,
                active_device_id=active_dev,
            )
        )

    return overview_list


@router.get("/history", response_model=List[TelemetryReadingResponse])
async def get_telemetry_history(
    metric: Optional[TelemetryMetric] = None,
    section_id: Optional[str] = None,
    farm_id: Optional[str] = None,
    source: Optional[TelemetrySource] = None,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    limit: int = Query(100, ge=1, le=1000),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(TelemetryReading).order_by(desc(TelemetryReading.received_at))
    if current_user.role != UserRole.SUPER_ADMIN:
        stmt = stmt.where(TelemetryReading.company_id == current_user.company_id)

    if metric:
        stmt = stmt.where(TelemetryReading.metric == metric)
    if section_id:
        stmt = stmt.where(TelemetryReading.section_id == section_id)
    if farm_id:
        stmt = stmt.where(TelemetryReading.farm_id == farm_id)
    if source:
        stmt = stmt.where(TelemetryReading.source == source)
    if start_time:
        stmt = stmt.where(TelemetryReading.received_at >= start_time)
    if end_time:
        stmt = stmt.where(TelemetryReading.received_at <= end_time)

    stmt = stmt.limit(limit)
    result = await db.execute(stmt)
    return result.scalars().all()
