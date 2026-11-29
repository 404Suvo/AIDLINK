from datetime import date, datetime
from typing import List, Optional
from pydantic import BaseModel, Field
from app.models.inventory import (
    DispatchStatus,
    ItemCategory,
    LedgerTransactionType,
    VerificationStatus,
)


# ==================== ITEM & BATCH ====================
class InventoryBatchBase(BaseModel):
    batch_number: str
    expiry_date: Optional[date] = None
    supplier: Optional[str] = None


class InventoryBatchCreate(InventoryBatchBase):
    pass


class InventoryBatchResponse(InventoryBatchBase):
    id: str
    item_id: str
    created_at: datetime

    class Config:
        from_attributes = True


class InventoryItemBase(BaseModel):
    category: ItemCategory
    name: str
    unit: str
    reorder_threshold: float = 100.0
    description: Optional[str] = None
    is_active: bool = True


class InventoryItemCreate(InventoryItemBase):
    initial_stock: Optional[float] = 0.0


class InventoryItemUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[ItemCategory] = None
    unit: Optional[str] = None
    reorder_threshold: Optional[float] = None
    description: Optional[str] = None
    is_active: Optional[bool] = None


class InventoryItemResponse(InventoryItemBase):
    id: str
    company_id: str
    available_stock: float = 0.0
    created_at: datetime
    updated_at: datetime
    batches: List[InventoryBatchResponse] = []

    class Config:
        from_attributes = True


# ==================== DISPATCH ====================
class DispatchItemIn(BaseModel):
    item_id: str
    batch_id: Optional[str] = None
    dispatched_quantity: float = Field(..., gt=0.0)


class DispatchCreate(BaseModel):
    farm_id: str
    notes: Optional[str] = None
    items: List[DispatchItemIn]


class DispatchItemResponse(BaseModel):
    id: str
    item_id: str
    batch_id: Optional[str] = None
    dispatched_quantity: float

    class Config:
        from_attributes = True


class DispatchResponse(BaseModel):
    id: str
    company_id: str
    dispatch_number: str
    farm_id: str
    created_by_id: Optional[str] = None
    status: DispatchStatus
    dispatched_at: datetime
    notes: Optional[str] = None
    items: List[DispatchItemResponse] = []

    class Config:
        from_attributes = True


# ==================== RECEIPT ====================
class ReceiptItemIn(BaseModel):
    item_id: str
    batch_id: Optional[str] = None
    received_quantity: float = Field(..., ge=0.0)
    notes: Optional[str] = None


class FarmReceiptCreate(BaseModel):
    dispatch_id: str
    notes: Optional[str] = None
    items: List[ReceiptItemIn]


class ReceiptItemResponse(BaseModel):
    id: str
    item_id: str
    batch_id: Optional[str] = None
    dispatched_quantity: float
    received_quantity: float
    discrepancy_quantity: float
    notes: Optional[str] = None

    class Config:
        from_attributes = True


class FarmReceiptResponse(BaseModel):
    id: str
    company_id: str
    dispatch_id: str
    farm_id: str
    confirmed_by_id: Optional[str] = None
    received_at: datetime
    has_discrepancy: bool
    notes: Optional[str] = None
    items: List[ReceiptItemResponse] = []

    class Config:
        from_attributes = True


# ==================== CONSUMPTION ====================
class ConsumptionCreate(BaseModel):
    farm_id: str
    shed_id: str
    section_id: str
    flock_id: str
    item_id: str
    batch_id: Optional[str] = None
    quantity: float = Field(..., gt=0.0)
    unit: str
    consumption_date: Optional[date] = None


class ConsumptionResponse(BaseModel):
    id: str
    company_id: str
    farm_id: str
    shed_id: str
    section_id: str
    flock_id: str
    item_id: str
    batch_id: Optional[str] = None
    quantity: float
    unit: str
    consumption_date: date
    recorded_by_id: Optional[str] = None
    verification_status: VerificationStatus
    created_at: datetime

    class Config:
        from_attributes = True


# ==================== VERIFICATION ====================
class VerificationCreate(BaseModel):
    record_type: str  # "RECEIPT" or "CONSUMPTION"
    reference_id: str
    decision: str  # "APPROVED" or "REJECTED"
    notes: Optional[str] = None


class VerificationResponse(BaseModel):
    id: str
    company_id: str
    record_type: str
    reference_id: str
    verified_by_id: Optional[str] = None
    decision: str
    notes: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


# ==================== LEDGER ====================
class InventoryLedgerResponse(BaseModel):
    id: str
    company_id: str
    farm_id: Optional[str] = None
    item_id: str
    batch_id: Optional[str] = None
    transaction_type: LedgerTransactionType
    quantity_delta: float
    reference_id: Optional[str] = None
    actor_id: Optional[str] = None
    reason: str
    timestamp: datetime

    class Config:
        from_attributes = True
