# PoultryCare — Architecture Decisions & Phased Implementation Plan

## 1. Executive Summary & Architectural Decisions

PoultryCare is a multi-tenant Smart Poultry Farm & IoT Monitoring Platform connecting physical ESP32 DevKit V1 + DHT22 sensors, MQTT message broker, FastAPI backend with asynchronous database and WebSocket pub/sub, PostgreSQL persistence, and a modern Next.js 14+ (App Router) TypeScript frontend.

### 1.1 Architectural Decisions

1. **Multi-Tenant Boundary:**
   - The root tenant is `Company`.
   - Hierarchy: `Company (Tenant) → Farm → Shed → Section → Flock`.
   - Strict tenant isolation enforced at database repository and API dependency levels via `get_current_tenant_user`.
   - Cross-tenant access is prohibited and rejected with `HTTP 403 Forbidden` unless the authenticated user is `SUPER_ADMIN`.
   - Child entities (Farms, Sheds, Sections, Flocks, Devices, Telemetry, Alerts, Inventory) strictly validate parent-child company alignment before creation or modification.

2. **Roles & RBAC:**
   - Four distinct roles:
     - `SUPER_ADMIN`: Global platform administrator (onboard/approve/suspend companies, system-wide audits).
     - `COMPANY_ADMIN`: Complete company operations, farm hierarchy, user assignments, threshold configs, inventory management, device mappings.
     - `COMPANY_STAFF`: Assigned farm scopes, monitor readings/devices, create dispatches, verify receipts/consumption, acknowledge/resolve alerts.
     - `FARMER`: Assigned farm/shed/flock scopes, confirm dispatches (record receipts & discrepancies), submit daily feed/medicine consumption, view localized monitoring & alerts.

3. **Telemetry Pipeline & Physical vs. Simulated Separation:**
   - **Physical Pipeline:** ESP32 DevKit V1 publishes JSON packets to `poultrycare/v1/devices/{device_id}/telemetry` over MQTT. A dedicated Python MQTT consumer worker ingests messages, validates against registered device records in PostgreSQL, assigns `source = PHYSICAL`, tags with authoritative backend timestamp `received_at`, evaluates thresholds, creates/updates active alerts, and broadcasts via WebSockets.
   - **Simulated Pipeline:** Managed via dedicated `/api/v1/simulation` endpoints. Writes telemetry records strictly with `source = SIMULATED`. No client or simulation tool can ever write `source = PHYSICAL`.
   - UI visually differentiates `LIVE HARDWARE` (Emerald green badge, verified device status) and `SIMULATED DEMO` (Cyan badge with demonstration notices).
   - Virtual buzzer and demo smoke/gas/soil modules are clearly marked as software simulation, never claiming physical actuation or certified life-safety compliance.

4. **Closed-Loop Threshold & Alert Engine:**
   - Configurable per company: lower/upper warning and critical limits for metrics (temperature, humidity).
   - Alert lifecycle: `OPEN` → `ACKNOWLEDGED` → `RESOLVED`.
   - Transition events stored append-only in `alert_events` table with actor attribution and timestamps.
   - Returning to normal condition notes the metric status on the active alert but **does not auto-resolve** the alert without human operator review.
   - Demo thresholds are prominently marked `DEMO VALUES — NOT VETERINARY OR FARMING RECOMMENDATIONS`.

5. **Traceable Inventory Ledger:**
   - Full workflow: `Company Stock → Dispatch → Farm Receipt → Daily Consumption → Verification → Inventory Reconciliation`.
   - Append-only `inventory_ledger` table with signed quantity deltas (positive/negative). No historical ledger rows are ever updated or deleted.
   - Corrections require compensating adjustments with mandatory audit reason.
   - Row-level transactions prevent negative stock and race conditions.

6. **Tech Stack & Deployment:**
   - Backend: Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2.0 (Async + Sync support), Alembic migrations.
   - Frontend: Next.js 14+ (App Router), TypeScript, Tailwind CSS, Lucide Icons, Recharts for time-series telemetry.
   - Broker: Eclipse Mosquitto 2.x with authenticated worker user and topic isolation.
   - Containerization: `compose.yaml` linking `web`, `api`, `worker`, `db`, and `mqtt`.

---

## 2. Phased Build Checklist

### Phase 0: Project Foundation
- [x] Workspace verification (blank directory confirmed).
- [x] Initialize Git repository.
- [x] Create root `.gitignore` and `.env.example`.
- [x] Create comprehensive `docs/IMPLEMENTATION_PLAN.md`.
- [x] Establish monorepo structure: `apps/web/`, `services/api/`, `firmware/esp32_dht22/`, `infra/mosquitto/`, `docs/`, `scripts/`, `tests/`.

### Phase 1: Infrastructure & Service Skeletons
- [x] Configure Eclipse Mosquitto broker configuration and access control (`infra/mosquitto/mosquitto.conf`, `infra/mosquitto/acl.example`).
- [x] Create `compose.yaml` with services: `web`, `api`, `worker`, `db` (Postgres), `mqtt` (Mosquitto), persistent volumes, and health checks.
- [x] Scaffold FastAPI backend directory structure, configuration settings, logging, and health endpoint.
- [x] Scaffold Next.js frontend project structure with Tailwind CSS, TypeScript, and core layouts.

