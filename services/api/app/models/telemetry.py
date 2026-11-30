import enum
from datetime import datetime
from sqlalchemy import Column, DateTime, Enum, Float, ForeignKey, Index, Integer, String
from sqlalchemy.orm import relationship
from app.models.base import BaseModel


class TelemetrySource(str, enum.Enum):
    PHYSICAL = "PHYSICAL"
    SIMULATED = "SIMULATED"


class TelemetryMetric(str, enum.Enum):
    TEMPERATURE = "TEMPERATURE"
    HUMIDITY = "HUMIDITY"
    LIGHT = "LIGHT"
    SOIL_MOISTURE = "SOIL_MOISTURE"
    SMOKE_GAS = "SMOKE_GAS"
    FLAME = "FLAME"


class TelemetryReading(BaseModel):
    __tablename__ = "telemetry_readings"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    farm_id = Column(String(36), ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    shed_id = Column(String(36), ForeignKey("sheds.id", ondelete="CASCADE"), nullable=False, index=True)
    section_id = Column(String(36), ForeignKey("sections.id", ondelete="CASCADE"), nullable=False, index=True)
    device_id = Column(String(36), ForeignKey("devices.id", ondelete="SET NULL"), nullable=True, index=True)

    metric = Column(Enum(TelemetryMetric), nullable=False, index=True)
    value = Column(Float, nullable=False)
    unit = Column(String(16), nullable=False)
    source = Column(Enum(TelemetrySource), nullable=False, index=True)
    sequence = Column(Integer, nullable=True)
    captured_at = Column(DateTime, nullable=True)
    received_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    device = relationship("Device", back_populates="telemetry_readings")
    farm = relationship("Farm")
    shed = relationship("Shed")
    section = relationship("Section")

    __table_args__ = (
        Index("ix_telemetry_section_metric_time", "section_id", "metric", "received_at"),
        Index("ix_telemetry_company_source_time", "company_id", "source", "received_at"),
        Index("ix_telemetry_device_seq", "device_id", "sequence"),
    )
