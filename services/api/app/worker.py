import asyncio
import json
import logging
import re
import sys
from contextlib import asynccontextmanager
from datetime import datetime
from typing import AsyncGenerator, Optional
import paho.mqtt.client as mqtt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import settings
from app.database import AsyncSessionLocal
from app.models.device import Device, DeviceAvailabilityLog, DeviceCommand
from app.models.hierarchy import Section, Shed
from app.models.telemetry import TelemetryMetric, TelemetryReading, TelemetrySource
from app.schemas.telemetry import TelemetryMQTTIn
from app.services.threshold_evaluator import evaluate_reading_thresholds
from app.services.websocket_manager import ws_manager

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] [MQTT-WORKER] %(message)s")
logger = logging.getLogger("MQTTWorker")

TELEMETRY_REGEX = re.compile(r"^poultrycare/v1/devices/([^/]+)/telemetry$")
AVAILABILITY_REGEX = re.compile(r"^poultrycare/v1/devices/([^/]+)/(?:availability|status)$")
COMMAND_ACK_REGEX = re.compile(r"^poultrycare/v1/devices/([^/]+)/(?:command-ack|ack)$")


@asynccontextmanager
async def get_worker_db(db: Optional[AsyncSession] = None) -> AsyncGenerator[AsyncSession, None]:
    if db is not None:
        yield db
    else:
        async with AsyncSessionLocal() as session:
            yield session


