from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel
from app.models.device import DeviceConnectionStatus, SensorModuleType


class SensorModuleSchema(BaseModel):
    id: str
    module_type: SensorModuleType
    unit: str
    is_physical: bool

    class Config:
        from_attributes = True


class DeviceBase(BaseModel):
    device_id: str
    name: str
    device_type: str = "ESP32_DEVKIT_V1_DHT22"
    section_id: Optional[str] = None
    firmware_version: str = "1.0.0"
    is_enabled: bool = True


class DeviceCreate(DeviceBase):
    pass


class DeviceUpdate(BaseModel):
    name: Optional[str] = None
    section_id: Optional[str] = None
    is_enabled: Optional[bool] = None
    firmware_version: Optional[str] = None


class DeviceResponse(DeviceBase):
    id: str
    company_id: str
    connection_status: DeviceConnectionStatus
    last_seen_at: Optional[datetime] = None
    last_sequence: int = 0
    total_readings_count: int = 0
    created_at: datetime
    updated_at: datetime
    sensor_modules: List[SensorModuleSchema] = []

    class Config:
        from_attributes = True


class DeviceCommandCreate(BaseModel):
    command_type: str # BUZZER_ON, BUZZER_OFF, BUZZER_BEEP, DISPLAY_TEXT, SET_INTERVAL, RESTART
    payload: Optional[dict] = None


class DeviceCommandResponse(BaseModel):
    id: str
    device_id: str
    command_id: str
    command_type: str
    command_payload: Optional[str] = None
    requested_by: Optional[str] = None
    execution_status: str
    response_message: Optional[str] = None
    created_at: datetime
    acknowledged_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class DeviceAvailabilityResponse(BaseModel):
    id: str
    device_id: str
    status: str
    reason: Optional[str] = None
    timestamp: datetime

    class Config:
        from_attributes = True
