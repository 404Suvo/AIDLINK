# PoultryCare — Smart Poultry Farm & Complete IoT Monitoring Platform

PoultryCare is an enterprise multi-tenant SaaS-style operations and environmental monitoring platform built for modern poultry agribusinesses. It connects physical **ESP32 DevKit V1** multi-sensor edge microcontrollers, an **Eclipse Mosquitto** MQTT telemetry pipeline, an asynchronous **FastAPI** backend with PostgreSQL and WebSocket broadcasting, and a responsive **Next.js** TypeScript PWA.

---

## 1. Complete Physical Hardware Inventory & Edge Architecture

PoultryCare integrates a comprehensive physical sensor suite into a unified ESP32 controller:

| Component | Part / Module | ESP32 Pinout | Function & Protection |
|---|---|---|---|
| **Microcontroller** | ESP32 DevKit V1 (30-pin) | USB / 5V VIN / GND | Dual-core 240MHz, FreeRTOS, Wi-Fi 802.11b/g/n, non-blocking loops. |
| **Temp & Humidity** | DHT22 / AM2302 | `GPIO4` | Precision ambient monitoring; 10kΩ pull-up to 3.3V. |
| **Litter Moisture** | Capacitive Soil v1.2 | `GPIO34` (ADC1_CH6) | Volumetric moisture (0–100%); 16-sample oversampled on ADC1 (Wi-Fi safe). |
| **Smoke & Gas** | MQ-2 Sensor | `GPIO35` (ADC1_CH7) | Air quality / combustible gas detection; 10kΩ/20kΩ divider scales 5V output to 3.3V. |
| **Ambient Light** | BH1750 / GY-302 | `GPIO21` (SDA) / `GPIO22` (SCL) | Ambient illuminance (0–65535 lux) via standard I2C bus (`0x23`). |
| **Flame Detection** | LM393 Optical Flame | `GPIO27` (Digital In) | Optical infrared flame sensor; triggers **instant local buzzer interlock**. |
| **Audible Alarm** | 5V Active Buzzer | `GPIO25` | Driven via PN2222A NPN low-side switch with 1kΩ base resistor & 1N4007 flyback diode. |
| **Local Display** | 16x2 Character LCD | `GPIO21` (SDA) / `GPIO22` (SCL) | PCF8574 I2C backpack; 3-page cyclical telemetry + remote custom operator text. |

> [!IMPORTANT]
> **Autonomous Local Safety**: When flame is detected by the LM393 sensor, the ESP32 activates the buzzer **locally within 100 milliseconds**. It does not wait for Wi-Fi, cloud connectivity, or remote confirmation before sounding the alarm.

---

## 2. Key Platform Capabilities

- **Strict Multi-Tenancy & RBAC:**
  - Organizational hierarchy: `Company (Tenant) → Farm → Shed → Section → Flock`.
  - Four distinct user roles: `SUPER_ADMIN`, `COMPANY_ADMIN`, `COMPANY_STAFF`, and `FARMER`.
  - Zero cross-tenant data leakage enforced at database repository and API dependency levels.
- **Segregated Multi-Sensor Telemetry:**
  - **Physical Hardware:** Real sensor data from ESP32 units published over MQTT with QoS 1, verified against registered device records, and stored with `source = PHYSICAL`.
  - **Simulated Demonstration:** Software simulation generator tagged with `source = SIMULATED`.
  - Clear visual badge distinction: `PHYSICAL HARDWARE` vs. `SIMULATED DEMO`.
- **Two-Way Hardware Command Engine:**
  - Dispatch remote commands from the website: Buzzer Diagnostic Beep, Turn Buzzer On/Off, Display Custom LCD Text, Set Telemetry Interval (2s–60s), and Remote ESP32 Reboot.
  - Closed-loop lifecycle: `PENDING` &rarr; `DISPATCHED` &rarr; `EXECUTED` (or `FAILED`) with ESP32 ACK packet.
- **Closed-Loop Threshold & Alert Engine:**
  - Configurable lower/upper warning and critical limits per metric.
  - Flame detection triggers an immediate `CRITICAL` alert broadcast across all tenant WebSocket sessions.
  - Alerts are **never auto-resolved** merely because readings return to normal; human operator verification is required.
- **Comprehensive Documentation Suite:**
  - [Complete Wiring & Safety Guide](docs/esp32-wiring-guide.md)
  - [MQTT Protocol Specification](docs/mqtt-protocol.md)
  - [End-to-End IoT Architecture](docs/iot-architecture.md)
  - [Device Onboarding & Registration](docs/device-registration.md)
  - [Hardware Testing & Bench Calibration](docs/hardware-testing.md)
  - [Hardware & Network Troubleshooting](docs/troubleshooting.md)

---

## 3. Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 14 (App Router), TypeScript, Tailwind CSS, Lucide Icons, Recharts, PWA support |
| **Backend** | Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2.0 (Async + Sync), Alembic |
| **Database** | PostgreSQL 16 (SQLite supported for rapid local testing) |
| **IoT Broker** | Eclipse Mosquitto 2.x (MQTT v3.1.1, QoS 1, Retained LWT) |
| **Firmware** | C++ for ESP32 DevKit V1 (PlatformIO & Arduino IDE compatible, modular managers) |
| **Deployment** | Docker Compose (`compose.yaml`) with persistent volumes and health checks |

