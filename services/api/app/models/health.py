import enum
import uuid
from datetime import datetime
from sqlalchemy import (
    Column,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.models.base import BaseModel


class HealthCaseStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    REPORT_GENERATED = "REPORT_GENERATED"
    RESOLVED = "RESOLVED"
    REFERRED_TO_VET = "REFERRED_TO_VET"


class HealthCaseSeverity(str, enum.Enum):
    LOW = "LOW"
    MODERATE = "MODERATE"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class HealthMessageSender(str, enum.Enum):
    FARMER = "FARMER"
    ASSISTANT = "ASSISTANT"
    SYSTEM = "SYSTEM"


class HealthCase(BaseModel):
    __tablename__ = "health_cases"

    case_number = Column(String(32), unique=True, index=True, nullable=False)
    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    farm_id = Column(String(36), ForeignKey("farms.id", ondelete="SET NULL"), nullable=True, index=True)
    flock_id = Column(String(36), ForeignKey("flocks.id", ondelete="SET NULL"), nullable=True, index=True)
    created_by_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    title = Column(String(255), nullable=False)
    status = Column(Enum(HealthCaseStatus), default=HealthCaseStatus.ACTIVE, nullable=False)
    severity = Column(Enum(HealthCaseSeverity), default=HealthCaseSeverity.MODERATE, nullable=False)

    primary_diagnosis = Column(String(255), nullable=True)
    confidence_score = Column(Float, nullable=True)
    symptoms_summary = Column(Text, nullable=True)

    # Relationships
    company = relationship("Company")
    farm = relationship("Farm")
    flock = relationship("Flock")
    creator = relationship("User")
    messages = relationship(
        "HealthMessage",
        back_populates="case",
        cascade="all, delete-orphan",
        order_by="HealthMessage.created_at",
    )
    report = relationship(
        "HealthReport",
        back_populates="case",
        uselist=False,
        cascade="all, delete-orphan",
    )


class HealthMessage(BaseModel):
    __tablename__ = "health_messages"

    case_id = Column(String(36), ForeignKey("health_cases.id", ondelete="CASCADE"), nullable=False, index=True)
    sender_type = Column(Enum(HealthMessageSender), nullable=False)
    message_text = Column(Text, nullable=False)
    image_data = Column(Text, nullable=True)  # Base64 data URI or image URL
    structured_data = Column(JSON, nullable=True)

    # Relationships
    case = relationship("HealthCase", back_populates="messages")


class HealthReport(BaseModel):
    __tablename__ = "health_reports"

    case_id = Column(String(36), ForeignKey("health_cases.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    report_number = Column(String(32), unique=True, index=True, nullable=False)
    summary = Column(Text, nullable=False)

    suspected_diseases = Column(JSON, nullable=False)  # List of disease objects
    clinical_observations = Column(JSON, nullable=False)  # List of visual & symptom observations
    differential_diagnoses = Column(JSON, nullable=False)  # List of strings/objects
    immediate_actions = Column(JSON, nullable=False)  # Step-by-step biosecurity actions
    affordable_treatments = Column(JSON, nullable=False)  # Low cost & supportive remedies
    antibiotic_stewardship_warning = Column(Text, nullable=False)
    veterinary_referral_criteria = Column(Text, nullable=False)
    estimated_risk_level = Column(String(32), nullable=False, default="MODERATE")

    # Relationships
    case = relationship("HealthCase", back_populates="report")
