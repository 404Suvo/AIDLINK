import enum
from datetime import datetime
from sqlalchemy import Boolean, Column, DateTime, Enum, Float, ForeignKey, Index, String, Text
from sqlalchemy.orm import relationship
from app.models.base import BaseModel
from app.models.telemetry import TelemetryMetric, TelemetrySource


class AlertSeverity(str, enum.Enum):
    NORMAL = "NORMAL"
    WARNING = "WARNING"
    CRITICAL = "CRITICAL"


class AlertStatus(str, enum.Enum):
    OPEN = "OPEN"
    ACKNOWLEDGED = "ACKNOWLEDGED"
    RESOLVED = "RESOLVED"


class AlertEventType(str, enum.Enum):
    TRIGGERED = "TRIGGERED"
    ESCALATED = "ESCALATED"
    DE_ESCALATED = "DE_ESCALATED"
    NORMALIZED_CONDITION = "NORMALIZED_CONDITION"
    ACKNOWLEDGED = "ACKNOWLEDGED"
    RESOLVED = "RESOLVED"


class ThresholdConfig(BaseModel):
    __tablename__ = "threshold_configs"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    metric = Column(Enum(TelemetryMetric), nullable=False)
    critical_min = Column(Float, nullable=False)
    warning_min = Column(Float, nullable=False)
    warning_max = Column(Float, nullable=False)
    critical_max = Column(Float, nullable=False)
    unit = Column(String(16), nullable=False)
    is_enabled = Column(Boolean, default=True, nullable=False)
    is_demo_value = Column(Boolean, default=True, nullable=False)

    company = relationship("Company", back_populates="threshold_configs")

    __table_args__ = (
        Index("ix_thresholds_company_metric", "company_id", "metric", unique=True),
    )


class Alert(BaseModel):
    __tablename__ = "alerts"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    farm_id = Column(String(36), ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    shed_id = Column(String(36), ForeignKey("sheds.id", ondelete="CASCADE"), nullable=False, index=True)
    section_id = Column(String(36), ForeignKey("sections.id", ondelete="CASCADE"), nullable=False, index=True)

    metric = Column(Enum(TelemetryMetric), nullable=False, index=True)
    source = Column(Enum(TelemetrySource), nullable=False, index=True)
    severity = Column(Enum(AlertSeverity), nullable=False, index=True)
    status = Column(Enum(AlertStatus), default=AlertStatus.OPEN, nullable=False, index=True)

    trigger_value = Column(Float, nullable=False)
    current_value = Column(Float, nullable=False)
    unit = Column(String(16), nullable=False)

    triggered_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    last_triggered_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    acknowledged_at = Column(DateTime, nullable=True)
    acknowledged_by_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    resolved_at = Column(DateTime, nullable=True)
    resolved_by_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    company = relationship("Company", back_populates="alerts")
    farm = relationship("Farm")
    shed = relationship("Shed")
    section = relationship("Section")
    acknowledged_by = relationship("User", foreign_keys=[acknowledged_by_id])
    resolved_by = relationship("User", foreign_keys=[resolved_by_id])
    events = relationship("AlertEvent", back_populates="alert", cascade="all, delete-orphan", order_by="AlertEvent.timestamp.desc()")

    __table_args__ = (
        Index("ix_alerts_company_status_sev", "company_id", "status", "severity"),
        Index("ix_alerts_section_metric_open", "section_id", "metric", "status"),
    )


class AlertEvent(BaseModel):
    __tablename__ = "alert_events"

    alert_id = Column(String(36), ForeignKey("alerts.id", ondelete="CASCADE"), nullable=False, index=True)
    event_type = Column(Enum(AlertEventType), nullable=False)
    severity = Column(Enum(AlertSeverity), nullable=False)
    actor_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    details = Column(Text, nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    alert = relationship("Alert", back_populates="events")
    actor = relationship("User")
