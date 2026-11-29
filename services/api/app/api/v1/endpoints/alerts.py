from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import enforce_tenant_boundary, get_current_user, get_db, require_roles
from app.models.identity import User, UserRole
from app.models.alert import (
    Alert,
    AlertEvent,
    AlertEventType,
    AlertSeverity,
    AlertStatus,
    ThresholdConfig,
)
from app.models.telemetry import TelemetryMetric, TelemetrySource
from app.schemas.alert import (
    AlertActionRequest,
    AlertResponse,
    ThresholdConfigCreate,
    ThresholdConfigResponse,
    ThresholdConfigUpdate,
)

router = APIRouter()


# ==================== THRESHOLDS ====================
@router.get("/thresholds", response_model=List[ThresholdConfigResponse])
async def list_threshold_configs(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(ThresholdConfig)
    if current_user.role != UserRole.SUPER_ADMIN:
        stmt = stmt.where(ThresholdConfig.company_id == current_user.company_id)
    result = await db.execute(stmt)
    return result.scalars().all()


@router.post("/thresholds", response_model=ThresholdConfigResponse, status_code=status.HTTP_201_CREATED)
async def create_or_update_threshold(
    config_in: ThresholdConfigCreate,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    # Check if threshold for this metric already exists for company
    stmt = select(ThresholdConfig).where(
        ThresholdConfig.company_id == current_user.company_id,
        ThresholdConfig.metric == config_in.metric,
    )
    existing = (await db.execute(stmt)).scalar_one_or_none()

    if existing:
        existing.critical_min = config_in.critical_min
        existing.warning_min = config_in.warning_min
        existing.warning_max = config_in.warning_max
        existing.critical_max = config_in.critical_max
        existing.unit = config_in.unit
        existing.is_enabled = config_in.is_enabled
        existing.is_demo_value = False  # Custom configured by operator!
        await db.commit()
        await db.refresh(existing)
        return existing
    else:
        new_config = ThresholdConfig(
            company_id=current_user.company_id,
            metric=config_in.metric,
            critical_min=config_in.critical_min,
            warning_min=config_in.warning_min,
            warning_max=config_in.warning_max,
            critical_max=config_in.critical_max,
            unit=config_in.unit,
            is_enabled=config_in.is_enabled,
            is_demo_value=config_in.is_demo_value,
        )
        db.add(new_config)
        await db.commit()
        await db.refresh(new_config)
        return new_config


# ==================== ALERTS ====================
@router.get("/", response_model=List[AlertResponse])
async def list_alerts(
    status_filter: Optional[AlertStatus] = None,
    severity_filter: Optional[AlertSeverity] = None,
    source_filter: Optional[TelemetrySource] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Alert)
        .options(selectinload(Alert.events))
        .order_by(desc(Alert.last_triggered_at))
    )
    if current_user.role != UserRole.SUPER_ADMIN:
        stmt = stmt.where(Alert.company_id == current_user.company_id)

    if status_filter:
        stmt = stmt.where(Alert.status == status_filter)
    if severity_filter:
        stmt = stmt.where(Alert.severity == severity_filter)
    if source_filter:
        stmt = stmt.where(Alert.source == source_filter)

    result = await db.execute(stmt)
    return result.scalars().all()


@router.get("/{alert_id}", response_model=AlertResponse)
async def get_alert(
    alert_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Alert).where(Alert.id == alert_id).options(selectinload(Alert.events))
    alert = (await db.execute(stmt)).scalar_one_or_none()
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found")
    enforce_tenant_boundary(current_user, alert.company_id)
    return alert


@router.post("/{alert_id}/acknowledge", response_model=AlertResponse)
async def acknowledge_alert(
    alert_id: str,
    action: AlertActionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Alert).where(Alert.id == alert_id).options(selectinload(Alert.events))
    alert = (await db.execute(stmt)).scalar_one_or_none()
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found")
    enforce_tenant_boundary(current_user, alert.company_id)

    if alert.status == AlertStatus.RESOLVED:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot acknowledge an already resolved alert")

    now = datetime.utcnow()
    alert.status = AlertStatus.ACKNOWLEDGED
    alert.acknowledged_at = now
    alert.acknowledged_by_id = current_user.id

    note_detail = f"Alert acknowledged by {current_user.full_name} ({current_user.role.value})."
    if action.notes:
        note_detail += f" Note: {action.notes}"

    event = AlertEvent(
        alert_id=alert.id,
        event_type=AlertEventType.ACKNOWLEDGED,
        severity=alert.severity,
        actor_id=current_user.id,
        details=note_detail,
        timestamp=now,
    )
    db.add(event)
    await db.commit()
    await db.refresh(alert)
    return alert


@router.post("/{alert_id}/resolve", response_model=AlertResponse)
async def resolve_alert(
    alert_id: str,
    action: AlertActionRequest,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.COMPANY_STAFF])),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Alert).where(Alert.id == alert_id).options(selectinload(Alert.events))
    alert = (await db.execute(stmt)).scalar_one_or_none()
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found")
    enforce_tenant_boundary(current_user, alert.company_id)

    now = datetime.utcnow()
    alert.status = AlertStatus.RESOLVED
    alert.resolved_at = now
    alert.resolved_by_id = current_user.id

    note_detail = f"Alert formally resolved and closed by {current_user.full_name} ({current_user.role.value})."
    if action.notes:
        note_detail += f" Resolution notes: {action.notes}"

    event = AlertEvent(
        alert_id=alert.id,
        event_type=AlertEventType.RESOLVED,
        severity=alert.severity,
        actor_id=current_user.id,
        details=note_detail,
        timestamp=now,
    )
    db.add(event)
    await db.commit()
    await db.refresh(alert)
    return alert
