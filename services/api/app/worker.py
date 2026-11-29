import asyncio
import json
import logging
import re
import sys
from datetime import datetime
from typing import Optional
import paho.mqtt.client as mqtt
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.config import settings
from app.database import AsyncSessionLocal
from app.models.device import Device
from app.models.hierarchy import Section, Shed
from app.models.telemetry import TelemetryMetric, TelemetryReading, TelemetrySource
from app.schemas.telemetry import TelemetryMQTTIn
from app.services.threshold_evaluator import evaluate_reading_thresholds
from app.services.websocket_manager import ws_manager

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] [MQTT-WORKER] %(message)s")
logger = logging.getLogger("MQTTWorker")

TOPIC_REGEX = re.compile(r"^poultrycare/v1/devices/([^/]+)/telemetry$")


async def process_telemetry_message(topic: str, payload_str: str):
    match = TOPIC_REGEX.match(topic)
    if not match:
        logger.warning(f"Ignored message on non-telemetry topic: {topic}")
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

    async with AsyncSessionLocal() as db:
        # 1. Lookup registered device in database
        stmt = (
            select(Device)
            .where(Device.device_id == payload.device_id, Device.is_enabled == True)
            .options(
                selectinload(Device.section)
                .selectinload(Section.shed)
            )
        )
        res = await db.execute(stmt)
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

        # 3. Insert PHYSICAL readings for temperature and humidity
        # Mandatory: source is ALWAYS PHYSICAL
        temp_reading = TelemetryReading(
            company_id=company_id,
            farm_id=farm_id,
            shed_id=shed.id,
            section_id=section.id,
            device_id=device.id,
            metric=TelemetryMetric.TEMPERATURE,
            value=payload.temperature_c,
            unit="°C",
            source=TelemetrySource.PHYSICAL,
            sequence=payload.sequence,
            captured_at=payload.captured_at,
            received_at=now,
        )
        hum_reading = TelemetryReading(
            company_id=company_id,
            farm_id=farm_id,
            shed_id=shed.id,
            section_id=section.id,
            device_id=device.id,
            metric=TelemetryMetric.HUMIDITY,
            value=payload.humidity_pct,
            unit="% RH",
            source=TelemetrySource.PHYSICAL,
            sequence=payload.sequence,
            captured_at=payload.captured_at,
            received_at=now,
        )
        db.add_all([temp_reading, hum_reading])

        # 4. Update Device state & heartbeat freshness
        device.last_seen_at = now
        device.last_sequence = payload.sequence
        device.total_readings_count += 2
        await db.flush()

        # 5. Evaluate thresholds
        await evaluate_reading_thresholds(
            db=db,
            company_id=company_id,
            farm_id=farm_id,
            shed_id=shed.id,
            section_id=section.id,
            metric=TelemetryMetric.TEMPERATURE,
            value=payload.temperature_c,
            unit="°C",
            source=TelemetrySource.PHYSICAL,
            timestamp=now,
        )
        await evaluate_reading_thresholds(
            db=db,
            company_id=company_id,
            farm_id=farm_id,
            shed_id=shed.id,
            section_id=section.id,
            metric=TelemetryMetric.HUMIDITY,
            value=payload.humidity_pct,
            unit="% RH",
            source=TelemetrySource.PHYSICAL,
            timestamp=now,
        )

        await db.commit()
        logger.info(
            f"Accepted PHYSICAL telemetry: Device={payload.device_id}, "
            f"Temp={payload.temperature_c}°C, Humidity={payload.humidity_pct}% RH, Seq={payload.sequence}"
        )

        # 6. Broadcast live event to tenant WebSockets
        await ws_manager.broadcast_to_tenant(
            company_id=company_id,
            message={
                "type": "PHYSICAL_TELEMETRY_RECEIVED",
                "device_id": payload.device_id,
                "section_id": section.id,
                "temperature_c": payload.temperature_c,
                "humidity_pct": payload.humidity_pct,
                "sequence": payload.sequence,
                "received_at": now.isoformat(),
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
        logger.info(f"Connected to Mosquitto MQTT Broker ({settings.MQTT_BROKER_HOST}:{settings.MQTT_BROKER_PORT})")
        client.subscribe(settings.MQTT_TELEMETRY_TOPIC, qos=1)
        logger.info(f"Subscribed to topic pattern: {settings.MQTT_TELEMETRY_TOPIC}")

    def on_disconnect(self, client, userdata, flags, rc, properties=None):
        logger.warning(f"Disconnected from MQTT Broker (rc={rc}). Reconnecting automatically...")

    def on_message(self, client, userdata, msg):
        try:
            payload_str = msg.payload.decode("utf-8")
            if self.loop and self.loop.is_running():
                asyncio.run_coroutine_threadsafe(
                    process_telemetry_message(msg.topic, payload_str),
                    self.loop,
                )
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
