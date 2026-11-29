import enum
from datetime import date, datetime
from sqlalchemy import Boolean, Column, Date, DateTime, Enum, Float, ForeignKey, Index, String, Text
from sqlalchemy.orm import relationship
from app.models.base import BaseModel


class ItemCategory(str, enum.Enum):
    FEED = "FEED"
    MEDICINE = "MEDICINE"


class DispatchStatus(str, enum.Enum):
    DRAFT = "DRAFT"
    DISPATCHED = "DISPATCHED"
    PARTIALLY_RECEIVED = "PARTIALLY_RECEIVED"
    RECEIVED = "RECEIVED"
    DISCREPANCY_REVIEW = "DISCREPANCY_REVIEW"


class VerificationStatus(str, enum.Enum):
    PENDING = "PENDING"
    VERIFIED = "VERIFIED"
    REJECTED = "REJECTED"


class LedgerTransactionType(str, enum.Enum):
    INITIAL_STOCK = "INITIAL_STOCK"
    DISPATCH_DEBIT = "DISPATCH_DEBIT"
    DISPATCH_IN_TRANSIT = "DISPATCH_IN_TRANSIT"
    RECEIPT_CREDIT = "RECEIPT_CREDIT"
    CONSUMPTION_DEBIT = "CONSUMPTION_DEBIT"
    ADJUSTMENT = "ADJUSTMENT"


class InventoryItem(BaseModel):
    __tablename__ = "inventory_items"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    category = Column(Enum(ItemCategory), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    unit = Column(String(20), nullable=False)
    reorder_threshold = Column(Float, default=100.0, nullable=False)
    description = Column(String(255), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)

    company = relationship("Company", back_populates="inventory_items")
    batches = relationship("InventoryBatch", back_populates="item", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_items_company_category", "company_id", "category"),
        Index("ix_items_company_name", "company_id", "name"),
    )


class InventoryBatch(BaseModel):
    __tablename__ = "inventory_batches"

    item_id = Column(String(36), ForeignKey("inventory_items.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_number = Column(String(64), nullable=False, index=True)
    expiry_date = Column(Date, nullable=True)
    supplier = Column(String(120), nullable=True)

    item = relationship("InventoryItem", back_populates="batches")


class Dispatch(BaseModel):
    __tablename__ = "dispatches"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    dispatch_number = Column(String(64), unique=True, nullable=False, index=True)
    farm_id = Column(String(36), ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    created_by_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    status = Column(Enum(DispatchStatus), default=DispatchStatus.DISPATCHED, nullable=False, index=True)
    dispatched_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    notes = Column(Text, nullable=True)

    farm = relationship("Farm")
    created_by = relationship("User")
    items = relationship("DispatchItem", back_populates="dispatch", cascade="all, delete-orphan")
    receipt = relationship("FarmReceipt", back_populates="dispatch", uselist=False, cascade="all, delete-orphan")


class DispatchItem(BaseModel):
    __tablename__ = "dispatch_items"

    dispatch_id = Column(String(36), ForeignKey("dispatches.id", ondelete="CASCADE"), nullable=False, index=True)
    item_id = Column(String(36), ForeignKey("inventory_items.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_id = Column(String(36), ForeignKey("inventory_batches.id", ondelete="SET NULL"), nullable=True)
    dispatched_quantity = Column(Float, nullable=False)

    dispatch = relationship("Dispatch", back_populates="items")
    item = relationship("InventoryItem")
    batch = relationship("InventoryBatch")


class FarmReceipt(BaseModel):
    __tablename__ = "farm_receipts"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    dispatch_id = Column(String(36), ForeignKey("dispatches.id", ondelete="CASCADE"), unique=True, nullable=False)
    farm_id = Column(String(36), ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    confirmed_by_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    received_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    has_discrepancy = Column(Boolean, default=False, nullable=False)
    notes = Column(Text, nullable=True)

    dispatch = relationship("Dispatch", back_populates="receipt")
    farm = relationship("Farm")
    confirmed_by = relationship("User")
    items = relationship("ReceiptItem", back_populates="receipt", cascade="all, delete-orphan")


class ReceiptItem(BaseModel):
    __tablename__ = "receipt_items"

    receipt_id = Column(String(36), ForeignKey("farm_receipts.id", ondelete="CASCADE"), nullable=False, index=True)
    item_id = Column(String(36), ForeignKey("inventory_items.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_id = Column(String(36), ForeignKey("inventory_batches.id", ondelete="SET NULL"), nullable=True)
    dispatched_quantity = Column(Float, nullable=False)
    received_quantity = Column(Float, nullable=False)
    discrepancy_quantity = Column(Float, default=0.0, nullable=False)
    notes = Column(Text, nullable=True)

    receipt = relationship("FarmReceipt", back_populates="items")
    item = relationship("InventoryItem")
    batch = relationship("InventoryBatch")


class ConsumptionRecord(BaseModel):
    __tablename__ = "consumption_records"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    farm_id = Column(String(36), ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    shed_id = Column(String(36), ForeignKey("sheds.id", ondelete="CASCADE"), nullable=False, index=True)
    section_id = Column(String(36), ForeignKey("sections.id", ondelete="CASCADE"), nullable=False, index=True)
    flock_id = Column(String(36), ForeignKey("flocks.id", ondelete="CASCADE"), nullable=False, index=True)

    item_id = Column(String(36), ForeignKey("inventory_items.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_id = Column(String(36), ForeignKey("inventory_batches.id", ondelete="SET NULL"), nullable=True)
    quantity = Column(Float, nullable=False)
    unit = Column(String(20), nullable=False)
    consumption_date = Column(Date, default=date.today, nullable=False)
    recorded_by_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    verification_status = Column(Enum(VerificationStatus), default=VerificationStatus.PENDING, nullable=False)

    flock = relationship("Flock", back_populates="consumption_records")
    item = relationship("InventoryItem")
    batch = relationship("InventoryBatch")
    recorded_by = relationship("User")


class VerificationRecord(BaseModel):
    __tablename__ = "verification_records"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    record_type = Column(String(32), nullable=False)  # "RECEIPT" or "CONSUMPTION"
    reference_id = Column(String(36), nullable=False, index=True)
    verified_by_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    decision = Column(String(16), nullable=False)  # "APPROVED" or "REJECTED"
    notes = Column(Text, nullable=True)

    verified_by = relationship("User")


class InventoryLedger(BaseModel):
    __tablename__ = "inventory_ledger"

    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    farm_id = Column(String(36), ForeignKey("farms.id", ondelete="CASCADE"), nullable=True, index=True)  # NULL = Company Central
    item_id = Column(String(36), ForeignKey("inventory_items.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_id = Column(String(36), ForeignKey("inventory_batches.id", ondelete="SET NULL"), nullable=True)

    transaction_type = Column(Enum(LedgerTransactionType), nullable=False, index=True)
    quantity_delta = Column(Float, nullable=False)
    reference_id = Column(String(64), nullable=True)
    actor_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reason = Column(String(255), nullable=False)
    timestamp = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    item = relationship("InventoryItem")
    batch = relationship("InventoryBatch")
    farm = relationship("Farm")
    actor = relationship("User")

    __table_args__ = (
        Index("ix_ledger_company_item_farm", "company_id", "item_id", "farm_id"),
    )
