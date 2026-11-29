from datetime import date, datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import enforce_tenant_boundary, get_current_user, get_db, require_roles
from app.models.identity import User, UserRole
from app.models.inventory import (
    ConsumptionRecord,
    Dispatch,
    DispatchItem,
    DispatchStatus,
    FarmReceipt,
    InventoryBatch,
    InventoryItem,
    InventoryLedger,
    LedgerTransactionType,
    ReceiptItem,
    VerificationRecord,
    VerificationStatus,
)
from app.schemas.inventory import (
    ConsumptionCreate,
    ConsumptionResponse,
    DispatchCreate,
    DispatchResponse,
    FarmReceiptCreate,
    FarmReceiptResponse,
    InventoryBatchCreate,
    InventoryBatchResponse,
    InventoryItemCreate,
    InventoryItemResponse,
    InventoryItemUpdate,
    InventoryLedgerResponse,
    VerificationCreate,
    VerificationResponse,
)
from app.services.inventory_service import (
    get_stock_balance,
    process_consumption,
    process_dispatch,
    process_farm_receipt,
)

router = APIRouter()


# ==================== ITEMS & BATCHES ====================
@router.get("/items", response_model=List[InventoryItemResponse])
async def list_inventory_items(
    farm_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(InventoryItem)
        .options(selectinload(InventoryItem.batches))
        .where(InventoryItem.company_id == current_user.company_id)
        .order_by(InventoryItem.name)
    )
    items = (await db.execute(stmt)).scalars().all()

    response = []
    for it in items:
        # Calculate available stock for this item in central warehouse (farm_id=None) or specific farm
        stock = await get_stock_balance(db, current_user.company_id, it.id, farm_id=farm_id)
        it_dict = {
            "id": it.id,
            "company_id": it.company_id,
            "category": it.category,
            "name": it.name,
            "unit": it.unit,
            "reorder_threshold": it.reorder_threshold,
            "description": it.description,
            "is_active": it.is_active,
            "available_stock": stock,
            "created_at": it.created_at,
            "updated_at": it.updated_at,
            "batches": it.batches,
        }
        response.append(InventoryItemResponse(**it_dict))
    return response


@router.post("/items", response_model=InventoryItemResponse, status_code=status.HTTP_201_CREATED)
async def create_inventory_item(
    item_in: InventoryItemCreate,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    item = InventoryItem(
        company_id=current_user.company_id,
        category=item_in.category,
        name=item_in.name,
        unit=item_in.unit,
        reorder_threshold=item_in.reorder_threshold,
        description=item_in.description,
        is_active=item_in.is_active,
    )
    db.add(item)
    await db.flush()

    # If initial stock is specified, record it in immutable ledger
    if item_in.initial_stock and item_in.initial_stock > 0:
        ledger_entry = InventoryLedger(
            company_id=current_user.company_id,
            farm_id=None,
            item_id=item.id,
            batch_id=None,
            transaction_type=LedgerTransactionType.INITIAL_STOCK,
            quantity_delta=float(item_in.initial_stock),
            reference_id=item.id,
            actor_id=current_user.id,
            reason="Initial item creation stock allocation",
            timestamp=datetime.utcnow(),
        )
        db.add(ledger_entry)

    await db.commit()
    await db.refresh(item)

    stmt = select(InventoryItem).where(InventoryItem.id == item.id).options(selectinload(InventoryItem.batches))
    refreshed = (await db.execute(stmt)).scalar_one()
    stock = await get_stock_balance(db, current_user.company_id, refreshed.id, farm_id=None)

    return InventoryItemResponse(
        id=refreshed.id,
        company_id=refreshed.company_id,
        category=refreshed.category,
        name=refreshed.name,
        unit=refreshed.unit,
        reorder_threshold=refreshed.reorder_threshold,
        description=refreshed.description,
        is_active=refreshed.is_active,
        available_stock=stock,
        created_at=refreshed.created_at,
        updated_at=refreshed.updated_at,
        batches=refreshed.batches,
    )


@router.post("/items/{item_id}/batches", response_model=InventoryBatchResponse, status_code=status.HTTP_201_CREATED)
async def create_item_batch(
    item_id: str,
    batch_in: InventoryBatchCreate,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(InventoryItem).where(InventoryItem.id == item_id)
    item = (await db.execute(stmt)).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inventory item not found")
    enforce_tenant_boundary(current_user, item.company_id)

    batch = InventoryBatch(
        item_id=item.id,
        batch_number=batch_in.batch_number,
        expiry_date=batch_in.expiry_date,
        supplier=batch_in.supplier,
    )
    db.add(batch)
    await db.commit()
    await db.refresh(batch)
    return batch


# ==================== DISPATCHES ====================
@router.get("/dispatches", response_model=List[DispatchResponse])
async def list_dispatches(
    farm_id: Optional[str] = None,
    status_filter: Optional[DispatchStatus] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Dispatch)
        .options(selectinload(Dispatch.items))
        .where(Dispatch.company_id == current_user.company_id)
        .order_by(desc(Dispatch.dispatched_at))
    )
    if farm_id:
        stmt = stmt.where(Dispatch.farm_id == farm_id)
    if status_filter:
        stmt = stmt.where(Dispatch.status == status_filter)

    result = await db.execute(stmt)
    return result.scalars().all()


@router.post("/dispatches", response_model=DispatchResponse, status_code=status.HTTP_201_CREATED)
async def create_supply_dispatch(
    dispatch_in: DispatchCreate,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.COMPANY_STAFF])),
    db: AsyncSession = Depends(get_db),
):
    items_data = [item.model_dump() for item in dispatch_in.items]
    dispatch = await process_dispatch(
        db=db,
        company_id=current_user.company_id,
        farm_id=dispatch_in.farm_id,
        items=items_data,
        created_by_id=current_user.id,
        notes=dispatch_in.notes,
    )

    stmt = select(Dispatch).where(Dispatch.id == dispatch.id).options(selectinload(Dispatch.items))
    return (await db.execute(stmt)).scalar_one()