async def process_telemetry_message(topic: str, payload_str: str, db: Optional[AsyncSession] = None):
    match = TELEMETRY_REGEX.match(topic)
    if not match:
        return

    topic_device_id = match.group(1)

    try:
        raw_json = json.loads(payload_str)
        payload = TelemetryMQTTIn(**raw_json)
    except Exception as e:
        logger.error(f"Malformed MQTT JSON payload on {topic}: {e}")
        return

    if payload.device_id != topic_device_id:
        logger.warning(f"Device ID mismatch between topic ({topic_device_id}) and payload ({payload.device_id}). Rejected.")
        return

    now = datetime.utcnow()

    async with get_worker_db(db) as session:
        # 1. Lookup registered device in database
        stmt = (
            select(Device)
            .where(Device.device_id == payload.device_id, Device.is_enabled == True)
            .options(
                selectinload(Device.section)
                .selectinload(Section.shed)
            )
        )
        res = await session.execute(stmt)
        device = res.scalar_one_or_none()

        if not device:
            logger.warning(f"Rejected telemetry: Device '{payload.device_id}' is not registered or disabled.")
            return

        if not device.section_id or not device.section:
            logger.warning(f"Device '{payload.device_id}' is not mapped to an active Section. Ingestion skipped.")
            return

        section = device.section
        shed = section.shed
        farm_id = shed.farm_id
        company_id = device.company_id

        # 2. Check duplicate / sequence idempotency
        if device.last_sequence == payload.sequence and payload.sequence > 0:
            logger.info(f"Duplicate packet detected for device '{payload.device_id}' (seq: {payload.sequence}). Skipped.")
            return

        readings_to_add = []
        threshold_evals = []

        # 3. Process all physical metrics from ESP32
        # Temperature
        if payload.temperature_c is not None:
            r = TelemetryReading(
                company_id=company_id, farm_id=farm_id, shed_id=shed.id, section_id=section.id,
                device_id=device.id, metric=TelemetryMetric.TEMPERATURE, value=payload.temperature_c,
                unit="°C", source=TelemetrySource.PHYSICAL, sequence=payload.sequence,
                captured_at=payload.captured_at, received_at=now,
            )
            readings_to_add.append(r)
            threshold_evals.append((TelemetryMetric.TEMPERATURE, payload.temperature_c, "°C"))

        # Humidity
        if payload.humidity_pct is not None:
            r = TelemetryReading(
                company_id=company_id, farm_id=farm_id, shed_id=shed.id, section_id=section.id,
                device_id=device.id, metric=TelemetryMetric.HUMIDITY, value=payload.humidity_pct,
                unit="% RH", source=TelemetrySource.PHYSICAL, sequence=payload.sequence,
                captured_at=payload.captured_at, received_at=now,
            )
            readings_to_add.append(r)
            threshold_evals.append((TelemetryMetric.HUMIDITY, payload.humidity_pct, "% RH"))

        # Light intensity (BH1750 in lux)
        if payload.light_lux is not None:
            r = TelemetryReading(
                company_id=company_id, farm_id=farm_id, shed_id=shed.id, section_id=section.id,
                device_id=device.id, metric=TelemetryMetric.LIGHT, value=payload.light_lux,
                unit="lux", source=TelemetrySource.PHYSICAL, sequence=payload.sequence,
                captured_at=payload.captured_at, received_at=now,
            )
            readings_to_add.append(r)
            threshold_evals.append((TelemetryMetric.LIGHT, payload.light_lux, "lux"))

        # Soil moisture (Capacitive sensor: calibrated % or raw ADC)
        if payload.soil_moisture_pct is not None:
            r = TelemetryReading(
                company_id=company_id, farm_id=farm_id, shed_id=shed.id, section_id=section.id,
                device_id=device.id, metric=TelemetryMetric.SOIL_MOISTURE, value=payload.soil_moisture_pct,
                unit="%", source=TelemetrySource.PHYSICAL, sequence=payload.sequence,
                captured_at=payload.captured_at, received_at=now,
            )
            readings_to_add.append(r)
            threshold_evals.append((TelemetryMetric.SOIL_MOISTURE, payload.soil_moisture_pct, "%"))
        elif payload.soil_moisture_raw is not None:
            r = TelemetryReading(
                company_id=company_id, farm_id=farm_id, shed_id=shed.id, section_id=section.id,
                device_id=device.id, metric=TelemetryMetric.SOIL_MOISTURE, value=float(payload.soil_moisture_raw),
                unit="raw ADC", source=TelemetrySource.PHYSICAL, sequence=payload.sequence,
                captured_at=payload.captured_at, received_at=now,
            )
            readings_to_add.append(r)

        # Smoke and Gas (MQ-2 raw ADC)
        if payload.smoke_raw is not None:
            r = TelemetryReading(
                company_id=company_id, farm_id=farm_id, shed_id=shed.id, section_id=section.id,
                device_id=device.id, metric=TelemetryMetric.SMOKE_GAS, value=float(payload.smoke_raw),
                unit="raw ADC", source=TelemetrySource.PHYSICAL, sequence=payload.sequence,
                captured_at=payload.captured_at, received_at=now,
            )
            readings_to_add.append(r)
            threshold_evals.append((TelemetryMetric.SMOKE_GAS, float(payload.smoke_raw), "raw ADC"))

        # Flame Detection (LM393 digital sensor)
        if payload.flame_detected is not None:
            flame_val = 1.0 if payload.flame_detected else 0.0
            r = TelemetryReading(
                company_id=company_id, farm_id=farm_id, shed_id=shed.id, section_id=section.id,
                device_id=device.id, metric=TelemetryMetric.FLAME, value=flame_val,
                unit="status", source=TelemetrySource.PHYSICAL, sequence=payload.sequence,
                captured_at=payload.captured_at, received_at=now,
            )
            readings_to_add.append(r)
            threshold_evals.append((TelemetryMetric.FLAME, flame_val, "status"))

        if readings_to_add:
            session.add_all(readings_to_add)

        # 4. Update Device state & heartbeat freshness
        device.last_seen_at = now
        device.last_sequence = payload.sequence
        device.total_readings_count += len(readings_to_add)
        if payload.firmware_version:
            device.firmware_version = payload.firmware_version
        await session.flush()

        # 5. Evaluate thresholds for all metrics
        for metric, val, unit in threshold_evals:
            await evaluate_reading_thresholds(
                db=session,
                company_id=company_id,
                farm_id=farm_id,
                shed_id=shed.id,
                section_id=section.id,
                metric=metric,
                value=val,
                unit=unit,
                source=TelemetrySource.PHYSICAL,
                timestamp=now,
            )

        await session.commit()

        logger.info(
            f"Accepted PHYSICAL telemetry: Device={payload.device_id}, Seq={payload.sequence}, "
            f"Temp={payload.temperature_c}°C, Hum={payload.humidity_pct}%, Light={payload.light_lux} lux, "
            f"Soil={payload.soil_moisture_pct}%, Smoke={payload.smoke_raw}, Flame={payload.flame_detected}"
        )

        # 6. Broadcast live event to tenant WebSockets
        ws_payload = {
            "type": "PHYSICAL_TELEMETRY_RECEIVED",
            "device_id": payload.device_id,
            "section_id": section.id,
            "temperature_c": payload.temperature_c,
            "humidity_pct": payload.humidity_pct,
            "light_lux": payload.light_lux,
            "soil_moisture_pct": payload.soil_moisture_pct,
            "soil_moisture_raw": payload.soil_moisture_raw,
            "smoke_raw": payload.smoke_raw,
            "flame_detected": payload.flame_detected,
            "buzzer_state": payload.buzzer_state,
            "sensor_status": payload.sensor_status,
            "sequence": payload.sequence,
            "received_at": now.isoformat(),
        }
        await ws_manager.broadcast_to_tenant(company_id=company_id, message=ws_payload)


