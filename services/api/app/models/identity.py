import enum
from sqlalchemy import Boolean, Column, Enum, ForeignKey, Index, String, Text
from sqlalchemy.orm import relationship
from app.models.base import BaseModel


class CompanyStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    PENDING = "PENDING"
    SUSPENDED = "SUSPENDED"


class UserRole(str, enum.Enum):
    SUPER_ADMIN = "SUPER_ADMIN"
    COMPANY_ADMIN = "COMPANY_ADMIN"
    COMPANY_STAFF = "COMPANY_STAFF"
    FARMER = "FARMER"


class Company(BaseModel):
    __tablename__ = "companies"

    name = Column(String(120), unique=True, nullable=False, index=True)
    status = Column(Enum(CompanyStatus), default=CompanyStatus.ACTIVE, nullable=False)
    contact_email = Column(String(120), nullable=True)
    phone = Column(String(50), nullable=True)
    address = Column(String(255), nullable=True)

    users = relationship("User", back_populates="company", cascade="all, delete-orphan")
    farms = relationship("Farm", back_populates="company", cascade="all, delete-orphan")
    devices = relationship("Device", back_populates="company", cascade="all, delete-orphan")
    threshold_configs = relationship("ThresholdConfig", back_populates="company", cascade="all, delete-orphan")
    alerts = relationship("Alert", back_populates="company", cascade="all, delete-orphan")
    inventory_items = relationship("InventoryItem", back_populates="company", cascade="all, delete-orphan")


class User(BaseModel):
    __tablename__ = "users"

    email = Column(String(120), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(120), nullable=False)
    role = Column(Enum(UserRole), nullable=False, default=UserRole.FARMER)
    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=True, index=True)
    is_active = Column(Boolean, default=True, nullable=False)

    company = relationship("Company", back_populates="users")
    assignments = relationship("UserAssignment", back_populates="user", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_users_company_role", "company_id", "role"),
    )


class UserAssignment(BaseModel):
    __tablename__ = "user_assignments"

    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    farm_id = Column(String(36), ForeignKey("farms.id", ondelete="CASCADE"), nullable=True, index=True)
    section_id = Column(String(36), ForeignKey("sections.id", ondelete="CASCADE"), nullable=True, index=True)

    user = relationship("User", back_populates="assignments")
    farm = relationship("Farm")
    section = relationship("Section")


class AuditLog(BaseModel):
    __tablename__ = "audit_logs"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="SET NULL"), nullable=True, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    action = Column(String(100), nullable=False, index=True)
    resource_type = Column(String(100), nullable=False, index=True)
    resource_id = Column(String(100), nullable=True)
    details = Column(Text, nullable=True)
    ip_address = Column(String(50), nullable=True)

    company = relationship("Company")
    user = relationship("User")

    __table_args__ = (
        Index("ix_audit_logs_company_action", "company_id", "action"),
        Index("ix_audit_logs_created_at", "created_at"),
    )
