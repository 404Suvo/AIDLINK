import os
import sys

# Ensure services/api is in python path
current_dir = os.path.dirname(os.path.abspath(__file__))
parent_dir = os.path.dirname(current_dir)
if parent_dir not in sys.path:
    sys.path.insert(0, parent_dir)

import asyncio
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.models.identity import Company, CompanyStatus, User, UserRole
from app.models.hierarchy import Farm, Shed, Section, Flock, EntityStatus, FlockStatus
from app.models.device import Device, DeviceAvailabilityLog, DeviceCommand, SensorModule, SensorModuleType
from app.models.alert import ThresholdConfig
from app.models.telemetry import TelemetryMetric
from app.models.inventory import InventoryItem, ItemCategory, InventoryLedger, LedgerTransactionType
from app.security import get_password_hash

TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"

test_engine = create_async_engine(
    TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)

TestingSessionLocal = async_sessionmaker(
    bind=test_engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


@pytest_asyncio.fixture(scope="function")
async def db_session():
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with TestingSessionLocal() as session:
        yield session

    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture(scope="function")
async def client(db_session):
    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


@pytest_asyncio.fixture
async def seed_test_data(db_session: AsyncSession):
    # Company A & Company B
    comp_a = Company(name="Tenant Alpha Agribusiness", status=CompanyStatus.ACTIVE)
    comp_b = Company(name="Tenant Beta Agribusiness", status=CompanyStatus.ACTIVE)
    db_session.add_all([comp_a, comp_b])
    await db_session.flush()

    pwd_hash = get_password_hash("TestPass123!")

    # Super Admin
    superadmin = User(
        email="superadmin@test.local",
        hashed_password=pwd_hash,
        full_name="Super Administrator",
        role=UserRole.SUPER_ADMIN,
        company_id=None,
        is_active=True,
    )
    # Company A Admin & Farmer
    admin_a = User(
        email="admin_a@test.local",
        hashed_password=pwd_hash,
        full_name="Admin A",
        role=UserRole.COMPANY_ADMIN,
        company_id=comp_a.id,
        is_active=True,
    )
    farmer_a = User(
        email="farmer_a@test.local",
        hashed_password=pwd_hash,
        full_name="Farmer A",
        role=UserRole.FARMER,
        company_id=comp_a.id,
        is_active=True,
    )
    # Company B Admin
    admin_b = User(
        email="admin_b@test.local",
        hashed_password=pwd_hash,
        full_name="Admin B",
        role=UserRole.COMPANY_ADMIN,
        company_id=comp_b.id,
        is_active=True,
    )
    db_session.add_all([superadmin, admin_a, farmer_a, admin_b])
    await db_session.flush()

    # Farm for Company A
    farm_a = Farm(company_id=comp_a.id, name="Farm Alpha One", status=EntityStatus.ACTIVE)
    db_session.add(farm_a)
    await db_session.flush()

    shed_a = Shed(company_id=comp_a.id, farm_id=farm_a.id, name="Shed 1", status=EntityStatus.ACTIVE)
    db_session.add(shed_a)
    await db_session.flush()

    sec_a = Section(company_id=comp_a.id, shed_id=shed_a.id, name="Section 1", status=EntityStatus.ACTIVE)
    db_session.add(sec_a)
    await db_session.flush()

    flock_a = Flock(
        company_id=comp_a.id,
        section_id=sec_a.id,
        batch_identifier="FLK-A1",
        bird_count=1000,
        initial_count=1000,
        status=FlockStatus.ACTIVE,
    )
    db_session.add(flock_a)

    # Threshold for Company A
    thresh = ThresholdConfig(
        company_id=comp_a.id,
        metric=TelemetryMetric.TEMPERATURE,
        critical_min=18.0,
        warning_min=22.0,
        warning_max=32.0,
        critical_max=36.0,
        unit="°C",
        is_enabled=True,
    )
    db_session.add(thresh)

    # Feed Item for Company A with stock 100 in warehouse
    item_a = InventoryItem(
        company_id=comp_a.id,
        category=ItemCategory.FEED,
        name="Standard Broiler Feed",
        unit="BAG_50KG",
        reorder_threshold=20.0,
        is_active=True,
    )
    db_session.add(item_a)
    await db_session.flush()

    ledger = InventoryLedger(
        company_id=comp_a.id,
        farm_id=None,
        item_id=item_a.id,
        transaction_type=LedgerTransactionType.INITIAL_STOCK,
        quantity_delta=100.0,
        reason="Initial setup",
    )
    db_session.add(ledger)

    await db_session.commit()
    return {
        "comp_a": comp_a,
        "comp_b": comp_b,
        "admin_a": admin_a,
        "farmer_a": farmer_a,
        "admin_b": admin_b,
        "superadmin": superadmin,
        "farm_a": farm_a,
        "sec_a": sec_a,
        "flock_a": flock_a,
        "item_a": item_a,
    }
