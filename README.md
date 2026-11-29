# PoultryCare — Smart Poultry Farm & IoT Monitoring Platform

PoultryCare is a multi-tenant SaaS-style operations and environmental monitoring platform built for modern poultry agribusinesses. It connects physical **ESP32 DevKit V1 + DHT22** IoT hardware sensors, an **Eclipse Mosquitto** MQTT telemetry pipeline, an asynchronous **FastAPI** backend with PostgreSQL and WebSocket broadcasting, and a responsive **Next.js** TypeScript frontend.

---

## 1. Key Platform Capabilities

- **Strict Multi-Tenancy & RBAC:**
  - Organizational hierarchy: `Company (Tenant) → Farm → Shed → Section → Flock`.
  - Four distinct user roles: `SUPER_ADMIN`, `COMPANY_ADMIN`, `COMPANY_STAFF`, and `FARMER`.
  - Zero cross-tenant data leakage enforced at database repository and API dependency levels.
- **Segregated Telemetry Pipelines:**
  - **Live Hardware:** Physical ESP32 DevKit V1 + DHT22 temperature and humidity telemetry published over MQTT, validated against registered device records, and tagged with `source = PHYSICAL`.
  - **Simulated Demonstration:** Software demonstration modules for light intensity (lux), soil moisture (%), and smoke/gas (ppm) tagged with `source = SIMULATED`.
  - Clear visual badge distinction: `LIVE HARDWARE` vs. `SIMULATED DEMO`.
  - Devices await verified physical telemetry before displaying live readings; no fake data is fabricated in the live hardware panel.
- **Closed-Loop Threshold & Alert Engine:**
  - Configurable lower/upper warning and critical limits per metric.
  - Lifecycle: `OPEN` → `ACKNOWLEDGED` → `RESOLVED` with an append-only `alert_events` audit trail.
  - Alerts are **never auto-resolved** merely because readings return to normal; human operator verification is required.
  - Demo threshold values are visibly marked: `DEMO VALUES — NOT VETERINARY OR FARMING RECOMMENDATIONS`.
- **End-to-End Supply Traceability & Append-Only Ledger:**
  - Full inventory cycle: `Company Stock → In-Transit Dispatch → Farm Receipt (Discrepancy Logging) → Daily Flock Consumption → Verification`.
  - Append-only `inventory_ledger` prevents negative inventory and preserves an immutable audit history of all supply movements.
- **Real-Time Live Updates:**
  - Authenticated WebSockets deliver instant telemetry, device status, and threshold alerts to active dashboard clients.

---

## 2. Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 14+ (App Router), TypeScript, Tailwind CSS, Lucide Icons, Recharts |
| **Backend** | Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2.0 (Async + Sync), Alembic |
| **Database** | PostgreSQL 16 (SQLite supported for rapid local testing) |
| **IoT Broker** | Eclipse Mosquitto 2.x (MQTT v3.1.1) |
| **Firmware** | Arduino C++ for ESP32 DevKit V1 + DHT22 Sensor (GPIO4) |
| **Deployment** | Docker Compose (`compose.yaml`) with persistent volumes and health checks |

---

## 3. Project Directory Structure

```text
poultrycare/
├── apps/
│   └── web/                     # Next.js App Router TypeScript frontend
│       ├── src/
│       │   ├── app/             # 8 primary screens + supporting routes
│       │   ├── components/      # UI components, layout, badges, modals
│       │   ├── lib/             # API client, AuthProvider, context
│       │   └── types/           # Shared TypeScript interfaces
│       ├── Dockerfile
│       └── package.json
├── services/
│   └── api/                     # FastAPI backend application
│       ├── alembic/             # Database migration scripts
│       ├── app/
│       │   ├── api/             # API v1 routes and dependency guards
│       │   ├── models/          # SQLAlchemy 2.0 ORM models
│       │   ├── schemas/         # Pydantic v2 schemas
│       │   ├── services/        # Evaluator, inventory, and WebSocket services
│       │   ├── main.py          # FastAPI application entrypoint
│       │   ├── worker.py        # Dedicated MQTT telemetry subscriber worker
│       │   └── seed.py          # Development database seed script
│       ├── tests/               # Pytest automated test suite
│       ├── Dockerfile
│       └── requirements.txt
├── firmware/
│   └── esp32_dht22/              # ESP32 Arduino firmware & safe config template
│       ├── esp32_dht22.ino
│       ├── config.h.example
│       └── README.md
├── infra/
│   └── mosquitto/                # Mosquitto broker configuration & ACL examples
│       ├── mosquitto.conf
│       └── acl.example
├── docs/                        # Architecture & engineering documentation
│   ├── IMPLEMENTATION_PLAN.md
│   ├── architecture.md
│   ├── role-permissions.md
│   ├── iot-integration.md
│   ├── alerts-and-thresholds.md
│   └── inventory-workflow.md
├── scripts/
│   └── test_mqtt_publisher.py  # Local MQTT test telemetry publisher
├── compose.yaml                 # Docker Compose multi-service definition
├── .env.example                 # Safe environment variables template
└── README.md
```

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

