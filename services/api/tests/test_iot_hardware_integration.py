import json
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.alert import Alert, AlertSeverity, AlertStatus
from app.models.device import Device, DeviceAvailabilityLog, DeviceCommand
from app.models.hierarchy import Section
from app.models.telemetry import TelemetryMetric, TelemetryReading, TelemetrySource
from app.worker import (
    process_availability_message,
    process_command_ack_message,
    process_telemetry_message,
)


@pytest.mark.asyncio
async def test_full_hardware_telemetry_pipeline(seed_test_data, db_session: AsyncSession):
    """
    Test end-to-end multi-sensor physical telemetry ingestion,
    database persistence, and sequence validation.
    """
    comp_a = seed_test_data["comp_a"]
    sec_a = seed_test_data["sec_a"]

    # 1. Create and map an ESP32 hardware device to section A
    device = Device(
        company_id=comp_a.id,
        device_id="esp32-test-integration-01",
        name="Physical Farm Test Unit",
        device_type="ESP32_DEVKIT_V1_DHT22",
        section_id=sec_a.id,
        firmware_version="1.0.0",
        is_enabled=True,
        last_seen_at=None,
        last_sequence=0,
        total_readings_count=0,
    )
    db_session.add(device)
    await db_session.commit()

    # 2. Simulate MQTT telemetry packet from the physical ESP32
    telemetry_payload = {
        "schema_version": 1,
        "device_id": "esp32-test-integration-01",
        "sequence": 101,
        "captured_at": "2026-11-30T12:00:00Z",
        "firmware_version": "1.0.0",
        "temperature_c": 29.5,
        "humidity_pct": 65.0,
        "soil_moisture_raw": 1900,
        "soil_moisture_pct": 48.0,
        "light_lux": 350.0,
        "smoke_raw": 420,
        "flame_detected": False,
        "buzzer_state": False,
        "sensor_status": {
            "dht22": "OK",
            "soil": "OK",
            "mq2": "OK",
            "bh1750": "OK",
            "flame": "OK",
        },
    }

    topic = "poultrycare/v1/devices/esp32-test-integration-01/telemetry"
    await process_telemetry_message(topic, json.dumps(telemetry_payload), db=db_session)

    # 3. Verify persistence & source segregation
    dev_res = await db_session.execute(
        select(Device).where(Device.device_id == "esp32-test-integration-01")
    )
    updated_dev = dev_res.scalar_one()
    assert updated_dev.last_seen_at is not None
    assert updated_dev.last_sequence == 101
    assert updated_dev.total_readings_count >= 5

    # Check telemetry readings
    readings_res = await db_session.execute(
        select(TelemetryReading).where(TelemetryReading.device_id == updated_dev.id)
    )
    readings = readings_res.scalars().all()
    metrics = {r.metric: r for r in readings}

    # Check all metrics recorded with PHYSICAL source
    assert TelemetryMetric.TEMPERATURE in metrics
    assert metrics[TelemetryMetric.TEMPERATURE].value == 29.5
    assert metrics[TelemetryMetric.TEMPERATURE].source == TelemetrySource.PHYSICAL

    assert TelemetryMetric.HUMIDITY in metrics
    assert metrics[TelemetryMetric.HUMIDITY].value == 65.0
    assert metrics[TelemetryMetric.HUMIDITY].source == TelemetrySource.PHYSICAL

    assert TelemetryMetric.LIGHT in metrics
    assert metrics[TelemetryMetric.LIGHT].value == 350.0
    assert metrics[TelemetryMetric.LIGHT].source == TelemetrySource.PHYSICAL

    assert TelemetryMetric.SOIL_MOISTURE in metrics
    assert metrics[TelemetryMetric.SOIL_MOISTURE].value == 48.0
    assert metrics[TelemetryMetric.SOIL_MOISTURE].source == TelemetrySource.PHYSICAL

    assert TelemetryMetric.SMOKE_GAS in metrics
    assert metrics[TelemetryMetric.SMOKE_GAS].value == 420.0
    assert metrics[TelemetryMetric.SMOKE_GAS].source == TelemetrySource.PHYSICAL

    assert TelemetryMetric.FLAME in metrics
    assert metrics[TelemetryMetric.FLAME].value == 0.0

    # 4. Test duplicate sequence rejection (QoS 1 idempotency)
    initial_count = updated_dev.total_readings_count
    await process_telemetry_message(topic, json.dumps(telemetry_payload), db=db_session)

    dev_check = (await db_session.execute(
        select(Device).where(Device.device_id == "esp32-test-integration-01")
    )).scalar_one()
    assert dev_check.total_readings_count == initial_count  # No duplicate inserts


