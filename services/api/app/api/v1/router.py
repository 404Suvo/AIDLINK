from fastapi import APIRouter
from app.api.v1.endpoints import (
    alerts,
    audit,
    auth,
    companies,
    devices,
    farms,
    health,
    inventory,
    simulation,
    telemetry,
    users,
)

api_router = APIRouter()

api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])
api_router.include_router(companies.router, prefix="/companies", tags=["Companies"])
api_router.include_router(users.router, prefix="/users", tags=["Users"])
api_router.include_router(farms.router, prefix="/farms", tags=["Farm Hierarchy"])
api_router.include_router(devices.router, prefix="/devices", tags=["Devices & Hardware"])
api_router.include_router(telemetry.router, prefix="/telemetry", tags=["Telemetry"])
api_router.include_router(alerts.router, prefix="/alerts", tags=["Alerts & Thresholds"])
# api_router.include_router(simulation.router, prefix="/simulation", tags=["Simulation Demo"]) # Disabled for strict zero-mock hardware-only pipeline
api_router.include_router(inventory.router, prefix="/inventory", tags=["Inventory & Supplies"])
api_router.include_router(health.router, prefix="/health-assistant", tags=["AI Health Assistant"])
api_router.include_router(audit.router, prefix="/audit", tags=["Audit Logs"])
