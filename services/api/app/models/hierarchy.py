import enum
from datetime import date
from sqlalchemy import Column, Date, Enum, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import relationship
from app.models.base import BaseModel


class EntityStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"
    MAINTENANCE = "MAINTENANCE"


class FlockStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    HARVESTED = "HARVESTED"
    QUARANTINED = "QUARANTINED"
    ARCHIVED = "ARCHIVED"


class Farm(BaseModel):
    __tablename__ = "farms"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    location = Column(String(255), nullable=True)
    status = Column(Enum(EntityStatus), default=EntityStatus.ACTIVE, nullable=False)

    company = relationship("Company", back_populates="farms")
    sheds = relationship("Shed", back_populates="farm", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_farms_company_name", "company_id", "name"),
    )


class Shed(BaseModel):
    __tablename__ = "sheds"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    farm_id = Column(String(36), ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    status = Column(Enum(EntityStatus), default=EntityStatus.ACTIVE, nullable=False)

    farm = relationship("Farm", back_populates="sheds")
    sections = relationship("Section", back_populates="shed", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_sheds_farm_name", "farm_id", "name"),
    )


class Section(BaseModel):
    __tablename__ = "sections"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    shed_id = Column(String(36), ForeignKey("sheds.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    status = Column(Enum(EntityStatus), default=EntityStatus.ACTIVE, nullable=False)

    shed = relationship("Shed", back_populates="sections")
    flocks = relationship("Flock", back_populates="section", cascade="all, delete-orphan")
    devices = relationship("Device", back_populates="section")

    __table_args__ = (
        Index("ix_sections_shed_name", "shed_id", "name"),
    )


class Flock(BaseModel):
    __tablename__ = "flocks"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    section_id = Column(String(36), ForeignKey("sections.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_identifier = Column(String(100), nullable=False, index=True)
    bird_count = Column(Integer, nullable=False)
    initial_count = Column(Integer, nullable=False)
    placement_date = Column(Date, default=date.today, nullable=False)
    status = Column(Enum(FlockStatus), default=FlockStatus.ACTIVE, nullable=False)
    notes = Column(Text, nullable=True)

    section = relationship("Section", back_populates="flocks")
    consumption_records = relationship("ConsumptionRecord", back_populates="flock", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_flocks_section_status", "section_id", "status"),
        Index("ix_flocks_company_batch", "company_id", "batch_identifier"),
    )
