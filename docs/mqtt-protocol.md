# PoultryCare MQTT Protocol Specification

This document details the MQTT topic structures, Quality of Service (QoS), payload schemas, idempotency mechanisms, and security specifications for the **PoultryCare Agribusiness IoT Platform**.

---

## 1. Broker Network Architecture & Endpoints

| Environment | Host Address | Port | Transport | Authentication |
| :--- | :--- | :--- | :--- | :--- |
| **Local Bench Testing** | `<HOST_MACHINE_LAN_IP>` (e.g., `192.168.1.100`) | `1883` | TCP | Username / Password or Anonymous (Dev) |
| **Docker Internal** | `mqtt` (compose service name) | `1883` | TCP | Internal Service Account (`poultry_worker`) |
| **Production Cloud** | `mqtt.poultrycare.yourdomain.com` | `8883` | TLS / MQTTS | X.509 Device Certificates or TLS + Credentials |

> [!WARNING]
> **LAN IP Requirement for Physical Hardware**: The ESP32 runs outside the Docker container network. It **cannot** resolve `localhost`, `127.0.0.1`, or `mqtt`. You must configure the ESP32's `MQTT_SERVER` in `config.h` with your development computer's LAN IP address on your 2.4 GHz Wi-Fi router (e.g. `192.168.1.100`).

---

## 2. Topic Taxonomy

All topics follow the hierarchical tenant-isolated pattern:

```
poultrycare/v1/devices/{device_id}/{channel}
```

### 2.1 Channels

1. **Telemetry Ingress**: `poultrycare/v1/devices/{device_id}/telemetry`
   - **Direction**: ESP32 -> Mosquitto Broker -> FastAPI Worker
   - **QoS**: QoS 1 (At least once delivery)
   - **Retain**: `false`

2. **Device Availability & Heartbeat**: `poultrycare/v1/devices/{device_id}/availability`
   - **Direction**: ESP32 -> Mosquitto Broker -> FastAPI Worker
   - **QoS**: QoS 1
   - **Retain**: `true`
   - **Last Will & Testament (LWT)**: Configured by ESP32 during CONNECT packet.

3. **Remote Commands**: `poultrycare/v1/devices/{device_id}/commands`
   - **Direction**: FastAPI Backend -> Mosquitto Broker -> ESP32
   - **QoS**: QoS 1
   - **Retain**: `false`

4. **Command Acknowledgement**: `poultrycare/v1/devices/{device_id}/command-ack`
   - **Direction**: ESP32 -> Mosquitto Broker -> FastAPI Backend
   - **QoS**: QoS 1
   - **Retain**: `false`

---

## 3. Telemetry Payload Schema

### MQTT Topic
`poultrycare/v1/devices/{device_id}/telemetry`

### JSON Schema
```json
{
  "schema_version": 1,
  "device_id": "esp32-devkit-001",
  "sequence": 42,
  "captured_at": "2026-11-30T12:30:00Z",
  "firmware_version": "1.0.0",
  "temperature_c": 29.4,
  "humidity_pct": 64.2,
  "soil_moisture_raw": 1840,
  "soil_moisture_pct": 45.2,
  "light_lux": 320.0,
  "smoke_raw": 1250,
  "flame_detected": false,
  "buzzer_state": false,
  "sensor_status": {
    "dht22": "OK",
    "soil": "OK",
    "mq2": "OK",
    "bh1750": "OK",
    "flame": "OK"
  }
}
```

### Field Definitions & Validation Rules
* `schema_version` (*integer*, required): Must equal `1`.
* `device_id` (*string*, required): Unique hardware identifier matching the registration in PostgreSQL.
* `sequence` (*integer*, required): Monotonically increasing counter incremented with each packet. Used by the backend to detect duplicate retransmissions resulting from QoS 1.
* `captured_at` (*string*, optional): ISO-8601 UTC timestamp synchronized via NTP. Set to `null` if the device has not yet completed NTP sync.
* `temperature_c` (*float*, optional): Ambient temperature in degrees Celsius (valid range: -40.0 to 80.0 °C). Set to `null` if the DHT22 is disconnected or reports CRC error.
* `humidity_pct` (*float*, optional): Relative humidity in percent (valid range: 0.0 to 100.0 % RH). Set to `null` if disconnected.
* `soil_moisture_raw` (*integer*, optional): Raw 12-bit analog-to-digital converter reading (0 to 4095).
* `soil_moisture_pct` (*float*, optional): Calibrated moisture percentage (0.0 to 100.0 %). Set to `null` if uncalibrated or disconnected.
* `light_lux` (*float*, optional): Ambient light intensity in lux from BH1750 (0.0 to 65535.0 lux). Set to `null` if absent.
* `smoke_raw` (*integer*, optional): Raw 12-bit analog ADC reading from MQ-2 gas sensor (0 to 4095).
* `flame_detected` (*boolean*, required): `true` if flame infrared radiation is detected; `false` otherwise.
* `buzzer_state` (*boolean*, required): Current state of the local warning buzzer (`true` = active; `false` = silent).
* `sensor_status` (*object*, required): Map of sensor subsystem health strings (`"OK"`, `"ERROR"`, `"WARMING_UP"`, `"DISCONNECTED"`).

---

## 4. Availability & Last Will and Testament (LWT)

### LWT Configuration in CONNECT Packet
* **Topic**: `poultrycare/v1/devices/{device_id}/availability`
* **QoS**: `1`
* **Retain**: `true`
* **Payload**:
  ```json
  {
    "status": "OFFLINE",
    "device_id": "esp32-devkit-001",
    "reason": "LWT_DISCONNECT"
  }
  ```

### Normal Online Handshake
Immediately upon establishing connection, the ESP32 publishes a retained message:
```json
{
  "status": "ONLINE",
  "device_id": "esp32-devkit-001"
}
```

---

## 5. Two-Way Remote Command Protocol

### Command Topic
`poultrycare/v1/devices/{device_id}/commands`

### Command Payloads
```json
// Turn Buzzer ON
{
  "command_id": "cmd-8f3a1b",
  "command_type": "BUZZER_ON"
}

// Turn Buzzer OFF
{
  "command_id": "cmd-8f3a1c",
  "command_type": "BUZZER_OFF"
}

// Display Custom Text on 16x2 LCD
{
  "command_id": "cmd-8f3a1d",
  "command_type": "DISPLAY_TEXT",
  "payload": {
    "line1": "Feed Truck Arrived",
    "line2": "Check Silo B",
    "duration_ms": 10000
  }
}

// Change Telemetry Reporting Interval
{
  "command_id": "cmd-8f3a1e",
  "command_type": "SET_INTERVAL",
  "payload": {
    "interval_sec": 10
  }
}
```

### Command Acknowledgement Topic
`poultrycare/v1/devices/{device_id}/command-ack`

### Acknowledgement Payload
```json
{
  "command_id": "cmd-8f3a1d",
  "device_id": "esp32-devkit-001",
  "status": "EXECUTED",
  "message": "Custom text rendered on LCD"
}
```
