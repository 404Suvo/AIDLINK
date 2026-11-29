from datetime import datetime
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.alert import AlertSeverity, AlertStatus
from app.models.telemetry import TelemetryMetric, TelemetrySource
from app.services.threshold_evaluator import evaluate_reading_thresholds


@pytest.mark.asyncio
async def test_threshold_validation_order(client: AsyncClient, seed_test_data):
    # Login as Admin A
    login_a = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin_a@test.local", "password": "TestPass123!"},
    )
    headers_a = {"Authorization": f"Bearer {login_a.json()['access_token']}"}

    # Inverted boundaries: warning_min (35) > warning_max (25)
    invalid_payload = {
        "metric": "TEMPERATURE",
        "critical_min": 10.0,
        "warning_min": 35.0,
        "warning_max": 25.0,
        "critical_max": 40.0,
        "unit": "°C",
        "is_enabled": True,
    }
    response = await client.post("/api/v1/alerts/thresholds", json=invalid_payload, headers=headers_a)
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_threshold_severity_evaluation_and_lifecycle(db_session: AsyncSession, seed_test_data):
    comp_id = seed_test_data["comp_a"].id
    farm_id = seed_test_data["farm_a"].id
    sec_id = seed_test_data["sec_a"].id
    now = datetime.utcnow()

    # 1. Normal reading (26.0°C inside [22.0, 32.0])
    alert, sev = await evaluate_reading_thresholds(
        db=db_session,
        company_id=comp_id,
        farm_id=farm_id,
        shed_id="shed-1",
        section_id=sec_id,
        metric=TelemetryMetric.TEMPERATURE,
        value=26.0,
        unit="°C",
        source=TelemetrySource.PHYSICAL,
        timestamp=now,
    )
    assert sev == AlertSeverity.NORMAL
    assert alert is None

    # 2. Warning reading (33.0°C between warning_max 32.0 and critical_max 36.0)
    alert, sev = await evaluate_reading_thresholds(
        db=db_session,
        company_id=comp_id,
        farm_id=farm_id,
        shed_id="shed-1",
        section_id=sec_id,
        metric=TelemetryMetric.TEMPERATURE,
        value=33.0,
        unit="°C",
        source=TelemetrySource.PHYSICAL,
        timestamp=now,
    )
    assert sev == AlertSeverity.WARNING
    assert alert is not None
    assert alert.status == AlertStatus.OPEN
    alert_id = alert.id

    # 3. Critical escalation (37.0°C >= critical_max 36.0)
    alert, sev = await evaluate_reading_thresholds(
        db=db_session,
        company_id=comp_id,
        farm_id=farm_id,
        shed_id="shed-1",
        section_id=sec_id,
        metric=TelemetryMetric.TEMPERATURE,
        value=37.0,
        unit="°C",
        source=TelemetrySource.PHYSICAL,
        timestamp=now,
    )
    assert sev == AlertSeverity.CRITICAL
    assert alert.id == alert_id
    assert alert.severity == AlertSeverity.CRITICAL

    # 4. Return to normal condition (25.0°C)
    # Critical requirement: Alert MUST REMAIN OPEN, NOT AUTO-RESOLVE!
    alert, sev = await evaluate_reading_thresholds(
        db=db_session,
        company_id=comp_id,
        farm_id=farm_id,
        shed_id="shed-1",
        section_id=sec_id,
        metric=TelemetryMetric.TEMPERATURE,
        value=25.0,
        unit="°C",
        source=TelemetrySource.PHYSICAL,
        timestamp=now,
    )
    assert sev == AlertSeverity.NORMAL
    assert alert.id == alert_id
    assert alert.status == AlertStatus.OPEN  # Stays OPEN!
