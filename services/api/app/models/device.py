import enum
from sqlalchemy import Boolean, Column, DateTime, Enum, ForeignKey, Index, Integer, String
from sqlalchemy.orm import relationship
from app.models.base import BaseModel


class DeviceConnectionStatus(str, enum.Enum):
    AWAITING_FIRST_READING = "AWAITING_FIRST_READING"
    ONLINE = "ONLINE"
    OFFLINE = "OFFLINE"
    DISABLED = "DISABLED"


class Device(BaseModel):
    __tablename__ = "devices"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    device_id = Column(String(64), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False)
    device_type = Column(String(64), default="ESP32_DEVKIT_V1_DHT22", nullable=False)
    section_id = Column(String(36), ForeignKey("sections.id", ondelete="SET NULL"), nullable=True, index=True)
    is_enabled = Column(Boolean, default=True, nullable=False)
    firmware_version = Column(String(32), default="1.0.0", nullable=False)
    last_seen_at = Column(DateTime, nullable=True)
    last_sequence = Column(Integer, default=0, nullable=False)
    total_readings_count = Column(Integer, default=0, nullable=False)

    company = relationship("Company", back_populates="devices")
    section = relationship("Section", back_populates="devices")
    telemetry_readings = relationship("TelemetryReading", back_populates="device", cascade="all, delete-orphan")
    sensor_modules = relationship("SensorModule", back_populates="device", cascade="all, delete-orphan")
    commands = relationship("DeviceCommand", back_populates="device", cascade="all, delete-orphan")
    availability_logs = relationship("DeviceAvailabilityLog", back_populates="device", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_devices_company_enabled", "company_id", "is_enabled"),
    )


class SensorModuleType(str, enum.Enum):
    TEMPERATURE = "TEMPERATURE"
    HUMIDITY = "HUMIDITY"
    LIGHT = "LIGHT"
    SOIL_MOISTURE = "SOIL_MOISTURE"
    SMOKE_GAS = "SMOKE_GAS"
    FLAME = "FLAME"


class SensorModule(BaseModel):
    __tablename__ = "sensor_modules"

    device_id = Column(String(36), ForeignKey("devices.id", ondelete="CASCADE"), nullable=False, index=True)
    module_type = Column(Enum(SensorModuleType), nullable=False)
    unit = Column(String(16), nullable=False)
    is_physical = Column(Boolean, default=True, nullable=False)

    device = relationship("Device", back_populates="sensor_modules")


class DeviceCommand(BaseModel):
    __tablename__ = "device_commands"

    device_id = Column(String(36), ForeignKey("devices.id", ondelete="CASCADE"), nullable=False, index=True)
    command_id = Column(String(64), unique=True, nullable=False, index=True)
    command_type = Column(String(64), nullable=False)
    command_payload = Column(String(1024), nullable=True)
    requested_by = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    execution_status = Column(String(32), default="PENDING", nullable=False) # PENDING, SENT, EXECUTED, REJECTED, FAILED
    response_message = Column(String(512), nullable=True)
    acknowledged_at = Column(DateTime, nullable=True)

    device = relationship("Device", back_populates="commands")
    user = relationship("User")


class DeviceAvailabilityLog(BaseModel):
    __tablename__ = "device_availability_logs"

    device_id = Column(String(36), ForeignKey("devices.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(32), nullable=False) # ONLINE, OFFLINE
    reason = Column(String(128), nullable=True) # e.g. NORMAL_HEARTBEAT, LWT_DISCONNECT, MANUAL
    timestamp = Column(DateTime, nullable=False)

    device = relationship("Device", back_populates="availability_logs")