---

## 4. Getting Started & Running Locally

### Option A: Running with Docker Compose (Recommended)

1. Clone or open the repository:
   ```bash
   cd "Poultry Monitering System"
   ```
2. Create your local environment file:
   ```bash
   cp .env.example .env
   ```
3. Start all services (`db`, `mqtt`, `api`, `worker`, `web`):
   ```bash
   docker compose up --build
   ```
4. Access the applications:
   - **Web Application:** [http://localhost:3000](http://localhost:3000)
   - **FastAPI OpenAPI Docs:** [http://localhost:8000/api/v1/docs](http://localhost:8000/api/v1/docs)
   - **Mosquitto Broker:** `localhost:1883`

---

### Option B: Bare-Metal / Local Development Setup

#### 1. Mosquitto Broker Setup
Start an Eclipse Mosquitto broker on port 1883:
```bash
docker run -d --name poultrycare-mqtt -p 1883:1883 -v "%cd%/infra/mosquitto/mosquitto.conf:/mosquitto/config/mosquitto.conf" eclipse-mosquitto:2
```

#### 2. Backend Setup & Database Migrations
```bash
cd services/api
python -m venv .venv

# On Windows:
.venv\Scripts\activate
# On Linux/macOS:
source .venv/bin/activate

pip install -r requirements.txt

# Run migrations (including device commands and availability logs):
alembic upgrade head

# Seed initial agribusiness demo data:
python -m app.seed

# Start FastAPI API server:
uvicorn app.main:app --reload --port 8000
```

#### 3. Start Dedicated MQTT Telemetry Worker (in a separate terminal)
```bash
cd services/api
.venv\Scripts\activate
python -m app.worker
```

#### 4. Frontend Setup
```bash
cd apps/web
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

---

## 5. Physical ESP32 Firmware Flashing

### Using PlatformIO (Recommended)
1. Install [PlatformIO Core](https://platformio.org/) or the PlatformIO extension in VS Code.
2. Navigate to `firmware/PoultryCareESP32/`.
3. Copy `config.h.example` to `config.h` and update your Wi-Fi credentials and local PC IP address:
   ```cpp
   #define WIFI_SSID           "YourFarmWiFi"
   #define WIFI_PASSWORD       "YourPassword"
   #define MQTT_BROKER_HOST    "192.168.1.100"   // Local IP of your PC / broker
   #define DEVICE_ID           "esp32-devkit-001"
   ```
4. Build and flash the firmware:
   ```bash
   pio run --target upload
   ```

### Using Arduino IDE
1. Install the **ESP32 by Espressif Systems** board package in Board Manager.
2. Install required libraries from Library Manager:
   - `PubSubClient` by Nick O'Leary
   - `ArduinoJson` by Benoit Blanchon (v6 or v7)
   - `DHT sensor library` by Adafruit
   - `LiquidCrystal_I2C` by Frank de Brabander
   - `BH1750` by Christopher Laws
3. Open `firmware/PoultryCareESP32/PoultryCareESP32.ino`.
4. Copy `config.h.example` to `config.h` and configure credentials.
5. Select Board: **ESP32 Dev Module**, choose your COM port, and click **Upload**.

---

## 6. Remote Hardware Control & Live Monitoring

Navigate to **Devices** (`/devices`) in the web interface:
1. Locate your registered physical device.
2. Click **Control Device** to open the interactive hardware modal.
3. Test buzzer patterns, send custom display messages to the shed LCD, or change telemetry sampling frequency.
4. View the real-time command audit log table displaying command status (`PENDING` &rarr; `EXECUTED`).

Navigate to **Live Monitoring** (`/monitoring`):
1. View the **8-gauge physical sensor grid**:
   - Temperature (°C)
   - Humidity (% RH)
   - Ambient Light (lux)
   - Soil / Litter Moisture (%)
   - Air Quality / Smoke (raw ADC)
   - Flame Safety Sensor (CLEARED / FIRE DETECTED)
   - Audible Alarm Status (SILENT / ACTIVE)
   - Device Network Status (ONLINE / OFFLINE)
2. Interactive time-series charts displaying 1h, 6h, 24h, and 7d historical trends.
3. Live WebSocket listener updates readings in-place without page reload.

---

## 7. Automated Test Suite

Run the full automated test suite covering authentication, multi-tenancy, AI health assistant, inventory ledger, and IoT hardware integration:

```bash
cd services/api
.venv\Scripts\pytest -v
```

All 15 automated test cases validate:
- Multi-sensor physical telemetry ingestion & PostgreSQL persistence (`test_full_hardware_telemetry_pipeline`)
- Flame detection immediate critical alert trigger (`test_flame_detection_emergency_alert`)
- LWT availability logging on ungraceful disconnect (`test_device_availability_lwt_logging`)
- Remote command dispatch and hardware acknowledgment (`test_two_way_device_command_dispatch_and_ack`)
- Multi-tenancy isolation and Super Admin authorization
- Inventory dispatch, farmer receipt, and discrepancy handling
