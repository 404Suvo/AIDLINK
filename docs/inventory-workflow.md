# PoultryCare Inventory & Supply Traceability Workflow

## 1. End-to-End Operational Lifecycle

PoultryCare tracks feed and medicine supplies from company warehouse dispatch to flock consumption with an unbroken audit trail:

```
┌─────────────────┐       Dispatch       ┌─────────────────┐
│  Company Stock  │ ───────────────────> │   In-Transit    │
└─────────────────┘                      └────────┬────────┘
                                                  │
                                          Farm Receipt Confirmation
                                          (Records Discrepancies)
                                                  │
                                                  ▼
┌─────────────────┐     Daily Usage      ┌─────────────────┐
│ Flock Consumed  │ <─────────────────── │   Farm Stock    │
└─────────────────┘                      └─────────────────┘
         │
         ▼
Verification & Reconciliation
(Staff Approval / Rejection)
```

---

## 2. Six-Step Workflow Details

### Step 1: Company Stock Management
- Company Admin defines items under two primary categories: `FEED` (e.g., Starter Crumble, Grower Pellets) and `MEDICINE` (e.g., Electrolytes, Newcastle Vaccine).
- Items have standard measurement units: `KG`, `BAG_50KG`, `LITER`, `DOSE`.
- Optional batch references track expiration dates and supplier lots.
- Company stock movements are recorded in `inventory_ledger`.

### Step 2: Supply Dispatch
- Authorized Company Admin or Staff creates a dispatch to a specific farm.
- Selects items, quantities, and optional batch IDs.
- Backend verifies available company stock via `SELECT ... FOR UPDATE` row locks to prevent negative inventory or concurrent overspending.
- On creation:
  - Company stock is debited: `-quantity` (status: `DISPATCHED`).
  - In-transit stock is credited: `+quantity`.
  - Dispatch record is created with status `DISPATCHED`.

### Step 3: Farm Receipt Confirmation
- Farmer logs in and sees pending dispatches destined for their assigned farm.
- Farmer enters actual received quantities for each line item and notes any physical damage, spoilage, or shortfalls.
- Discrepancy Calculation:
  ```
  discrepancy = received_quantity - dispatched_quantity
  ```
- If `discrepancy != 0`:
  - Dispatch status transitions to `DISCREPANCY_REVIEW`.
  - A discrepancy alert is raised for Company Admin/Staff review.
- In-transit stock is cleared; actual received stock is credited to the farm: `+received_quantity`.

### Step 4: Daily Flock Consumption
- Farmer logs daily feeding and medication administered to a specific flock (linked to Shed and Section).
- System checks that farm stock is sufficient to fulfill the requested consumption.
- Farm stock is debited: `-quantity`.
- A `consumption_record` is created with status `PENDING_VERIFICATION`.

### Step 5: Verification & Reconciliation
- Company Staff or Admin reviews recorded receipts and consumption records.
- Action: **Verify / Approve** or **Reject / Flag**.
- Rejections require a mandatory review note and compensating ledger adjustments if physical stock counts were recorded in error.

### Step 6: Append-Only Inventory Ledger
- Historical ledger records are **immutable**. No `UPDATE` or `DELETE` queries are ever executed against `inventory_ledger`.
- Corrections and reconciliations are performed using compensating entries with transaction type `ADJUSTMENT` and mandatory actor attribution.