### Option B: Running Bare-Metal / Local Development

#### 1. Backend Setup & Migrations
```bash
cd services/api
python -m venv .venv

# On Windows:
.venv\Scripts\activate
# On Linux/macOS:
source .venv/bin/activate

pip install -r requirements.txt

# Run migrations:
alembic upgrade head

# Seed initial agribusiness demo data:
python -m app.seed

# Start FastAPI API server:
uvicorn app.main:app --reload --port 8000
```

#### 2. Start Dedicated MQTT Telemetry Worker (in a separate terminal)
```bash
cd services/api
.venv\Scripts\activate
python -m app.worker
```

#### 3. Frontend Setup
```bash
cd apps/web
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

---

## 5. Development Seed & Demo Accounts

The database seed (`python -m app.seed`) configures the following fictional demo accounts (password: `DemoPass123!` or `AdminPass123!`):

| Role | Email | Password | Access Scope |
|---|---|---|---|
| **Super Admin** | `superadmin@poultrycare.local` | `AdminPass123!` | Global platform admin, company approvals, audit logs |
| **Company Admin** | `admin@poultrycare.local` | `DemoPass123!` | Company-wide control: farms, users, thresholds, items |
| **Operations Staff** | `staff@poultrycare.local` | `DemoPass123!` | Assigned farms, dispatches, alert acknowledgement |
| **Farmer User** | `farmer@poultrycare.local` | `DemoPass123!` | Assigned flocks, receipts, daily consumption logging |

> [!TIP]
> The top navigation bar in the web app includes a **Quick Demo Switcher** to test different user roles with a single click.

---

## 6. Testing the Telemetry Pipeline

### Test with Local MQTT Telemetry Publisher
When physical hardware is not plugged in, verify the end-to-end MQTT ingestion pipeline using the test publishing script:

```bash
# Publish a valid temperature and humidity reading for the registered ESP32:
python scripts/test_mqtt_publisher.py --device-id esp32-devkit-001 --temp 29.5 --humidity 64.0 --seq 101
```

1. The dedicated worker ingests the packet from Mosquitto.
2. Validates `device_id` against PostgreSQL.
3. Automatically assigns `source = PHYSICAL`.
4. Evaluates thresholds and updates `last_seen_at`.
5. Broadcasts live WebSocket event to connected frontend clients.
6. The device status updates from `AWAITING_FIRST_READING` to `ONLINE`, and `VERIFIED` status is granted.

---

## 7. Automated Test Suite

Run the automated test suite covering authentication, RBAC, multi-tenancy isolation, threshold evaluation, and inventory ledger integrity:

```bash
cd services/api
.venv\Scripts\pytest -v
```

**Test Coverage Highlights:**
- `test_auth_login_success`: Validates JWT token issuance and company scoping.
- `test_multi_tenant_isolation`: Confirms Company B admin is rejected with `403 Forbidden` when attempting to access Company A farms.
- `test_superadmin_cross_tenant_access`: Verifies Super Admin platform-wide company administration.
- `test_threshold_validation_order`: Validates boundary ordering constraints (`critical_min < warning_min < warning_max < critical_max`).
- `test_threshold_severity_evaluation_and_lifecycle`: Confirms alert stays open even after temperature returns to normal.
- `test_inventory_dispatch_and_receipt_lifecycle`: Verifies ledger debits, in-transit movements, farmer receipt confirmations, and discrepancy calculations.
- `test_prevent_negative_dispatch_stock`: Rejects overspending beyond warehouse balance.

---

## 8. Physical ESP32 + DHT22 Hardware Setup

1. **Wiring Guide:**
   - DHT22 `VCC` → ESP32 `3V3`
   - DHT22 `GND` → ESP32 `GND`
   - DHT22 `DATA` → ESP32 `GPIO4` (with 10kΩ pull-up resistor to 3.3V)
2. **Flash Firmware:**
   - Open `firmware/esp32_dht22/` in Arduino IDE.
   - Copy `config.h.example` to `config.h` and specify local Wi-Fi and Mosquitto broker IP.
   - Upload firmware to ESP32 DevKit V1 and monitor serial output at `115200` baud.
   - For detailed instructions, see [docs/iot-integration.md](docs/iot-integration.md).

---

## 9. Security & Compliance Notes

- **Password Storage:** Uses bcrypt hashing.
- **Session Tokens:** JWT access tokens and refresh tokens.
- **Tenant Scope:** Enforced in all backend database queries.
- **No Physical Actuators:** Virtual buzzer and smoke/gas modules are software simulation indicators and do NOT operate physical buzzers or certified life-safety equipment.
- **Immutable Financial & Stock Ledger:** Historical stock movements cannot be edited or deleted; adjustments require compensating transactions.
