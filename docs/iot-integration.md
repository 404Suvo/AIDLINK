# PoultryCare IoT & Hardware Integration Guide

## 1. Physical Hardware Overview

The physical telemetry component connects an ESP32 microcontroller with a DHT22 environmental sensor to monitor temperature and relative humidity inside poultry sheds.

```
┌────────────────────────────────────────────────────────┐
│                   ESP32 DevKit V1                      │
│                                                        │
│   [ 3V3 ] ────────────────────> DHT22 VCC              │
│   [ GND ] ────────────────────> DHT22 GND              │
│   [ GPIO4 ] ──────────────────> DHT22 DATA (with 10kΩ  │
│                                  pull-up resistor)     │
└────────────────────────────────────────────────────────┘
```

> [!WARNING]
> **GPIO4 Wiring Verification Warning:**
> GPIO4 is the initial bench-test data pin. ESP32 board pinouts can vary across manufacturers (e.g., NodeMCU-32S, ESP-WROOM-32, DOIT ESP32 DevKit V1).
> Always verify physical pin labels on your exact board before powering on. The data pin is defined as `DHT_PIN` in `firmware/esp32_dht22/config.h` and can be adjusted without changing application code.

---

## 2. MQTT Topic & Message Contract

### 2.1 Topic Format
Telemetry data is published to a versioned, device-specific topic:
```
poultrycare/v1/devices/{device_id}/telemetry
```
Example:
`poultrycare/v1/devices/esp32-devkit-001/telemetry`

### 2.2 Payload Schema
```json
{
  "schema_version": 1,
  "device_id": "esp32-devkit-001",
  "sequence": 142,
  "captured_at": "2026-11-30T12:00:00Z",
  "temperature_c": 29.4,
  "humidity_pct": 64.2
}
```

### 2.3 Payload Fields
| Field | Type | Required | Description |
|---|---|:---:|---|
| `schema_version` | Integer | Yes | Version identifier (current: 1) |
| `device_id` | String | Yes | Unique registered hardware identifier |
| `sequence` | Integer | Yes | Monotonically increasing packet counter for duplicate detection |
| `captured_at` | String | No | ISO 8601 device timestamp (if NTP synchronized) |
| `temperature_c` | Float | Yes | Measured ambient temperature in Celsius (-40.0 to 80.0) |
| `humidity_pct` | Float | Yes | Measured relative humidity in percent (0.0 to 100.0) |

---

## 3. Ingestion & Security Rules

1. **Device Registration Requirement:**
   - Telemetry packets are accepted **only** if `device_id` matches an active registered device in PostgreSQL.
   - The tenant (`company_id`), farm, shed, and section are resolved strictly from the database mapping.
   - Any tenant ID provided in a device payload is ignored to prevent identity spoofing.

2. **Source Enforcement (`PHYSICAL`):**
   - Telemetry arriving via the authenticated MQTT broker worker is automatically labeled with `source = PHYSICAL`.
   - Web API endpoints cannot insert `PHYSICAL` telemetry; they are restricted to `source = SIMULATED`.

3. **Backend Authoritative Clock:**
   - Every reading is stored with `received_at = CURRENT_TIMESTAMP (UTC)`.
   - The device status is computed using `received_at` against the configurable `HEARTBEAT_TIMEOUT_SECONDS` (default: 180 seconds).

4. **Idempotency:**
   - If a message with the same `(device_id, sequence)` is received within a short sliding window, it is recognized as a duplicate and does not trigger duplicate alerts or ledger events.

---

## 4. Device Connection Lifecycle

A device can be in one of four states:
- `AWAITING_FIRST_READING`: The device has been registered in the database, but no verified MQTT telemetry packet has ever been received.
- `ONLINE`: Telemetry or heartbeat received within the last `HEARTBEAT_TIMEOUT_SECONDS`.
- `OFFLINE`: More than `HEARTBEAT_TIMEOUT_SECONDS` have elapsed since the last received reading.
- `DISABLED`: Manually deactivated by a Company Admin.

---

## 5. Step-by-Step Firmware Flashing

1. Open `firmware/esp32_dht22/` in Arduino IDE or VS Code with PlatformIO.
2. Install required libraries:
   - `PubSubClient` by Nick O'Leary
   - `DHT sensor library` by Adafruit
   - `Adafruit Unified Sensor`
   - `ArduinoJson` by Benoit Blanchon (v6 or v7)
3. Copy `config.h.example` to `config.h`:
   ```cpp
   #define WIFI_SSID "Your_WiFi_SSID"
   #define WIFI_PASSWORD "Your_WiFi_Password"
   #define MQTT_SERVER "192.168.1.100"  // Host IP running Mosquitto
   #define MQTT_PORT 1883
   #define DEVICE_ID "esp32-devkit-001"
   #define DHT_PIN 4
   #define PUBLISH_INTERVAL_MS 10000
   ```
4. Connect ESP32 DevKit V1 via micro-USB.
5. Select Board: `DOIT ESP32 DEVKIT V1` and appropriate COM port.
6. Upload firmware and open Serial Monitor at 115200 baud to monitor connection and telemetry publishing.
