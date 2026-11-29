# PoultryCare Alerts & Threshold Engine Specification

## 1. Overview & Disclaimer

> [!IMPORTANT]
> **DEMO VALUES DISCLAIMER:**
> Any default or seeded threshold values provided in PoultryCare are strictly **DEMO VALUES — NOT VETERINARY OR FARMING RECOMMENDATIONS**.
> Optimal environmental parameters depend heavily on bird species, breed, age, housing design, climate, and local poultry guidelines. Farm operators must configure tailored thresholds.

---

## 2. Threshold Configuration Model

Company Admins can configure environmental thresholds per metric (`TEMPERATURE`, `HUMIDITY`):

```
       [CRITICAL LOW]      [WARNING LOW]            [WARNING HIGH]     [CRITICAL HIGH]
───────┬───────────────────┬────────────────────────┬───────────────────┬───────────────
CRITICAL       WARNING                  NORMAL                WARNING           CRITICAL
```

### 2.1 Validation Rules
For any enabled metric configuration:
```
critical_min < warning_min < warning_max < critical_max
```
If an admin attempts to submit overlapping or inverted bounds (e.g., `warning_min > warning_max`), the API returns `422 Unprocessable Entity` with an explicit validation error message.

---

## 3. Deterministic Severity Evaluation

When a telemetry reading arrives (`temperature_c` or `humidity_pct`), it is evaluated against the company's active threshold configuration:

```python
if value <= critical_min or value >= critical_max:
    severity = AlertSeverity.CRITICAL
elif value <= warning_min or value >= warning_max:
    severity = AlertSeverity.WARNING
else:
    severity = AlertSeverity.NORMAL
```

- If thresholds are not configured or are disabled for a metric, the system labels the reading as `THRESHOLDS_UNCONFIGURED`. It **never** silently assumes the reading is NORMAL.
- Temperature and humidity are evaluated independently. An anomalous temperature and anomalous humidity create distinct, focused alert records.

---

## 4. Closed-Loop Alert Lifecycle

```
[ Telemetry Crosses Threshold ]
              │
              ▼
       ┌──────────────┐
       │     OPEN     │ ◄─────── Condition continues or worsens;
       └──────┬───────┘          alert_events record severity changes
              │
    (Acknowledge by User)
              │
              ▼
       ┌──────────────┐
       │ ACKNOWLEDGED │ ◄─────── User is investigating;
       └──────┬───────┘          metric returning to normal is noted
              │
      (Resolve by User)
              │
              ▼
       ┌──────────────┐
       │   RESOLVED   │ ◄─────── Permanently closed with actor & timestamp
       └──────────────┘
```

### 4.1 Key Lifecycle Rules
1. **No Silent Auto-Resolution:**
   If temperature/humidity returns to normal while an alert is `OPEN` or `ACKNOWLEDGED`, the system does **not** auto-resolve the alert. An alert represents an operational event that required human inspection. Returning to normal is noted in `alert_events`, but human operators must explicitly resolve it.
2. **Alert Consolidation:**
   Subsequent readings that maintain the same out-of-bounds state update the `last_triggered_at` and `current_value` of the existing open alert rather than flooding the database with dozens of identical alerts.
3. **Severity Escalation/De-escalation:**
   If an open `WARNING` alert escalates to `CRITICAL` (or vice-versa), an append-only event is added to `alert_events` and the alert's `severity` is updated.
4. **Auditability:**
   Every transition records:
   - `actor_id` (User UUID or `SYSTEM`)
   - `event_type` (`TRIGGERED`, `ESCALATED`, `DE_ESCALATED`, `NORMALIZED_CONDITION`, `ACKNOWLEDGED`, `RESOLVED`)
   - `timestamp` (UTC)
   - `details` (JSON payload with trigger values and notes)
