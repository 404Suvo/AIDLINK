import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from app.services.inventory_service import get_stock_balance


@pytest.mark.asyncio
async def test_inventory_dispatch_and_receipt_lifecycle(client: AsyncClient, db_session: AsyncSession, seed_test_data):
    comp_a_id = seed_test_data["comp_a"].id
    farm_a_id = seed_test_data["farm_a"].id
    item_a_id = seed_test_data["item_a"].id

    # Check initial company stock (seeded with 100 bags)
    initial_stock = await get_stock_balance(db_session, comp_a_id, item_a_id, farm_id=None)
    assert initial_stock == 100.0

    # 1. Admin A creates a dispatch of 40 bags to Farm A
    login_admin = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin_a@test.local", "password": "TestPass123!"},
    )
    admin_token = login_admin.json()["access_token"]
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    dispatch_res = await client.post(
        "/api/v1/inventory/dispatches",
        json={
            "farm_id": farm_a_id,
            "notes": "Weekly standard delivery",
            "items": [{"item_id": item_a_id, "dispatched_quantity": 40.0}],
        },
        headers=admin_headers,
    )
    assert dispatch_res.status_code == 201
    dispatch_data = dispatch_res.json()
    dispatch_id = dispatch_data["id"]
    assert dispatch_data["status"] == "DISPATCHED"

    # Verify company warehouse stock reduced from 100 to 60
    updated_company_stock = await get_stock_balance(db_session, comp_a_id, item_a_id, farm_id=None)
    assert updated_company_stock == 60.0

    # 2. Farmer A confirms receipt of 38 bags (2 bags shortfall discrepancy)
    login_farmer = await client.post(
        "/api/v1/auth/login",
        json={"email": "farmer_a@test.local", "password": "TestPass123!"},
    )
    farmer_token = login_farmer.json()["access_token"]
    farmer_headers = {"Authorization": f"Bearer {farmer_token}"}

    receipt_res = await client.post(
        "/api/v1/inventory/receipts",
        json={
            "dispatch_id": dispatch_id,
            "notes": "Received 38 bags intact. 2 bags torn/spilled during transit.",
            "items": [
                {
                    "item_id": item_a_id,
                    "received_quantity": 38.0,
                    "notes": "Shortfall of 2 bags",
                }
            ],
        },
        headers=farmer_headers,
    )
    assert receipt_res.status_code == 201
    receipt_data = receipt_res.json()
    assert receipt_data["has_discrepancy"] is True
    assert receipt_data["items"][0]["discrepancy_quantity"] == -2.0

    # Verify farm stock increased by received quantity (38.0)
    farm_stock = await get_stock_balance(db_session, comp_a_id, item_a_id, farm_id=farm_a_id)
    assert farm_stock == 38.0

    # 3. Farmer records daily consumption of 5 bags
    cons_res = await client.post(
        "/api/v1/inventory/consumption",
        json={
            "farm_id": farm_a_id,
            "shed_id": "shed-1",
            "section_id": seed_test_data["sec_a"].id,
            "flock_id": seed_test_data["flock_a"].id,
            "item_id": item_a_id,
            "quantity": 5.0,
            "unit": "BAG_50KG",
        },
        headers=farmer_headers,
    )
    assert cons_res.status_code == 201

    # Verify farm stock decremented to 33.0
    post_consumption_stock = await get_stock_balance(db_session, comp_a_id, item_a_id, farm_id=farm_a_id)
    assert post_consumption_stock == 33.0


@pytest.mark.asyncio
async def test_prevent_negative_dispatch_stock(client: AsyncClient, seed_test_data):
    farm_a_id = seed_test_data["farm_a"].id
    item_a_id = seed_test_data["item_a"].id

    login_admin = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin_a@test.local", "password": "TestPass123!"},
    )
    admin_headers = {"Authorization": f"Bearer {login_admin.json()['access_token']}"}

    # Attempt to dispatch 500 bags when only 100 exist
    dispatch_res = await client.post(
        "/api/v1/inventory/dispatches",
        json={
            "farm_id": farm_a_id,
            "items": [{"item_id": item_a_id, "dispatched_quantity": 500.0}],
        },
        headers=admin_headers,
    )
    assert dispatch_res.status_code == 400
    assert "Insufficient company warehouse stock" in dispatch_res.json()["detail"]