### Phase 2: Database Schema & Authentication
- [x] Implement SQLAlchemy 2.0 models for:
  - Identity: `Company`, `User`, `UserAssignment`, `AuditLog`.
  - Hierarchy: `Farm`, `Shed`, `Section`, `Flock`.
  - Devices & Telemetry: `Device`, `SensorModule`, `TelemetryReading`.
  - Thresholds & Alerts: `ThresholdConfig`, `Alert`, `AlertEvent`.
  - Inventory: `InventoryItem`, `InventoryBatch`, `Dispatch`, `DispatchItem`, `FarmReceipt`, `ReceiptItem`, `ConsumptionRecord`, `VerificationRecord`, `InventoryLedger`.
- [x] Configure Alembic migrations and generate initial migration (`36a144d97b10_initial_schema.py`).
- [x] Implement password hashing (bcrypt), JWT token issuance (access + refresh), and RBAC dependency guards.
- [x] Build Auth API routes: `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me`.
- [x] Create database seed script with demo company, multi-role users, farms, flocks, items, and registered ESP32 device.

### Phase 3: Farm Hierarchy & Device Management
- [x] Implement CRUD and scoped queries for Companies, Users, Farms, Sheds, Sections, and Flocks.
- [x] Implement Device registration, section mapping, heartbeat checking, and status computation (ONLINE, OFFLINE, AWAITING_FIRST_READING, DISABLED).
- [x] Write unit & integration tests for multi-tenant isolation and parent-child validation.

### Phase 4: Telemetry Pipeline (Physical MQTT & Simulation)
- [x] Implement dedicated MQTT Telemetry Worker:
  - Subscribes to `poultrycare/v1/devices/+/telemetry`.
  - Validates payload format and registered device ID.
  - Enforces `source = PHYSICAL`, records backend `received_at`.
  - Idempotent handling of sequence IDs.
  - Broadcasts live events to active WebSockets.
- [x] Implement WebSocket connection manager with tenant authentication and channel filtering.
- [x] Implement Simulation API routes (`/api/v1/simulation`) for light, soil moisture, smoke/gas demo values, with forced `source = SIMULATED`.
- [x] Author ESP32 DevKit V1 + DHT22 Arduino C++ firmware (`firmware/esp32_dht22/esp32_dht22.ino`, `config.h.example`, `README.md`).

### Phase 5: Thresholds & Closed-Loop Alerts
- [x] Implement Threshold Configuration API (`/api/v1/alerts/thresholds`).
- [x] Implement deterministic threshold evaluator (NORMAL, WARNING, CRITICAL).
- [x] Build Alert management API (`/api/v1/alerts`): list, filter, acknowledge, resolve.
- [x] Append-only event history tracking in `alert_events`.

### Phase 6: Inventory Workflows & Audit Ledger
- [x] Implement Inventory Items and Batch management API.
- [x] Implement Dispatch workflow: Company Stock → Farm dispatch, status transitions, ledger debit.
- [x] Implement Receipt workflow: Farmer confirmation, quantity discrepancy logging.
- [x] Implement Consumption workflow: Daily flock feed & medicine logging.
- [x] Implement Verification workflow: Staff approval/rejection with discrepancy tracking.
- [x] Implement append-only Ledger API with audit trails.

### Phase 7: Next.js Frontend Product Experience
- [x] Establish design system tokens, typography, colors (Forest green, Slate navy, Amber warning, Red critical).
- [x] Build authentication context, session storage, and route guards.
- [x] Implement the 8 primary product screens:
  1. Login Page (with pre-filled demo role switcher for easy evaluation).
  2. Main Dashboard (KPI cards, active flocks, device summary, alert feed).
  3. Farm Management (interactive hierarchy: Farm → Shed → Section → Flock).
  4. Environmental Monitoring (live gauges, historical time-series charts, date-range filters).
  5. Sensor Showcase (split view: Live Hardware vs. Simulated Demo, virtual buzzer, simulator controls).
  6. Alerts Console (status filters, acknowledge/resolve modals, audit event timeline).
  7. Inventory Management (stock tables, dispatch modals, farmer receipt verification, consumption logging, ledger).
  8. Device Management (ESP32 registry, section mapping, connection health, MQTT guidance).
- [x] Implement supporting screens: Company admin/users, Threshold settings, Audit logs.

### Phase 8: Verification, Test Suites & Documentation
- [x] Run backend unit & integration tests (Auth, Tenancy, Hierarchy, Telemetry, Alerts, Inventory: 8 passed).
- [x] Run frontend typecheck and build validation (`npm run build`: compiled with 0 errors).
- [x] Write all required documentation files:
  - `README.md`
  - `docs/architecture.md`
  - `docs/role-permissions.md`
  - `docs/iot-integration.md`
  - `docs/alerts-and-thresholds.md`
  - `docs/inventory-workflow.md`
- [x] Provide end-to-end simulation and verification script (`scripts/test_mqtt_publisher.py`).
- [x] Commit clean baseline into repository.