@pytest.mark.asyncio
async def test_flame_detection_emergency_alert(seed_test_data, db_session: AsyncSession):
    """
    Test that an active flame detection reading triggers an immediate CRITICAL alert.
    """
    comp_a = seed_test_data["comp_a"]
    sec_a = seed_test_data["sec_a"]

    device = Device(
        company_id=comp_a.id,
        device_id="esp32-flame-test",
        name="Flame Sensor Test Unit",
        section_id=sec_a.id,
        is_enabled=True,
    )
    db_session.add(device)
    await db_session.commit()

    flame_payload = {
        "schema_version": 1,
        "device_id": "esp32-flame-test",
        "sequence": 1,
        "flame_detected": True,
        "temperature_c": 32.0,
        "humidity_pct": 50.0,
    }

    await process_telemetry_message(
        "poultrycare/v1/devices/esp32-flame-test/telemetry",
        json.dumps(flame_payload),
        db=db_session,
    )

    alert_stmt = select(Alert).where(
        Alert.metric == TelemetryMetric.FLAME,
        Alert.status == AlertStatus.OPEN,
    )
    alert = (await db_session.execute(alert_stmt)).scalar_one_or_none()
    assert alert is not None
    assert alert.severity == AlertSeverity.CRITICAL


@pytest.mark.asyncio
async def test_device_availability_lwt_logging(seed_test_data, db_session: AsyncSession):
    """
    Test that Last Will and Testament availability messages are logged in the database.
    """
    comp_a = seed_test_data["comp_a"]

    device = Device(
        company_id=comp_a.id,
        device_id="esp32-lwt-test",
        name="LWT Test Unit",
        is_enabled=True,
    )
    db_session.add(device)
    await db_session.commit()

    # Simulate LWT disconnect message
    lwt_msg = {
        "status": "OFFLINE",
        "device_id": "esp32-lwt-test",
        "reason": "LWT_DISCONNECT",
    }
    await process_availability_message(
        "poultrycare/v1/devices/esp32-lwt-test/availability",
        json.dumps(lwt_msg),
        db=db_session,
    )

    log_stmt = select(DeviceAvailabilityLog).where(
        DeviceAvailabilityLog.status == "OFFLINE"
    )
    logs = (await db_session.execute(log_stmt)).scalars().all()
    assert any(l.reason == "LWT_DISCONNECT" for l in logs)


@pytest.mark.asyncio
async def test_two_way_device_command_dispatch_and_ack(
    client: AsyncClient,
    seed_test_data,
    db_session: AsyncSession,
):
    """
    Test two-way hardware commands:
    1. Dispatch command via REST API POST /devices/{device_id}/commands
    2. Confirm command recorded in database
    3. Process hardware acknowledgement via MQTT command-ack
    4. Confirm status transition to EXECUTED
    """
    login_admin = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin_a@test.local", "password": "TestPass123!"},
    )
    admin_headers = {"Authorization": f"Bearer {login_admin.json()['access_token']}"}

    # Register device
    dev_res = await client.post(
        "/api/v1/devices/",
        json={
            "device_id": "esp32-cmd-test",
            "name": "Command Test Device",
            "device_type": "ESP32_DEVKIT_V1_DHT22",
        },
        headers=admin_headers,
    )
    assert dev_res.status_code == 201

    # 1. Dispatch BUZZER_BEEP command
    cmd_res = await client.post(
        "/api/v1/devices/esp32-cmd-test/commands",
        json={"command_type": "BUZZER_BEEP", "payload": {}},
        headers=admin_headers,
    )
    assert cmd_res.status_code == 201
    cmd_data = cmd_res.json()
    command_id = cmd_data["command_id"]
    assert command_id.startswith("cmd-")

    # 2. Query command history
    hist_res = await client.get(
        "/api/v1/devices/esp32-cmd-test/commands",
        headers=admin_headers,
    )
    assert hist_res.status_code == 200
    history = hist_res.json()
    assert len(history) >= 1
    assert history[0]["command_id"] == command_id

    # 3. Process ESP32 hardware acknowledgement
    ack_payload = {
        "command_id": command_id,
        "device_id": "esp32-cmd-test",
        "status": "EXECUTED",
        "message": "Beep pattern successfully executed",
    }
    await process_command_ack_message(
        "poultrycare/v1/devices/esp32-cmd-test/command-ack",
        json.dumps(ack_payload),
        db=db_session,
    )

    # 4. Verify command status updated to EXECUTED
    hist_after = (await client.get(
        "/api/v1/devices/esp32-cmd-test/commands",
        headers=admin_headers,
    )).json()
    assert hist_after[0]["execution_status"] == "EXECUTED"
    assert "successfully executed" in hist_after[0]["response_message"]