async def process_availability_message(topic: str, payload_str: str, db: Optional[AsyncSession] = None):
    match = AVAILABILITY_REGEX.match(topic)
    if not match:
        return

    topic_device_id = match.group(1)

    try:
        raw_json = json.loads(payload_str)
        status_val = raw_json.get("status", "UNKNOWN").upper()
        reason = raw_json.get("reason", "HEARTBEAT")
    except Exception as e:
        logger.error(f"Malformed availability JSON on {topic}: {e}")
        return

    now = datetime.utcnow()

    async with get_worker_db(db) as session:
        stmt = select(Device).where(Device.device_id == topic_device_id)
        device = (await session.execute(stmt)).scalar_one_or_none()
        if not device:
            logger.warning(f"Availability message for unknown device '{topic_device_id}' ignored.")
            return

        if status_val == "ONLINE":
            device.last_seen_at = now

        # Add availability log
        avail_log = DeviceAvailabilityLog(
            device_id=device.id,
            status=status_val,
            reason=reason,
            timestamp=now,
        )
        session.add(avail_log)
        await session.commit()

        logger.info(f"Device '{topic_device_id}' availability status: {status_val} (Reason: {reason})")

        # Broadcast status update
        await ws_manager.broadcast_to_tenant(
            company_id=device.company_id,
            message={
                "type": "DEVICE_AVAILABILITY_CHANGED",
                "device_id": device.device_id,
                "status": status_val,
                "reason": reason,
                "timestamp": now.isoformat(),
            },
        )


async def process_command_ack_message(topic: str, payload_str: str, db: Optional[AsyncSession] = None):
    match = COMMAND_ACK_REGEX.match(topic)
    if not match:
        return

    topic_device_id = match.group(1)

    try:
        raw_json = json.loads(payload_str)
        command_id = raw_json.get("command_id")
        ack_status = raw_json.get("status", "EXECUTED").upper()
        msg = raw_json.get("message", "")
    except Exception as e:
        logger.error(f"Malformed command-ack JSON on {topic}: {e}")
        return

    if not command_id:
        return

    now = datetime.utcnow()

    async with get_worker_db(db) as session:
        stmt = select(DeviceCommand).where(DeviceCommand.command_id == command_id)
        cmd = (await session.execute(stmt)).scalar_one_or_none()

        if cmd:
            cmd.execution_status = ack_status
            cmd.acknowledged_at = now
            cmd.response_message = msg
            await session.commit()
            logger.info(f"Command '{command_id}' acknowledged by '{topic_device_id}': {ack_status}")

            # Lookup device for tenant broadcast
            dev_stmt = select(Device).where(Device.id == cmd.device_id)
            device = (await session.execute(dev_stmt)).scalar_one_or_none()
            if device:
                await ws_manager.broadcast_to_tenant(
                    company_id=device.company_id,
                    message={
                        "type": "DEVICE_COMMAND_ACKNOWLEDGED",
                        "device_id": device.device_id,
                        "command_id": command_id,
                        "status": ack_status,
                        "buzzer_state": raw_json.get("buzzer_state"),
                        "message": msg,
                        "timestamp": now.isoformat(),
                    },
                )


