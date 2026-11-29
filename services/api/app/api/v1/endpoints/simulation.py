from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import enforce_tenant_boundary, get_current_user, get_db, require_roles
from app.models.identity import User, UserRole
from app.models.hierarchy import Section
from app.models.telemetry import TelemetryMetric, TelemetryReading, TelemetrySource
from app.schemas.simulation import SimulationControlRequest, SimulationReadingIn
from app.services.threshold_evaluator import evaluate_reading_thresholds
from app.services.websocket_manager import ws_manager

router = APIRouter()


@router.post("/inject", status_code=status.HTTP_201_CREATED)
async def inject_simulated_readings(
    payload: SimulationReadingIn,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.COMPANY_STAFF])),
    db: AsyncSession = Depends(get_db),
):
    """
    Explicit simulation injection endpoint.
    MANDATORY RULE: Assigned source is ALWAYS TelemetrySource.SIMULATED.
    Clients have NO authority to submit PHYSICAL source via this endpoint.
    """
    sec_stmt = select(Section).where(Section.id == payload.section_id)
    section = (await db.execute(sec_stmt)).scalar_one_or_none()
    if not section:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target section not found")

    enforce_tenant_boundary(current_user, section.company_id)
    now = datetime.utcnow()
    created_readings = []

    metrics_to_record = []
    if payload.temperature_c is not None:
        metrics_to_record.append((TelemetryMetric.TEMPERATURE, payload.temperature_c, "°C"))
    if payload.humidity_pct is not None:
        metrics_to_record.append((TelemetryMetric.HUMIDITY, payload.humidity_pct, "% RH"))
    if payload.light_lux is not None:
        metrics_to_record.append((TelemetryMetric.LIGHT, payload.light_lux, "lux"))
    if payload.soil_moisture_pct is not None:
        metrics_to_record.append((TelemetryMetric.SOIL_MOISTURE, payload.soil_moisture_pct, "%"))
    if payload.smoke_gas_ppm is not None:
        metrics_to_record.append((TelemetryMetric.SMOKE_GAS, payload.smoke_gas_ppm, "ppm"))

    for metric, val, unit in metrics_to_record:
        reading = TelemetryReading(
            company_id=section.company_id,
            farm_id=payload.farm_id,
            shed_id=payload.shed_id,
            section_id=section.id,
            device_id=None,
            metric=metric,
            value=val,
            unit=unit,
            source=TelemetrySource.SIMULATED,  # FORCED SIMULATED
            received_at=now,
        )
        db.add(reading)
        created_readings.append(reading)

        # Evaluate threshold for simulated reading
        await evaluate_reading_thresholds(
            db=db,
            company_id=section.company_id,
            farm_id=payload.farm_id,
            shed_id=payload.shed_id,
            section_id=section.id,
            metric=metric,
            value=val,
            unit=unit,
            source=TelemetrySource.SIMULATED,
            timestamp=now,
        )

    await db.commit()

    # Broadcast simulated telemetry event
    await ws_manager.broadcast_to_tenant(
        company_id=section.company_id,
        message={
            "type": "SIMULATED_TELEMETRY_UPDATED",
            "section_id": section.id,
            "readings": [
                {"metric": m.value, "value": v, "unit": u, "source": TelemetrySource.SIMULATED.value}
                for m, v, u in metrics_to_record
            ],
            "timestamp": now.isoformat(),
        },
    )

    return {
        "status": "SUCCESS",
        "source": "SIMULATED",
        "injected_count": len(created_readings),
        "disclaimer": "Simulated demonstration data injected successfully.",
    }


@router.post("/control")
async def control_simulation(
    action: SimulationControlRequest,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.COMPANY_STAFF])),
):
    """Controls simulation engine state (START, PAUSE, RESET, GENERATE_SPIKE)."""
    return {
        "action": action.action,
        "status": "ACKNOWLEDGED",
        "target_metric": action.target_metric,
        "target_section_id": action.target_section_id,
        "message": f"Simulation engine action '{action.action}' processed.",
    }
