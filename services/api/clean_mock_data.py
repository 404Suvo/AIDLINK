import shutil
import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent / "poultrycare.db"
BACKUP_PATH = Path(__file__).resolve().parent / "poultrycare.db.bak"

def clean_database():
    if not DB_PATH.exists():
        print("Database file does not exist. Nothing to clean.")
        return

    # 1. Create a safe backup before deleting any records
    shutil.copy2(DB_PATH, BACKUP_PATH)
    print(f"[BACKUP] Created database backup at: {BACKUP_PATH}")

    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()

    # 2. Count and delete simulated telemetry readings
    cur.execute("SELECT count(*) FROM telemetry_readings WHERE source = 'SIMULATED'")
    sim_readings_count = cur.fetchone()[0]
    cur.execute("DELETE FROM telemetry_readings WHERE source = 'SIMULATED'")

    # 3. Count and delete simulated alerts & alert events
    cur.execute("SELECT id FROM alerts WHERE source = 'SIMULATED'")
    alert_ids = [row[0] for row in cur.fetchall()]

    events_deleted = 0
    if alert_ids:
        placeholders = ",".join(["?"] * len(alert_ids))
        cur.execute(f"SELECT count(*) FROM alert_events WHERE alert_id IN ({placeholders})", alert_ids)
        events_deleted = cur.fetchone()[0]
        cur.execute(f"DELETE FROM alert_events WHERE alert_id IN ({placeholders})", alert_ids)
        cur.execute("DELETE FROM alerts WHERE source = 'SIMULATED'")

    conn.commit()
    conn.close()

    print(f"[CLEANUP] Deleted {sim_readings_count} simulated telemetry readings.")
    print(f"[CLEANUP] Deleted {len(alert_ids)} simulated alerts and {events_deleted} simulated alert events.")
    print("[SUCCESS] Database is now 100% clean of mock operational data.")

if __name__ == "__main__":
    clean_database()
