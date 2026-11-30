# PoultryCare IoT Hardware & Cloud Architecture

This document specifies the end-to-end system architecture connecting physical ESP32 edge microcontroller units to the PoultryCare cloud backend, database, and real-time farmer interface.

---

## 1. System Topology Overview

```mermaid
flowchart TD
    subgraph Edge ["Physical Poultry Shed (Edge)"]
        Sensors["Sensors Suite\n• DHT22 (Temp & Humidity)\n• Capacitive Soil Moisture (ADC1 CH6)\n• MQ-2 Smoke/Gas (ADC1 CH7)\n• BH1750 (I2C 0x23)\n• LM393 Flame (GPIO27)"]
        ESP32["ESP32 DevKit V1\n• FreeRTOS Dual-Core\n• Local 100ms Emergency Loop\n• 10s Telemetry Cycle\n• NTP Synchronized Clock"]
        Actuators["Local Output Devices\n• 16x2 LCD (PCF8574 I2C)\n• 5V Active Buzzer (PN2222A Low-Side)"]
        
        Sensors -->|Analog / Digital / I2C| ESP32
        ESP32 -->|Local Safety Override| Actuators
    end

    subgraph Broker ["Network Transport Layer"]
        Mosquitto["Eclipse Mosquitto MQTT Broker\n• Port 1883 (Plain/Internal)\n• Port 8883 (MQTTS/TLS)\n• Topic ACL & Per-Device Credentials\n• Retained LWT Presence"]
    end

    subgraph Backend ["PoultryCare Core Services"]
        Worker["FastAPI MQTT Ingestion Worker\n(services/api/app/worker.py)\n• QoS 1 Sequence Deduplication\n• Physical vs Simulated Tagging\n• Threshold & Emergency Alerting"]
        API["FastAPI REST & WebSocket Server\n(services/api/app/main.py)\n• Multi-Tenant RBAC\n• Two-Way Hardware Command Engine\n• Live WebSocket Broadcast Engine"]
        DB[(PostgreSQL 16\n• telemetry_readings\n• device_commands\n• device_availability_logs\n• alerts)]
    end

    subgraph Frontend ["User Presentation Layer"]
        PWA["Next.js 14 Responsive PWA\n• 8-Gauge Multi-Sensor Live Grid\n• Time-Series Interactive Charts\n• Remote Hardware Control Modal\n• In-Place Real-Time WS Updates"]
    end

    ESP32 <-->|Wi-Fi / MQTT QoS 1| Mosquitto
    Mosquitto <-->|Paho-MQTT| Worker
    Worker -->|Write Telemetry & Logs| DB
    Worker -->|Trigger Alerts| DB
    Worker -->|Notify Event| API
    API <-->|SQLAlchemy Async| DB
    API -->|WebSocket Live Stream| PWA
    PWA -->|REST Command POST| API
    API -->|MQTT Publish Command| Mosquitto
```

---

## 2. Real-Time Hardware Processing Model

The ESP32 firmware operates on a hybrid asynchronous model designed to maximize safety and battery/energy efficiency:

1. **Ultra-Fast Local Safety Interlock (100 ms period)**:
   - Evaluates the digital flame detector (`GPIO27`).
   - If flame is detected, the PN2222A low-side buzzer driver is **immediately strobed in a high-urgency multi-beep pattern directly in hardware**, bypassing all network, Wi-Fi, and broker dependencies.
   - The 16x2 LCD is instantly cleared and driven to display `** FIRE ALERT **` / `SHUTDOWN POWER`.

2. **Cyclic Telemetry Acquisition & Transmission (Default 10 s period, configurable 2s-60s)**:
   - **DHT22**: Read temperature and relative humidity.
   - **Capacitive Soil Sensor**: 16-sample ADC oversampling on ADC1 Channel 6 (`GPIO34`), calibrated to 0–100% volumetric moisture range.
   - **MQ-2**: Read gas concentration on ADC1 Channel 7 (`GPIO35`) protected by a 10kΩ/20kΩ precision voltage divider.
   - **BH1750**: High-resolution continuous ambient illumination in lux via I2C (`0x23`).
   - **Sequence ID Tracking**: Increments monotonic sequence counter (`uint32_t`) ensuring strict delivery idempotency across network jitter and reconnects.

3. **Local Screen Cycling (3 s interval)**:
   - Page 1: `T: 28.5C  H: 62.0%` / `Light: 340 Lux`
   - Page 2: `Soil: 45% (Dry)` / `Gas: 420 ADC (OK)`
   - Page 3: `Fire: CLEAR` / `Device: ONLINE`
   - Custom Override: If a remote operator sends a display message via the website, the display locks to that text for the requested duration before resuming cycle.

---

## 3. Communication Channels & Protocol Taxonomy

| Channel Type | Topic Pattern | QoS | Retain | Payload Direction | Content Summary |
|---|---|:---:|:---:|:---:|---|
| **Telemetry Ingestion** | `poultrycare/v1/devices/{id}/telemetry` | 1 | No | ESP32 &rarr; Cloud | All 5 sensors, sequence ID, timestamp, buzzer state, sensor status. |
| **LWT Presence** | `poultrycare/v1/devices/{id}/availability` | 1 | Yes | ESP32 &rarr; Cloud | `ONLINE` (connect) or `OFFLINE` (LWT ungraceful / shutdown). |
| **Command Dispatch** | `poultrycare/v1/devices/{id}/commands` | 1 | No | Cloud &rarr; ESP32 | Remote commands (`BUZZER_TEST`, `BUZZER_OFF`, `LCD_TEXT`, `REBOOT`, `SET_TELEMETRY_INTERVAL`). |
| **Command Acknowledgment** | `poultrycare/v1/devices/{id}/command-ack` | 1 | No | ESP32 &rarr; Cloud | Execution status (`EXECUTED`, `FAILED`, `REJECTED`) and human-readable feedback. |

---

## 4. Architectural Safeguards

### A. Wi-Fi & ADC2 Conflicts Avoided
The ESP32 silicon multiplexes ADC2 pins with the internal Wi-Fi MAC/baseband. If ADC2 channels are read while Wi-Fi is active, read operations will fail or return noise. PoultryCare strictly isolates all analog sensors to **ADC1**:
- Capacitive Soil Moisture &rarr; `GPIO34` (ADC1_CH6)
- MQ-2 Analog Output &rarr; `GPIO35` (ADC1_CH7)

### B. 5V to 3.3V Overvoltage Clamping
- **MQ-2 Smoke Sensor**: Operates on a 5V heater rail; output can reach 4.8V. A 1:2 voltage divider (10kΩ upper, 20kΩ lower) scales the 0–5V output to 0–3.3V, safeguarding the ESP32 input gate.
- **Flame Sensor**: Powered from 3.3V to produce native 3.3V logic levels on `GPIO27`.
- **Buzzer Driver**: Low-side NPN PN2222A transistor with 1kΩ base resistor and 1N4007 flyback suppression diode prevents inductive back-EMF spikes from entering the MCU.

### C. Strict Source Segregation
The database model and API enforce an enum discriminator on all telemetry:
- `PHYSICAL`: Sourced exclusively from registered physical microcontrollers communicating via the authenticated MQTT broker.
- `SIMULATED`: Generated by virtual farm synthetic data generators for demo and load testing.

The Next.js user interface renders distinct badge styling (`PHYSICAL HARDWARE` vs `SIMULATED`) and allows operators to filter or inspect hardware diagnostics directly.
