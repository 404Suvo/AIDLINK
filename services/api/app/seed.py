import asyncio
from datetime import date, datetime, timedelta
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import AsyncSessionLocal
from app.models.identity import (
    Company,
    CompanyStatus,
    User,
    UserAssignment,
    UserRole,
    AuditLog,
)
from app.models.hierarchy import (
    EntityStatus,
    Farm,
    Shed,
    Section,
    Flock,
    FlockStatus,
)
from app.models.device import (
    Device,
    SensorModule,
    SensorModuleType,
)
from app.models.telemetry import (
    TelemetryMetric,
    TelemetryReading,
    TelemetrySource,
)
from app.models.alert import (
    Alert,
    AlertEvent,
    AlertEventType,
    AlertSeverity,
    AlertStatus,
    ThresholdConfig,
)
from app.models.inventory import (
    ItemCategory,
    InventoryItem,
    InventoryBatch,
    Dispatch,
    DispatchItem,
    DispatchStatus,
    FarmReceipt,
    ReceiptItem,
    ConsumptionRecord,
    VerificationStatus,
    InventoryLedger,
    LedgerTransactionType,
)
from app.security import get_password_hash


async def seed_database():
    async with AsyncSessionLocal() as db:
        print("[SEED] Checking existing records...")
        stmt = select(User).where(User.email == settings.INITIAL_SUPERADMIN_EMAIL)
        res = await db.execute(stmt)
        existing_superadmin = res.scalar_one_or_none()
        if existing_superadmin:
            print("[SEED] Database already has initial superadmin. Skipping duplicate seed.")
            return

        print("[SEED] Creating demo company and users...")
        # 1. Company
        demo_company = Company(
            name=settings.INITIAL_COMPANY_NAME,
            status=CompanyStatus.ACTIVE,
            contact_email="contact@poultrycare-demo.local",
            phone="+1-555-0199",
            address="100 Agritech Boulevard, Green Valley",
        )
        db.add(demo_company)
        await db.flush()

        # 2. Users (all 4 roles with standard test password "DemoPass123!")
        test_password_hash = get_password_hash("DemoPass123!")
        admin_password_hash = get_password_hash(settings.INITIAL_SUPERADMIN_PASSWORD)

        superadmin = User(
            email=settings.INITIAL_SUPERADMIN_EMAIL,
            hashed_password=admin_password_hash,
            full_name="Global Platform Administrator",
            role=UserRole.SUPER_ADMIN,
            company_id=None,
            is_active=True,
        )
        company_admin = User(
            email="admin@poultrycare.local",
            hashed_password=test_password_hash,
            full_name="Sarah Jenkins (Company Admin)",
            role=UserRole.COMPANY_ADMIN,
            company_id=demo_company.id,
            is_active=True,
        )
        company_staff = User(
            email="staff@poultrycare.local",
            hashed_password=test_password_hash,
            full_name="Marcus Vance (Operations Staff)",
            role=UserRole.COMPANY_STAFF,
            company_id=demo_company.id,
            is_active=True,
        )
        farmer_user = User(
            email="farmer@poultrycare.local",
            hashed_password=test_password_hash,
            full_name="Robert Miller (Lead Farmer)",
            role=UserRole.FARMER,
            company_id=demo_company.id,
            is_active=True,
        )
        db.add_all([superadmin, company_admin, company_staff, farmer_user])
        await db.flush()

        print("[SEED] Creating farm hierarchy (Farms -> Sheds -> Sections -> Flocks)...")
        # 3. Hierarchy: 2 Farms
        farm_north = Farm(
            company_id=demo_company.id,
            name="Green Valley Farm North",
            location="Plot 12, Valley North Rd",
            status=EntityStatus.ACTIVE,
        )
        farm_south = Farm(
            company_id=demo_company.id,
            name="Meadowlands Farm South",
            location="Plot 45, Southern Pastures",
            status=EntityStatus.ACTIVE,
        )
        db.add_all([farm_north, farm_south])
        await db.flush()

        # User Assignments
        staff_assignment = UserAssignment(
            user_id=company_staff.id,
            farm_id=farm_north.id,
        )
        farmer_assignment = UserAssignment(
            user_id=farmer_user.id,
            farm_id=farm_north.id,
        )
        db.add_all([staff_assignment, farmer_assignment])

        # Sheds for Farm North
        shed_a = Shed(
            company_id=demo_company.id,
            farm_id=farm_north.id,
            name="Broiler Shed Alpha",
            status=EntityStatus.ACTIVE,
        )
        shed_b = Shed(
            company_id=demo_company.id,
            farm_id=farm_north.id,
            name="Layer Shed Beta",
            status=EntityStatus.ACTIVE,
        )
        db.add_all([shed_a, shed_b])
        await db.flush()

        # Sections for Shed A
        section_a1 = Section(
            company_id=demo_company.id,
            shed_id=shed_a.id,
            name="Section A-1 (West Wing)",
            status=EntityStatus.ACTIVE,
        )
        section_a2 = Section(
            company_id=demo_company.id,
            shed_id=shed_a.id,
            name="Section A-2 (East Wing)",
            status=EntityStatus.ACTIVE,
        )
        db.add_all([section_a1, section_a2])
        await db.flush()

        # Active Flock for Section A-1
        flock_alpha = Flock(
            company_id=demo_company.id,
            section_id=section_a1.id,
            batch_identifier="FLK-2026-B01",
            bird_count=4850,
            initial_count=5000,
            placement_date=date.today() - timedelta(days=21),
            status=FlockStatus.ACTIVE,
            notes="Cobb 500 broilers placed on day 21 of growth cycle. Daily weight gain on schedule.",
        )
        db.add(flock_alpha)
        await db.flush()

        print("[SEED] Creating registered ESP32 device...")
        # 4. Registered ESP32 Device (DevKit V1 + DHT22)
        # IMPORTANT: Seeded without actual MQTT messages so it shows Awaiting First Reading!
        esp32_device = Device(
            company_id=demo_company.id,
            device_id="esp32-devkit-001",
            name="ESP32 Shed Alpha Sensor 01",
            device_type="ESP32_DEVKIT_V1_DHT22",
            section_id=section_a1.id,
            is_enabled=True,
            firmware_version="1.0.0",
            last_seen_at=None,
            last_sequence=0,
            total_readings_count=0,
        )
        db.add(esp32_device)
        await db.flush()

        # Sensor modules for the physical device
        mod_temp = SensorModule(
            device_id=esp32_device.id,
            module_type=SensorModuleType.TEMPERATURE,
            unit="°C",
            is_physical=True,
        )
        mod_humidity = SensorModule(
            device_id=esp32_device.id,
            module_type=SensorModuleType.HUMIDITY,
            unit="% RH",
            is_physical=True,
        )
        db.add_all([mod_temp, mod_humidity])

        print("[SEED] Creating threshold configurations...")
        # 5. Threshold Configurations (Visibly marked as DEMO values)
        temp_threshold = ThresholdConfig(
            company_id=demo_company.id,
            metric=TelemetryMetric.TEMPERATURE,
            critical_min=18.0,
            warning_min=22.0,
            warning_max=32.0,
            critical_max=36.0,
            unit="°C",
            is_enabled=True,
            is_demo_value=True,
        )
        humidity_threshold = ThresholdConfig(
            company_id=demo_company.id,
            metric=TelemetryMetric.HUMIDITY,
            critical_min=30.0,
            warning_min=45.0,
            warning_max=75.0,
            critical_max=85.0,
            unit="% RH",
            is_enabled=True,
            is_demo_value=True,
        )
        db.add_all([temp_threshold, humidity_threshold])

        print("[SEED] Creating simulated sensor demonstration data...")
        # 6. Simulated sensor data for Section A-2 (Simulated showcase)
        # All labeled with source = SIMULATED!
        now = datetime.utcnow()
        sim_readings = [
            TelemetryReading(
                company_id=demo_company.id,
                farm_id=farm_north.id,
                shed_id=shed_a.id,
                section_id=section_a2.id,
                device_id=None,
                metric=TelemetryMetric.LIGHT,
                value=42.5,
                unit="lux",
                source=TelemetrySource.SIMULATED,
                received_at=now - timedelta(minutes=5),
            ),
            TelemetryReading(
                company_id=demo_company.id,
                farm_id=farm_north.id,
                shed_id=shed_a.id,
                section_id=section_a2.id,
                device_id=None,
                metric=TelemetryMetric.SOIL_MOISTURE,
                value=58.0,
                unit="%",
                source=TelemetrySource.SIMULATED,
                received_at=now - timedelta(minutes=5),
            ),
            TelemetryReading(
                company_id=demo_company.id,
                farm_id=farm_north.id,
                shed_id=shed_a.id,
                section_id=section_a2.id,
                device_id=None,
                metric=TelemetryMetric.SMOKE_GAS,
                value=12.0,
                unit="ppm",
                source=TelemetrySource.SIMULATED,
                received_at=now - timedelta(minutes=5),
            ),
            TelemetryReading(
                company_id=demo_company.id,
                farm_id=farm_north.id,
                shed_id=shed_a.id,
                section_id=section_a2.id,
                device_id=None,
                metric=TelemetryMetric.TEMPERATURE,
                value=33.5,
                unit="°C",
                source=TelemetrySource.SIMULATED,
                received_at=now - timedelta(minutes=2),
            ),
        ]
        db.add_all(sim_readings)

        # Simulated Alert for Section A-2
        sim_alert = Alert(
            company_id=demo_company.id,
            farm_id=farm_north.id,
            shed_id=shed_a.id,
            section_id=section_a2.id,
            metric=TelemetryMetric.TEMPERATURE,
            source=TelemetrySource.SIMULATED,
            severity=AlertSeverity.WARNING,
            status=AlertStatus.OPEN,
            trigger_value=33.5,
            current_value=33.5,
            unit="°C",
            triggered_at=now - timedelta(minutes=2),
            last_triggered_at=now - timedelta(minutes=2),
        )
        db.add(sim_alert)
        await db.flush()

        sim_alert_event = AlertEvent(
            alert_id=sim_alert.id,
            event_type=AlertEventType.TRIGGERED,
            severity=AlertSeverity.WARNING,
            actor_id=None,
            details="Demonstration Simulated Temperature 33.5°C crossed Warning High (32.0°C)",
            timestamp=now - timedelta(minutes=2),
        )
        db.add(sim_alert_event)

        print("[SEED] Creating inventory items, batches, and ledger...")
        # 7. Inventory Items & Batches
        feed_starter = InventoryItem(
            company_id=demo_company.id,
            category=ItemCategory.FEED,
            name="Broiler Starter Crumble (0-10 Days)",
            unit="BAG_50KG",
            reorder_threshold=50.0,
            description="High-protein 22% CP starter feed with essential coccidiostats.",
            is_active=True,
        )
        feed_grower = InventoryItem(
            company_id=demo_company.id,
            category=ItemCategory.FEED,
            name="Broiler Grower Pellets (11-28 Days)",
            unit="BAG_50KG",
            reorder_threshold=80.0,
            description="Balanced energy/protein grower pellets for rapid lean growth.",
            is_active=True,
        )
        med_electrolyte = InventoryItem(
            company_id=demo_company.id,
            category=ItemCategory.MEDICINE,
            name="VitaStress Anti-Heat Electrolyte Pack",
            unit="DOSE",
            reorder_threshold=30.0,
            description="Water-soluble electrolyte and vitamin C powder for thermal stress recovery.",
            is_active=True,
        )
        db.add_all([feed_starter, feed_grower, feed_electrolyte if 'feed_electrolyte' in locals() else med_electrolyte])
        await db.flush()

        batch_grower = InventoryBatch(
            item_id=feed_grower.id,
            batch_number="LOT-2026-F09",
            expiry_date=date.today() + timedelta(days=90),
            supplier="AgroFeed International",
        )
        db.add(batch_grower)
        await db.flush()

        # 8. Initial Company Warehouse Stock via Immutable Ledger
        ledger_initial_1 = InventoryLedger(
            company_id=demo_company.id,
            farm_id=None,  # Company Warehouse
            item_id=feed_starter.id,
            batch_id=None,
            transaction_type=LedgerTransactionType.INITIAL_STOCK,
            quantity_delta=200.0,
            reference_id="SEED-INIT-01",
            actor_id=company_admin.id,
            reason="Initial central warehouse stock intake",
            timestamp=now - timedelta(days=5),
        )
        ledger_initial_2 = InventoryLedger(
            company_id=demo_company.id,
            farm_id=None,  # Company Warehouse
            item_id=feed_grower.id,
            batch_id=batch_grower.id,
            transaction_type=LedgerTransactionType.INITIAL_STOCK,
            quantity_delta=500.0,
            reference_id="SEED-INIT-02",
            actor_id=company_admin.id,
            reason="Initial central warehouse stock intake",
            timestamp=now - timedelta(days=5),
        )
        ledger_initial_3 = InventoryLedger(
            company_id=demo_company.id,
            farm_id=None,  # Company Warehouse
            item_id=med_electrolyte.id,
            batch_id=None,
            transaction_type=LedgerTransactionType.INITIAL_STOCK,
            quantity_delta=100.0,
            reference_id="SEED-INIT-03",
            actor_id=company_admin.id,
            reason="Initial pharmacy inventory intake",
            timestamp=now - timedelta(days=5),
        )
        db.add_all([ledger_initial_1, ledger_initial_2, ledger_initial_3])

        # 9. Example Completed Dispatch Workflow with Farm Stock
        # Dispatch 50 bags of feed_grower to Farm North
        dispatch_demo = Dispatch(
            company_id=demo_company.id,
            dispatch_number="DSP-2026-0001",
            farm_id=farm_north.id,
            created_by_id=company_staff.id,
            status=DispatchStatus.RECEIVED,
            dispatched_at=now - timedelta(days=2),
            notes="Weekly standard broiler grower feed supply.",
        )
        db.add(dispatch_demo)
        await db.flush()

        dispatch_item = DispatchItem(
            dispatch_id=dispatch_demo.id,
            item_id=feed_grower.id,
            batch_id=batch_grower.id,
            dispatched_quantity=50.0,
        )
        db.add(dispatch_item)

        # Debit company warehouse
        ledger_dispatch = InventoryLedger(
            company_id=demo_company.id,
            farm_id=None,
            item_id=feed_grower.id,
            batch_id=batch_grower.id,
            transaction_type=LedgerTransactionType.DISPATCH_DEBIT,
            quantity_delta=-50.0,
            reference_id=dispatch_demo.id,
            actor_id=company_staff.id,
            reason=f"Dispatched via {dispatch_demo.dispatch_number}",
            timestamp=now - timedelta(days=2),
        )
        db.add(ledger_dispatch)

        # Farmer receipt (confirmed 50 bags, no discrepancy)
        receipt_demo = FarmReceipt(
            company_id=demo_company.id,
            dispatch_id=dispatch_demo.id,
            farm_id=farm_north.id,
            confirmed_by_id=farmer_user.id,
            received_at=now - timedelta(days=1, hours=20),
            has_discrepancy=False,
            notes="Received in full and in good condition.",
        )
        db.add(receipt_demo)
        await db.flush()

        receipt_item = ReceiptItem(
            receipt_id=receipt_demo.id,
            item_id=feed_grower.id,
            batch_id=batch_grower.id,
            dispatched_quantity=50.0,
            received_quantity=50.0,
            discrepancy_quantity=0.0,
            notes="All 50 bags sealed.",
        )
        db.add(receipt_item)

        # Credit Farm North stock
        ledger_receipt = InventoryLedger(
            company_id=demo_company.id,
            farm_id=farm_north.id,
            item_id=feed_grower.id,
            batch_id=batch_grower.id,
            transaction_type=LedgerTransactionType.RECEIPT_CREDIT,
            quantity_delta=50.0,
            reference_id=receipt_demo.id,
            actor_id=farmer_user.id,
            reason=f"Farm receipt for {dispatch_demo.dispatch_number}",
            timestamp=now - timedelta(days=1, hours=20),
        )
        db.add(ledger_receipt)

        # Daily consumption record by farmer
        consumption_demo = ConsumptionRecord(
            company_id=demo_company.id,
            farm_id=farm_north.id,
            shed_id=shed_a.id,
            section_id=section_a1.id,
            flock_id=flock_alpha.id,
            item_id=feed_grower.id,
            batch_id=batch_grower.id,
            quantity=6.0,
            unit="BAG_50KG",
            consumption_date=date.today() - timedelta(days=1),
            recorded_by_id=farmer_user.id,
            verification_status=VerificationStatus.VERIFIED,
        )
        db.add(consumption_demo)

        # Debit Farm North stock for consumed feed
        ledger_consumption = InventoryLedger(
            company_id=demo_company.id,
            farm_id=farm_north.id,
            item_id=feed_grower.id,
            batch_id=batch_grower.id,
            transaction_type=LedgerTransactionType.CONSUMPTION_DEBIT,
            quantity_delta=-6.0,
            reference_id="CONS-DEMO-01",
            actor_id=farmer_user.id,
            reason="Daily flock feed consumption",
            timestamp=now - timedelta(days=1, hours=10),
        )
        db.add(ledger_consumption)

        # Example Pending Dispatch with Discrepancy for Demonstration
        dispatch_discrepancy = Dispatch(
            company_id=demo_company.id,
            dispatch_number="DSP-2026-0002",
            farm_id=farm_north.id,
            created_by_id=company_staff.id,
            status=DispatchStatus.DISCREPANCY_REVIEW,
            dispatched_at=now - timedelta(hours=8),
            notes="Emergency delivery of vitamins and starter feed.",
        )
        db.add(dispatch_discrepancy)
        await db.flush()

        item_disc = DispatchItem(
            dispatch_id=dispatch_discrepancy.id,
            item_id=med_electrolyte.id,
            batch_id=None,
            dispatched_quantity=10.0,
        )
        db.add(item_disc)

        receipt_disc = FarmReceipt(
            company_id=demo_company.id,
            dispatch_id=dispatch_discrepancy.id,
            farm_id=farm_north.id,
            confirmed_by_id=farmer_user.id,
            received_at=now - timedelta(hours=4),
            has_discrepancy=True,
            notes="Discrepancy: 1 pack punctured and unusable in transit. 9 packs received intact.",
        )
        db.add(receipt_disc)
        await db.flush()

        receipt_disc_item = ReceiptItem(
            receipt_id=receipt_disc.id,
            item_id=med_electrolyte.id,
            batch_id=None,
            dispatched_quantity=10.0,
            received_quantity=9.0,
            discrepancy_quantity=-1.0,
            notes="Shortfall of 1 pack due to damaged packaging.",
        )
        db.add(receipt_disc_item)

        # Audit Log Entry
        audit = AuditLog(
            company_id=demo_company.id,
            user_id=company_admin.id,
            action="INITIALIZE_SEED_ENVIRONMENT",
            resource_type="SYSTEM",
            resource_id="INITIAL_BOOTSTRAP",
            details="Seeded baseline agribusiness demo data with multi-tenant hierarchy and audit ledger.",
            ip_address="127.0.0.1",
        )
        db.add(audit)

        await db.commit()
        print("[SEED] Successfully seeded development database!")


if __name__ == "__main__":
    asyncio.run(seed_database())
