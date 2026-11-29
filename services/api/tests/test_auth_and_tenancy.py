import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_auth_login_success(client: AsyncClient, seed_test_data):
    response = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin_a@test.local", "password": "TestPass123!"},
    )
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["role"] == "COMPANY_ADMIN"
    assert data["company_id"] == seed_test_data["comp_a"].id


@pytest.mark.asyncio
async def test_auth_login_invalid_password(client: AsyncClient, seed_test_data):
    response = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin_a@test.local", "password": "WrongPassword!"},
    )
    assert response.status_code == 401
    assert "Incorrect email or password" in response.json()["detail"]


@pytest.mark.asyncio
async def test_multi_tenant_isolation(client: AsyncClient, seed_test_data):
    # 1. Login as Admin B
    login_b = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin_b@test.local", "password": "TestPass123!"},
    )
    token_b = login_b.json()["access_token"]
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # 2. Admin B attempts to access Farm A (belonging to Company A)
    farm_a_id = seed_test_data["farm_a"].id
    response = await client.get(f"/api/v1/farms/{farm_a_id}", headers=headers_b)
    # Must be denied with 403 Forbidden!
    assert response.status_code == 403
    assert "Cross-tenant access forbidden" in response.json()["detail"]


@pytest.mark.asyncio
async def test_superadmin_cross_tenant_access(client: AsyncClient, seed_test_data):
    # Login as Super Admin
    login_sa = await client.post(
        "/api/v1/auth/login",
        json={"email": "superadmin@test.local", "password": "TestPass123!"},
    )
    token_sa = login_sa.json()["access_token"]
    headers_sa = {"Authorization": f"Bearer {token_sa}"}

    # Super Admin can view all companies
    response = await client.get("/api/v1/companies/", headers=headers_sa)
    assert response.status_code == 200
    companies = response.json()
    assert len(companies) >= 2
