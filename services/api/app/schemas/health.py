from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict

from app.models.health import HealthCaseSeverity, HealthCaseStatus, HealthMessageSender


class HealthMessageCreate(BaseModel):
    message_text: str
    image_data: Optional[str] = None  # Base64 data URI (e.g. data:image/jpeg;base64,...)
    symptoms: Optional[List[str]] = None
    language: Optional[str] = "en"  # "en", "hi", "bn"


class HealthMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_id: str
    sender_type: HealthMessageSender
    message_text: str
    image_data: Optional[str] = None
    structured_data: Optional[Dict[str, Any]] = None
    created_at: datetime


class HealthReportResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_id: str
    report_number: str
    summary: str
    suspected_diseases: List[Dict[str, Any]]
    clinical_observations: List[str]
    differential_diagnoses: List[str]
    immediate_actions: List[str]
    affordable_treatments: List[Dict[str, Any]]
    antibiotic_stewardship_warning: str
    veterinary_referral_criteria: str
    estimated_risk_level: str
    created_at: datetime


class HealthCaseCreate(BaseModel):
    title: str
    farm_id: Optional[str] = None
    flock_id: Optional[str] = None
    initial_message: Optional[str] = None
    image_data: Optional[str] = None
    symptoms: Optional[List[str]] = None
    language: Optional[str] = "en"  # "en", "hi", "bn"


class HealthCaseSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_number: str
    company_id: str
    farm_id: Optional[str] = None
    flock_id: Optional[str] = None
    title: str
    status: HealthCaseStatus
    severity: HealthCaseSeverity
    primary_diagnosis: Optional[str] = None
    confidence_score: Optional[float] = None
    symptoms_summary: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class HealthCaseDetailResponse(HealthCaseSummaryResponse):
    messages: List[HealthMessageResponse] = []
    report: Optional[HealthReportResponse] = None
