#!/usr/bin/env python3
"""
PoultryCare — Local MQTT Hardware Simulation & Telemetry Publisher
Used for local end-to-end integration testing of the MQTT worker,
PostgreSQL persistence, threshold evaluation, and WebSocket broadcast.

NOTICE: This script performs LOCAL MQTT BENCH SIMULATION for automated verification.
It does NOT substitute for physical ESP32 hardware validation.
"""

import argparse
import json
import time
from datetime import datetime
import paho.mqtt.client as mqtt

DEFAULT_BROKER = "localhost"
DEFAULT_PORT = 1883
DEFAULT_DEVICE_ID = "esp32-devkit-001"


def publish_test_reading(
    broker: str,
    port: int,
    device_id: str,
    temp: float = 28.5,
    humidity: float = 62.0,
    light: float = 340.0,
    soil_pct: float = 45.0,
    soil_raw: int = 1850,
    smoke_raw: int = 420,
    flame: bool = False,
    buzzer: bool = False,
    sequence: int = 1,
    username: str = "",
    password: str = "",
):
    topic = f"poultrycare/v1/devices/{device_id}/telemetry"
    now_utc = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")

    payload = {
        "schema_version": 1,
        "device_id": device_id,
        "sequence": sequence,
        "captured_at": now_utc,
        "firmware_version": "1.0.0",
        "temperature_c": temp,
        "humidity_pct": humidity,
        "soil_moisture_raw": soil_raw,
        "soil_moisture_pct": soil_pct,
        "light_lux": light,
        "smoke_raw": smoke_raw,
        "flame_detected": flame,
        "buzzer_state": buzzer,
        "sensor_status": {
            "dht22": "OK",
            "soil": "OK",
            "mq2": "OK",
            "bh1750": "OK",
            "flame": "OK",
        },
    }

    client = mqtt.Client(
        client_id=f"test-pub-{device_id}",
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
    )

    if username and password:
        client.username_pw_set(username, password)

    print(f"[TEST-PUB] Connecting to MQTT broker at {broker}:{port}...")
    client.connect(broker, port, 60)

    payload_json = json.dumps(payload, indent=2)
    print(f"[TEST-PUB] Publishing to topic: {topic}")
    print(f"[TEST-PUB] Payload:\n{payload_json}")

    client.publish(topic, json.dumps(payload), qos=1)
    time.sleep(0.5)
    client.disconnect()
    print("[TEST-PUB] Telemetry published successfully via MQTT QoS 1.")


def publish_availability(broker: str, port: int, device_id: str, status: str):
    topic = f"poultrycare/v1/devices/{device_id}/availability"
    payload = {
        "status": status.upper(),
        "device_id": device_id,
        "reason": "LOCAL_BENCH_TEST",
    }

    client = mqtt.Client(
        client_id=f"test-avail-{device_id}",
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
    )
    client.connect(broker, port, 60)
    client.publish(topic, json.dumps(payload), qos=1, retain=True)
    time.sleep(0.5)
    client.disconnect()
    print(f"[TEST-PUB] Published availability '{status}' to {topic}")


def publish_command_ack(broker: str, port: int, device_id: str, command_id: str, status: str = "EXECUTED"):
    topic = f"poultrycare/v1/devices/{device_id}/command-ack"
    payload = {
        "command_id": command_id,
        "device_id": device_id,
        "status": status.upper(),
        "message": "Simulated hardware command acknowledgement",
    }

    client = mqtt.Client(
        client_id=f"test-ack-{device_id}",
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
    )
    client.connect(broker, port, 60)
    client.publish(topic, json.dumps(payload), qos=1)
    time.sleep(0.5)
    client.disconnect()
    print(f"[TEST-PUB] Published command-ack for {command_id} to {topic}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="PoultryCare Local MQTT Hardware Simulator")
    parser.add_argument("--broker", default=DEFAULT_BROKER, help="MQTT broker host")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="MQTT broker port")
    parser.add_argument("--device-id", default=DEFAULT_DEVICE_ID, help="Registered device ID")
    parser.add_argument("--temp", type=float, default=29.4, help="Temperature in Celsius")
    parser.add_argument("--humidity", type=float, default=64.2, help="Relative humidity in percent")
    parser.add_argument("--light", type=float, default=320.0, help="Light in lux (BH1750)")
    parser.add_argument("--soil-pct", type=float, default=45.2, help="Soil moisture in percent")
    parser.add_argument("--soil-raw", type=int, default=1840, help="Soil moisture raw ADC")
    parser.add_argument("--smoke-raw", type=int, default=410, help="Smoke / Gas raw ADC (MQ-2)")
    parser.add_argument("--flame", action="store_true", help="Simulate flame detection")
    parser.add_argument("--buzzer", action="store_true", help="Buzzer active state")
    parser.add_argument("--seq", type=int, default=1, help="Sequence number")
    parser.add_argument("--avail", choices=["ONLINE", "OFFLINE"], help="Publish availability state instead")
    parser.add_argument("--ack-cmd", help="Publish acknowledgement for a specific command ID")

    args = parser.parse_args()

    if args.avail:
        publish_availability(args.broker, args.port, args.device_id, args.avail)
    elif args.ack_cmd:
        publish_command_ack(args.broker, args.port, args.device_id, args.ack_cmd)
    else:
        publish_test_reading(
            broker=args.broker,
            port=args.port,
            device_id=args.device_id,
            temp=args.temp,
            humidity=args.humidity,
            light=args.light,
            soil_pct=args.soil_pct,
            soil_raw=args.soil_raw,
            smoke_raw=args.smoke_raw,
            flame=args.flame,
            buzzer=args.buzzer,
            sequence=args.seq,
        )
