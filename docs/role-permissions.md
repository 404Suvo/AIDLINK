# PoultryCare Role & Permission Matrix

## 1. Primary Roles Overview

PoultryCare enforces strict Multi-Tenancy and Role-Based Access Control (RBAC).

```
Platform Super Admin (Cross-tenant)
   │
   ├── Company Tenant A (Company Admin)
   │     ├── Staff Member 1 (Assigned Farms A1, A2)
   │     ├── Farmer 1 (Assigned Shed S1, Flock F1)
   │     └── Farmer 2 (Assigned Shed S2, Flock F2)
   │
   └── Company Tenant B (Company Admin)
         └── Farmer 3 (Assigned Shed B1, Flock B1)
```

## 2. Role Definitions

1. **SUPER_ADMIN**:
   - Platform-wide root administrator.
   - Manages tenant lifecycle (creation, approval, suspension).
   - Views global system audit logs.
   - Does not interfere with tenant-specific operational tasks unless requested.

2. **COMPANY_ADMIN**:
   - Tenant-level administrator.
   - Manages company farms, sheds, sections, and flock placements.
   - Onboards company staff and farmers, assigning farm scopes.
   - Configures environmental warning and critical thresholds.
   - Registers IoT devices and maps them to sections.
   - Oversees company-level inventory, stock batches, and master dispatches.
   - Views company-wide audit trails, alerts, and analytics.

3. **COMPANY_STAFF**:
   - Operational manager assigned to one or more company farms.
   - Monitors environmental conditions and device health within assigned farms.
   - Dispatches feed and medicine from company inventory to farms.
   - Reviews and verifies farmer receipts and daily consumption records.
   - Acknowledges and resolves operational alerts within assigned scope.

4. **FARMER**:
   - Field operator responsible for assigned sheds, sections, and active flocks.
   - Views real-time and historical sensor telemetry for assigned locations.
   - Confirms dispatches received at the farm, recording actual quantities and discrepancies.
   - Submits daily feed and medicine consumption per flock.
   - Acknowledges active alerts for assigned sections.

---

## 3. Explicit Permission Matrix

| Capability / Resource | SUPER_ADMIN | COMPANY_ADMIN | COMPANY_STAFF | FARMER |
|---|:---:|:---:|:---:|:---:|
| **Platform Management** | | | | |
| Create / Approve / Suspend Tenants | ✅ | ❌ | ❌ | ❌ |
| View System-wide Audit Logs | ✅ | ❌ | ❌ | ❌ |
| **User & Tenant Management** | | | | |
| Manage Company Users & Roles | ❌ | ✅ | ❌ | ❌ |
| Assign Staff & Farmers to Farms | ❌ | ✅ | ❌ | ❌ |
| **Farm Hierarchy** | | | | |
| Create / Edit Farms & Sheds | ❌ | ✅ | ❌ | ❌ |
| Create / Edit Sections & Flocks | ❌ | ✅ | ❌ | ❌ |
| View Farm / Section / Flock Data | ✅ (Global) | ✅ (Tenant) | ✅ (Assigned) | ✅ (Assigned) |
| **IoT & Devices** | | | | |
| Register & Map ESP32 Devices | ❌ | ✅ | ❌ | ❌ |
| View Device Status & Heartbeat | ✅ (Global) | ✅ (Tenant) | ✅ (Assigned) | ✅ (Assigned) |
| **Telemetry & Environmental Data** | | | | |
| View Live & Historical Telemetry | ✅ (Global) | ✅ (Tenant) | ✅ (Assigned) | ✅ (Assigned) |
| Trigger Simulation Data | ❌ | ✅ | ✅ | ❌ |
| **Thresholds & Alerts** | | | | |
| Configure Warning/Critical Limits | ❌ | ✅ | ❌ | ❌ |
| View Active Alerts & Events | ✅ (Global) | ✅ (Tenant) | ✅ (Assigned) | ✅ (Assigned) |
| Acknowledge Alerts | ❌ | ✅ | ✅ | ✅ |
| Resolve Alerts | ❌ | ✅ | ✅ | ❌ |
| **Inventory & Traceability** | | | | |
| Manage Items & Company Batches | ❌ | ✅ | ❌ | ❌ |
| Create Supply Dispatches | ❌ | ✅ | ✅ | ❌ |
| Confirm Farm Receipts & Discrepancies | ❌ | ❌ | ❌ | ✅ |
| Record Daily Flock Consumption | ❌ | ❌ | ❌ | ✅ |
| Verify Receipts & Consumption | ❌ | ✅ | ✅ | ❌ |
| View Append-Only Inventory Ledger | ✅ (Global) | ✅ (Tenant) | ✅ (Assigned) | ❌ |
| View Tenant Audit Log | ❌ | ✅ | ❌ | ❌ |

---

## 4. Multi-Tenant Enforcement Rules

- **Zero Cross-Tenant Leakage**: All API queries automatically inject `WHERE company_id = :current_user_company_id` unless the user is `SUPER_ADMIN`.
- **Hierarchical Validation**:
  - Creating a Shed requires checking that its `farm_id` belongs to the user's `company_id`.
  - Creating a Section requires checking that its `shed_id` belongs to a farm in the user's `company_id`.
  - Mapping a Device or Flock requires checking section ownership in the user's `company_id`.
- **401 vs 403 Responses**:
  - Unauthenticated requests return `401 Unauthorized`.
  - Authenticated requests attempting to access another tenant or role-restricted action return `403 Forbidden`.
