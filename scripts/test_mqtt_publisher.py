#!/usr/bin/env python3
"""
PoultryCare — Local MQTT Test Telemetry Publisher
Simulates genuine device publishing over MQTT to verify the worker,
database persistence, and live WebSocket telemetry fan-out.
"""

import json
import time
import argparse
import paho.mqtt.client as mqtt

DEFAULT_BROKER = "localhost"
DEFAULT_PORT = 1883
DEFAULT_DEVICE_ID = "esp32-devkit-001"


def publish_test_reading(
    broker: str,
    port: int,
    device_id: str,
    temperature: float,
    humidity: float,
    sequence: int = 1,
):
    topic = f"poultrycare/v1/devices/{device_id}/telemetry"
    payload = {
        "schema_version": 1,
        "device_id": device_id,
        "sequence": sequence,
        "temperature_c": temperature,
        "humidity_pct": humidity,
    }

    client = mqtt.Client(
        client_id=f"test-pub-{device_id}",
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
    )

    print(f"Connecting to MQTT broker at {broker}:{port}...")
    client.connect(broker, port, 60)

    payload_json = json.dumps(payload)
    print(f"Publishing to topic: {topic}")
    print(f"Payload: {payload_json}")

    client.publish(topic, payload_json, qos=1)
    time.sleep(0.5)
    client.disconnect()
    print("Done. Check API /telemetry/latest and worker logs to verify ingestion!")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Publish test telemetry to PoultryCare MQTT broker")
    parser.add_argument("--broker", default=DEFAULT_BROKER, help="MQTT broker host")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="MQTT broker port")
    parser.add_argument("--device-id", default=DEFAULT_DEVICE_ID, help="Registered device ID")
    parser.add_argument("--temp", type=float, default=28.5, help="Temperature in Celsius")
    parser.add_argument("--humidity", type=float, default=62.0, help="Relative humidity in percent")
    parser.add_argument("--seq", type=int, default=1, help="Sequence number")

    args = parser.parse_args()
    publish_test_reading(args.broker, args.port, args.device_id, args.temp, args.humidity, args.seq)
