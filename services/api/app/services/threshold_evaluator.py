from datetime import datetime
from typing import Optional, Tuple
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.alert import (
    Alert,
    AlertEvent,
    AlertEventType,
    AlertSeverity,
    AlertStatus,
    ThresholdConfig,
)
from app.models.telemetry import TelemetryMetric, TelemetrySource
from app.services.websocket_manager import ws_manager


async def evaluate_reading_thresholds(
    db: AsyncSession,
    company_id: str,
    farm_id: str,
    shed_id: str,
    section_id: str,
    metric: TelemetryMetric,
    value: float,
    unit: str,
    source: TelemetrySource,
    timestamp: datetime,
) -> Tuple[Optional[Alert], AlertSeverity]:
    # 1. Fetch active threshold config
    stmt = select(ThresholdConfig).where(
        ThresholdConfig.company_id == company_id,
        ThresholdConfig.metric == metric,
        ThresholdConfig.is_enabled == True,
    )
    result = await db.execute(stmt)
    config = result.scalar_one_or_none()

    # 2. Determine severity
    if metric == TelemetryMetric.FLAME:
        # Prototype flame sensor safety logic
        severity = AlertSeverity.CRITICAL if value > 0.5 else AlertSeverity.NORMAL
    elif config:
        if value <= config.critical_min or value >= config.critical_max:
            severity = AlertSeverity.CRITICAL
        elif value <= config.warning_min or value >= config.warning_max:
            severity = AlertSeverity.WARNING
        else:
            severity = AlertSeverity.NORMAL
    else:
        return None, AlertSeverity.NORMAL

    # 3. Check for existing active alert for this location + metric + source
    alert_stmt = select(Alert).where(
        Alert.section_id == section_id,
        Alert.metric == metric,
        Alert.source == source,
        Alert.status.in_([AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED]),
    )
    alert_result = await db.execute(alert_stmt)
    existing_alert = alert_result.scalar_one_or_none()

    if severity in (AlertSeverity.WARNING, AlertSeverity.CRITICAL):
        if existing_alert:
            existing_alert.current_value = value
            existing_alert.last_triggered_at = timestamp
            # Check for severity change
            if existing_alert.severity != severity:
                old_sev = existing_alert.severity
                existing_alert.severity = severity
                ev_type = AlertEventType.ESCALATED if severity == AlertSeverity.CRITICAL else AlertEventType.DE_ESCALATED
                event = AlertEvent(
                    alert_id=existing_alert.id,
                    event_type=ev_type,
                    severity=severity,
                    actor_id=None,
                    details=f"Alert {ev_type.value} from {old_sev.value} to {severity.value}. Reading: {value} {unit}.",
                    timestamp=timestamp,
                )
                db.add(event)
            await db.flush()
            target_alert = existing_alert
        else:
            # Create new Alert
            new_alert = Alert(
                company_id=company_id,
                farm_id=farm_id,
                shed_id=shed_id,
                section_id=section_id,
                metric=metric,
                source=source,
                severity=severity,
                status=AlertStatus.OPEN,
                trigger_value=value,
                current_value=value,
                unit=unit,
                triggered_at=timestamp,
                last_triggered_at=timestamp,
            )
            db.add(new_alert)
            await db.flush()

            event = AlertEvent(
                alert_id=new_alert.id,
                event_type=AlertEventType.TRIGGERED,
                severity=severity,
                actor_id=None,
                details=f"New {severity.value} condition triggered: {value} {unit} crossed configured threshold boundaries.",
                timestamp=timestamp,
            )
            db.add(event)
            await db.flush()
            target_alert = new_alert

        # Broadcast WebSocket notification
        await ws_manager.broadcast_to_tenant(
            company_id=company_id,
            message={
                "type": "ALERT_TRIGGERED",
                "alert": {
                    "id": target_alert.id,
                    "section_id": section_id,
                    "metric": metric.value,
                    "severity": severity.value,
                    "value": value,
                    "unit": unit,
                    "source": source.value,
                    "triggered_at": timestamp.isoformat(),
                },
            },
        )
        return target_alert, severity

    else:
        # Severity is NORMAL
        if existing_alert:
            existing_alert.current_value = value
            # Record normalized condition event without auto-resolving
            event = AlertEvent(
                alert_id=existing_alert.id,
                event_type=AlertEventType.NORMALIZED_CONDITION,
                severity=AlertSeverity.NORMAL,
                actor_id=None,
                details=f"Current reading ({value} {unit}) returned within normal bounds. Alert remains active pending human operator verification.",
                timestamp=timestamp,
            )
            db.add(event)
            await db.flush()
            return existing_alert, severity

        return None, AlertSeverity.NORMAL
