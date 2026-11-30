from datetime import datetime
from typing import Dict, Optional
from pydantic import BaseModel, Field
from app.models.telemetry import TelemetryMetric, TelemetrySource


class TelemetryMQTTIn(BaseModel):
    schema_version: int = 1
    device_id: str
    sequence: int = 0
    captured_at: Optional[datetime] = None
    firmware_version: Optional[str] = "1.0.0"
    temperature_c: Optional[float] = Field(None, ge=-40.0, le=80.0)
    humidity_pct: Optional[float] = Field(None, ge=0.0, le=100.0)
    soil_moisture_raw: Optional[int] = Field(None, ge=0, le=4095)
    soil_moisture_pct: Optional[float] = Field(None, ge=0.0, le=100.0)
    light_lux: Optional[float] = Field(None, ge=0.0, le=100000.0)
    smoke_raw: Optional[int] = Field(None, ge=0, le=4095)
    flame_detected: Optional[bool] = None
    buzzer_state: Optional[bool] = None
    sensor_status: Optional[Dict[str, str]] = None


class TelemetryReadingResponse(BaseModel):
    id: str
    company_id: str
    farm_id: str
    shed_id: str
    section_id: str
    device_id: Optional[str] = None
    metric: TelemetryMetric
    value: float
    unit: str
    source: TelemetrySource
    sequence: Optional[int] = None
    captured_at: Optional[datetime] = None
    received_at: datetime

    class Config:
        from_attributes = True


class LatestTelemetryOverview(BaseModel):
    section_id: str
    section_name: str
    shed_id: str
    shed_name: str
    farm_id: str
    farm_name: str
    temperature_c: Optional[float] = None
    humidity_pct: Optional[float] = None
    light_lux: Optional[float] = None
    soil_moisture_pct: Optional[float] = None
    soil_moisture_raw: Optional[int] = None
    smoke_raw: Optional[int] = None
    smoke_gas_ppm: Optional[float] = None
    flame_detected: Optional[bool] = None
    buzzer_state: Optional[bool] = None
    sensor_status: Optional[Dict[str, str]] = None
    connection_status: Optional[str] = None
    last_reading_at: Optional[datetime] = None
    has_physical_data: bool = False
    active_device_id: Optional[str] = None
