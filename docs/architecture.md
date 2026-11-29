# PoultryCare System Architecture

## 1. System Overview

PoultryCare is a distributed IoT-enabled poultry management and environmental monitoring system designed for high reliability, strict multi-tenancy, and end-to-end traceability.

```
┌────────────────────────────────────────────────────────────────────────┐
│                          Physical Environment                          │
│                                                                        │
│   ┌─────────────────────┐                                              │
│   │ ESP32 DevKit V1     │ ──(Wi-Fi 2.4GHz)──> [ Mosquitto MQTT Broker ] │
│   │ + DHT22 (GPIO4)     │                     [ Port 1883              ]│
│   └─────────────────────┘                                  │           │
└────────────────────────────────────────────────────────────┼───────────┘
                                                             │
                                                     (MQTT Ingestion)
                                                             │
                                                             ▼
┌────────────────────────────────────────────────────────────────────────┐
│                           Backend Services                             │
│                                                                        │
│   ┌───────────────────────┐             ┌───────────────────────────┐  │
│   │ Dedicated MQTT Worker │             │ FastAPI Application       │  │
│   │ (Validates, Enforces  │             │ (REST Endpoints & WS)     │  │
│   │  PHYSICAL source,     │             │                           │  │
│   │  Evaluates Alerts)    │             │ - Auth & Multi-Tenancy    │  │
│   └──────────┬────────────┘             │ - Farm Hierarchy & Flocks │  │
│              │                          │ - Inventory & Ledger      │  │
│              ▼                          │ - Simulation Service      │  │
│   ┌───────────────────────┐             └─────────────┬─────────────┘  │
│   │ PostgreSQL Database   │ ◄─────────────────────────┘                │
│   │ (UUIDs, Tenant Scoped,│                                            │
│   │  Append-Only Ledger)  │                                            │
│   └───────────────────────┘                                            │
└────────────────────────────────────────────────────────────────────────┘
                                                             ▲
                                                             │ (HTTP REST /
                                                             │  WebSockets)
                                                             ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        Next.js Frontend Client                         │
│                                                                        │
│   - Role-Based Dynamic Dashboards (Admin / Staff / Farmer)             │
│   - Split-view Telemetry (LIVE HARDWARE vs. SIMULATED DEMO)            │
│   - Closed-loop Alert Console with Event Timeline                      │
│   - Traceable Supply Dispatch, Receipt, Consumption & Reconciliation  │
└────────────────────────────────────────────────────────────────────────┘
```

## 2. Component Breakdown

### 2.1 Edge Layer (Physical Sensors)
- **ESP32 DevKit V1**: Microcontroller with integrated Wi-Fi.
- **DHT22**: Temperature and relative humidity sensor connected to 3.3V, GND, and GPIO4 (subject to physical wiring verification).
- **Protocol**: MQTT v3.1.1 JSON payload published at configurable intervals (default: every 10 seconds).

### 2.2 Ingestion & Message Broker Layer
- **Eclipse Mosquitto**: Lightweight open-source MQTT message broker.
- **Dedicated Telemetry Worker (`app.worker`)**:
  - Independent long-running Python process.
  - Subscribes to `poultrycare/v1/devices/+/telemetry`.
  - Matches `device_id` against active PostgreSQL registered devices.
  - Resolves company, farm, shed, and section.
  - Enforces `source = PHYSICAL` and timestamps `received_at` with the authoritative backend clock.
  - Checks message sequence counter for idempotent ingestion.
  - Triggers threshold evaluation and persists telemetry records.

### 2.3 Application & API Layer (FastAPI)
- **FastAPI**: Asynchronous Python framework delivering:
  - OpenAPI 3.0 documentation (`/docs`).
  - Strict Pydantic v2 input and output validation.
  - Asynchronous SQLAlchemy 2.0 ORM sessions.
  - Role-based authorization dependencies.
  - WebSocket hub for live telemetry and alert broadcasting.

### 2.4 Data Persistence Layer (PostgreSQL)
- Relational storage with foreign key constraints, unique indexes, and tenant scoping on all operational tables.
- Append-only tables:
  - `telemetry_readings`
  - `alert_events`
  - `inventory_ledger`
  - `audit_logs`
- Transactions and row locking for critical inventory stock movements to prevent negative quantities.

### 2.5 Presentation Layer (Next.js)
- Modern Next.js App Router with TypeScript and Tailwind CSS.
- Client-side WebSocket listener with automatic reconnect and REST fallback.
- Explicit visual distinction between Live Hardware data and Simulated Sensor demonstrations.

## 3. Communication Protocols & Contracts

| Direction | Protocol | Security / Mechanism | Payload / Format |
|---|---|---|---|
| ESP32 → Mosquitto | MQTT (TCP 1883) | Device Credentials / Topic ACL | JSON (`schema_version`, `device_id`, `temperature_c`, `humidity_pct`) |
| Mosquitto → Worker | MQTT Subscription | Worker Credentials | Raw JSON Stream |
| Worker → Database | PostgreSQL Wire | Asynchronous DB Connection | Normalized Relational Insert |
| Frontend ↔ Backend | HTTPS (REST) | Bearer JWT Header / HttpOnly Cookie | JSON REST API (`/api/v1/...`) |
| Backend → Frontend | WebSockets | JWT Query Token Authentication | Real-time JSON Broadcast |
