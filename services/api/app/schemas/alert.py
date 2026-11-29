from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, model_validator
from app.models.alert import AlertEventType, AlertSeverity, AlertStatus
from app.models.telemetry import TelemetryMetric, TelemetrySource


class ThresholdConfigBase(BaseModel):
    metric: TelemetryMetric
    critical_min: float
    warning_min: float
    warning_max: float
    critical_max: float
    unit: str
    is_enabled: bool = True
    is_demo_value: bool = True

    @model_validator(mode="after")
    def validate_threshold_order(self):
        if not (self.critical_min < self.warning_min < self.warning_max < self.critical_max):
            raise ValueError(
                f"Threshold boundaries must satisfy: critical_min ({self.critical_min}) < "
                f"warning_min ({self.warning_min}) < warning_max ({self.warning_max}) < "
                f"critical_max ({self.critical_max})"
            )
        return self


class ThresholdConfigCreate(ThresholdConfigBase):
    pass


class ThresholdConfigUpdate(BaseModel):
    critical_min: Optional[float] = None
    warning_min: Optional[float] = None
    warning_max: Optional[float] = None
    critical_max: Optional[float] = None
    unit: Optional[str] = None
    is_enabled: Optional[bool] = None
    is_demo_value: Optional[bool] = None


class ThresholdConfigResponse(ThresholdConfigBase):
    id: str
    company_id: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class AlertEventResponse(BaseModel):
    id: str
    alert_id: str
    event_type: AlertEventType
    severity: AlertSeverity
    actor_id: Optional[str] = None
    details: Optional[str] = None
    timestamp: datetime

    class Config:
        from_attributes = True


class AlertResponse(BaseModel):
    id: str
    company_id: str
    farm_id: str
    shed_id: str
    section_id: str
    metric: TelemetryMetric
    source: TelemetrySource
    severity: AlertSeverity
    status: AlertStatus
    trigger_value: float
    current_value: float
    unit: str
    triggered_at: datetime
    last_triggered_at: datetime
    acknowledged_at: Optional[datetime] = None
    acknowledged_by_id: Optional[str] = None
    resolved_at: Optional[datetime] = None
    resolved_by_id: Optional[str] = None
    events: List[AlertEventResponse] = []

    class Config:
        from_attributes = True


class AlertActionRequest(BaseModel):
    notes: Optional[str] = None