# ==================== FARM RECEIPTS ====================
@router.post("/receipts", response_model=FarmReceiptResponse, status_code=status.HTTP_201_CREATED)
async def confirm_dispatch_receipt(
    receipt_in: FarmReceiptCreate,
    current_user: User = Depends(require_roles([UserRole.FARMER, UserRole.COMPANY_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    # Fetch dispatch to resolve farm_id
    d_stmt = select(Dispatch).where(Dispatch.id == receipt_in.dispatch_id)
    dispatch = (await db.execute(d_stmt)).scalar_one_or_none()
    if not dispatch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dispatch not found")
    enforce_tenant_boundary(current_user, dispatch.company_id)

    items_data = [item.model_dump() for item in receipt_in.items]
    receipt = await process_farm_receipt(
        db=db,
        company_id=current_user.company_id,
        dispatch_id=dispatch.id,
        farm_id=dispatch.farm_id,
        items=items_data,
        confirmed_by_id=current_user.id,
        notes=receipt_in.notes,
    )

    stmt = select(FarmReceipt).where(FarmReceipt.id == receipt.id).options(selectinload(FarmReceipt.items))
    return (await db.execute(stmt)).scalar_one()


# ==================== CONSUMPTION ====================
@router.get("/consumption", response_model=List[ConsumptionResponse])
async def list_consumptions(
    farm_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(ConsumptionRecord)
        .where(ConsumptionRecord.company_id == current_user.company_id)
        .order_by(desc(ConsumptionRecord.created_at))
    )
    if farm_id:
        stmt = stmt.where(ConsumptionRecord.farm_id == farm_id)

    result = await db.execute(stmt)
    return result.scalars().all()


@router.post("/consumption", response_model=ConsumptionResponse, status_code=status.HTTP_201_CREATED)
async def record_daily_consumption(
    consumption_in: ConsumptionCreate,
    current_user: User = Depends(require_roles([UserRole.FARMER, UserRole.COMPANY_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    consumption = await process_consumption(
        db=db,
        company_id=current_user.company_id,
        farm_id=consumption_in.farm_id,
        shed_id=consumption_in.shed_id,
        section_id=consumption_in.section_id,
        flock_id=consumption_in.flock_id,
        item_id=consumption_in.item_id,
        quantity=consumption_in.quantity,
        unit=consumption_in.unit,
        consumption_date=consumption_in.consumption_date or date.today(),
        recorded_by_id=current_user.id,
        batch_id=consumption_in.batch_id,
    )
    return consumption


# ==================== VERIFICATION ====================
@router.post("/verification", response_model=VerificationResponse, status_code=status.HTTP_201_CREATED)
async def verify_inventory_record(
    verification_in: VerificationCreate,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.COMPANY_STAFF])),
    db: AsyncSession = Depends(get_db),
):
    ver = VerificationRecord(
        company_id=current_user.company_id,
        record_type=verification_in.record_type,
        reference_id=verification_in.reference_id,
        verified_by_id=current_user.id,
        decision=verification_in.decision,
        notes=verification_in.notes,
    )
    db.add(ver)

    # If verifying consumption record, update its status
    if verification_in.record_type == "CONSUMPTION":
        stmt = select(ConsumptionRecord).where(ConsumptionRecord.id == verification_in.reference_id)
        c_rec = (await db.execute(stmt)).scalar_one_or_none()
        if c_rec:
            c_rec.verification_status = (
                VerificationStatus.VERIFIED if verification_in.decision == "APPROVED" else VerificationStatus.REJECTED
            )

    await db.commit()
    await db.refresh(ver)
    return ver


# ==================== LEDGER & DISCREPANCIES ====================
@router.get("/ledger", response_model=List[InventoryLedgerResponse])
async def get_inventory_ledger(
    item_id: Optional[str] = None,
    farm_id: Optional[str] = None,
    limit: int = Query(100, ge=1, le=500),
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.COMPANY_STAFF, UserRole.SUPER_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(InventoryLedger)
        .where(InventoryLedger.company_id == current_user.company_id)
        .order_by(desc(InventoryLedger.timestamp))
        .limit(limit)
    )
    if item_id:
        stmt = stmt.where(InventoryLedger.item_id == item_id)
    if farm_id:
        stmt = stmt.where(InventoryLedger.farm_id == farm_id)

    result = await db.execute(stmt)
    return result.scalars().all()


@router.get("/discrepancies")
async def list_inventory_discrepancies(
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.COMPANY_STAFF])),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(ReceiptItem)
        .join(FarmReceipt, ReceiptItem.receipt_id == FarmReceipt.id)
        .where(
            FarmReceipt.company_id == current_user.company_id,
            ReceiptItem.discrepancy_quantity != 0.0,
        )
        .options(selectinload(ReceiptItem.item), selectinload(ReceiptItem.receipt))
        .order_by(desc(ReceiptItem.created_at))
    )
    result = await db.execute(stmt)
    items = result.scalars().all()

    return [
        {
            "id": it.id,
            "receipt_id": it.receipt_id,
            "dispatch_id": it.receipt.dispatch_id,
            "farm_id": it.receipt.farm_id,
            "item_name": it.item.name,
            "unit": it.item.unit,
            "dispatched_quantity": it.dispatched_quantity,
            "received_quantity": it.received_quantity,
            "discrepancy_quantity": it.discrepancy_quantity,
            "notes": it.notes,
            "recorded_at": it.receipt.received_at,
        }
        for it in items
    ]
