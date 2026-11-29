from datetime import date, datetime
from typing import List, Optional
from pydantic import BaseModel
from app.models.hierarchy import EntityStatus, FlockStatus


# ==================== FLOCK ====================
class FlockBase(BaseModel):
    batch_identifier: str
    bird_count: int
    initial_count: int
    placement_date: Optional[date] = None
    status: FlockStatus = FlockStatus.ACTIVE
    notes: Optional[str] = None


class FlockCreate(FlockBase):
    section_id: str


class FlockUpdate(BaseModel):
    batch_identifier: Optional[str] = None
    bird_count: Optional[int] = None
    status: Optional[FlockStatus] = None
    notes: Optional[str] = None


class FlockResponse(FlockBase):
    id: str
    company_id: str
    section_id: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# ==================== SECTION ====================
class SectionBase(BaseModel):
    name: str
    status: EntityStatus = EntityStatus.ACTIVE


class SectionCreate(SectionBase):
    shed_id: str


class SectionUpdate(BaseModel):
    name: Optional[str] = None
    status: Optional[EntityStatus] = None


class SectionResponse(SectionBase):
    id: str
    company_id: str
    shed_id: str
    created_at: datetime
    updated_at: datetime
    flocks: List[FlockResponse] = []

    class Config:
        from_attributes = True


# ==================== SHED ====================
class ShedBase(BaseModel):
    name: str
    status: EntityStatus = EntityStatus.ACTIVE


class ShedCreate(ShedBase):
    farm_id: str


class ShedUpdate(BaseModel):
    name: Optional[str] = None
    status: Optional[EntityStatus] = None


class ShedResponse(ShedBase):
    id: str
    company_id: str
    farm_id: str
    created_at: datetime
    updated_at: datetime
    sections: List[SectionResponse] = []

    class Config:
        from_attributes = True


# ==================== FARM ====================
class FarmBase(BaseModel):
    name: str
    location: Optional[str] = None
    status: EntityStatus = EntityStatus.ACTIVE


class FarmCreate(FarmBase):
    pass


class FarmUpdate(BaseModel):
    name: Optional[str] = None
    location: Optional[str] = None
    status: Optional[EntityStatus] = None


class FarmResponse(FarmBase):
    id: str
    company_id: str
    created_at: datetime
    updated_at: datetime
    sheds: List[ShedResponse] = []

    class Config:
        from_attributes = True