class MQTTWorkerService:
    def __init__(self):
        self.loop = None
        self.client = mqtt.Client(
            client_id=settings.MQTT_CLIENT_ID,
            callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
        )
        if settings.MQTT_USERNAME and settings.MQTT_PASSWORD:
            self.client.username_pw_set(settings.MQTT_USERNAME, settings.MQTT_PASSWORD)

        self.client.on_connect = self.on_connect
        self.client.on_message = self.on_message
        self.client.on_disconnect = self.on_disconnect

    def on_connect(self, client, userdata, flags, rc, properties=None):
        logger.info(f"Connected to MQTT Broker ({settings.MQTT_BROKER_HOST}:{settings.MQTT_BROKER_PORT})")
        # Subscribe to all telemetry, status/availability, and ack topic patterns
        client.subscribe("poultrycare/v1/devices/+/telemetry", qos=1)
        client.subscribe("poultrycare/v1/devices/+/availability", qos=1)
        client.subscribe("poultrycare/v1/devices/+/status", qos=1)
        client.subscribe("poultrycare/v1/devices/+/command-ack", qos=1)
        client.subscribe("poultrycare/v1/devices/+/ack", qos=1)
        logger.info("Subscribed to telemetry, availability, status, and ack topic patterns.")

    def on_disconnect(self, client, userdata, flags, rc, properties=None):
        logger.warning(f"Disconnected from MQTT Broker (rc={rc}). Reconnecting automatically...")

    def on_message(self, client, userdata, msg):
        try:
            payload_str = msg.payload.decode("utf-8")
            topic = msg.topic

            if not self.loop or not self.loop.is_running():
                return

            if TELEMETRY_REGEX.match(topic):
                asyncio.run_coroutine_threadsafe(process_telemetry_message(topic, payload_str), self.loop)
            elif AVAILABILITY_REGEX.match(topic):
                asyncio.run_coroutine_threadsafe(process_availability_message(topic, payload_str), self.loop)
            elif COMMAND_ACK_REGEX.match(topic):
                asyncio.run_coroutine_threadsafe(process_command_ack_message(topic, payload_str), self.loop)
            else:
                logger.debug(f"Unhandled topic: {topic}")
        except Exception as e:
            logger.error(f"Error handling MQTT message on {msg.topic}: {e}")

    def run(self):
        self.loop = asyncio.new_event_loop()
        asyncio.set_event_loop(self.loop)

        logger.info(f"Connecting to MQTT Broker at {settings.MQTT_BROKER_HOST}:{settings.MQTT_BROKER_PORT}...")
        try:
            self.client.connect(settings.MQTT_BROKER_HOST, settings.MQTT_BROKER_PORT, keepalive=60)
            self.client.loop_start()
            logger.info("MQTT Telemetry Worker is active and listening.")
            self.loop.run_forever()
        except KeyboardInterrupt:
            logger.info("MQTT Worker interrupted by user. Stopping...")
        except Exception as e:
            logger.error(f"MQTT connection failed: {e}")
        finally:
            self.client.loop_stop()
            self.client.disconnect()


if __name__ == "__main__":
    worker = MQTTWorkerService()
    worker.run()
