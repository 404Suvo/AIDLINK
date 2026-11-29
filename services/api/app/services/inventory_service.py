import uuid
from datetime import datetime
from typing import List, Optional
from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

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


async def get_stock_balance(
    db: AsyncSession,
    company_id: str,
    item_id: str,
    farm_id: Optional[str] = None,
) -> float:
    """Calculates stock balance by aggregating signed deltas from immutable ledger."""
    stmt = (
        select(func.coalesce(func.sum(InventoryLedger.quantity_delta), 0.0))
        .where(
            InventoryLedger.company_id == company_id,
            InventoryLedger.item_id == item_id,
            InventoryLedger.farm_id == farm_id,
        )
    )
    result = await db.execute(stmt)
    return float(result.scalar_one())


async def process_dispatch(
    db: AsyncSession,
    company_id: str,
    farm_id: str,
    items: List[dict],
    created_by_id: str,
    notes: Optional[str] = None,
) -> Dispatch:
    now = datetime.utcnow()
    # 1. Verify company stock availability for all items
    for line in items:
        avail = await get_stock_balance(db, company_id, line["item_id"], farm_id=None)
        if avail < line["dispatched_quantity"]:
            stmt = select(InventoryItem.name).where(InventoryItem.id == line["item_id"])
            item_name = (await db.execute(stmt)).scalar_one_or_none() or line["item_id"]
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Insufficient company warehouse stock for {item_name}. Available: {avail}, requested: {line['dispatched_quantity']}",
            )

    # 2. Create dispatch record
    dispatch_num = f"DSP-{datetime.utcnow().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
    dispatch = Dispatch(
        company_id=company_id,
        dispatch_number=dispatch_num,
        farm_id=farm_id,
        created_by_id=created_by_id,
        status=DispatchStatus.DISPATCHED,
        dispatched_at=now,
        notes=notes,
    )
    db.add(dispatch)
    await db.flush()

    # 3. Create items and append debit ledger records
    for line in items:
        d_item = DispatchItem(
            dispatch_id=dispatch.id,
            item_id=line["item_id"],
            batch_id=line.get("batch_id"),
            dispatched_quantity=line["dispatched_quantity"],
        )
        db.add(d_item)

        ledger_entry = InventoryLedger(
            company_id=company_id,
            farm_id=None,  # Central warehouse debit
            item_id=line["item_id"],
            batch_id=line.get("batch_id"),
            transaction_type=LedgerTransactionType.DISPATCH_DEBIT,
            quantity_delta=-float(line["dispatched_quantity"]),
            reference_id=dispatch.id,
            actor_id=created_by_id,
            reason=f"Supply dispatch {dispatch_num} to Farm {farm_id}",
            timestamp=now,
        )
        db.add(ledger_entry)

    await db.commit()
    await db.refresh(dispatch)
    return dispatch


async def process_farm_receipt(
    db: AsyncSession,
    company_id: str,
    dispatch_id: str,
    farm_id: str,
    items: List[dict],
    confirmed_by_id: str,
    notes: Optional[str] = None,
) -> FarmReceipt:
    now = datetime.utcnow()
    # 1. Fetch dispatch
    stmt = select(Dispatch).where(Dispatch.id == dispatch_id, Dispatch.company_id == company_id)
    result = await db.execute(stmt)
    dispatch = result.scalar_one_or_none()
    if not dispatch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dispatch record not found")
    if dispatch.status in (DispatchStatus.RECEIVED, DispatchStatus.DISCREPANCY_REVIEW):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dispatch has already been received and confirmed.",
        )

    # 2. Fetch dispatched items
    d_items_stmt = select(DispatchItem).where(DispatchItem.dispatch_id == dispatch_id)
    d_items_res = await db.execute(d_items_stmt)
    d_items_map = {item.item_id: item.dispatched_quantity for item in d_items_res.scalars().all()}

    has_any_discrepancy = False
    receipt_lines = []

    for r_line in items:
        item_id = r_line["item_id"]
        dispatched_qty = d_items_map.get(item_id, 0.0)
        received_qty = float(r_line["received_quantity"])
        discrepancy = received_qty - dispatched_qty
        if discrepancy != 0.0:
            has_any_discrepancy = True

        receipt_lines.append({
            "item_id": item_id,
            "batch_id": r_line.get("batch_id"),
            "dispatched_quantity": dispatched_qty,
            "received_quantity": received_qty,
            "discrepancy_quantity": discrepancy,
            "notes": r_line.get("notes"),
        })

    # 3. Create Receipt
    receipt = FarmReceipt(
        company_id=company_id,
        dispatch_id=dispatch_id,
        farm_id=farm_id,
        confirmed_by_id=confirmed_by_id,
        received_at=now,
        has_discrepancy=has_any_discrepancy,
        notes=notes,
    )
    db.add(receipt)
    await db.flush()

    # 4. Insert Receipt Items and Credit Farm Inventory Ledger
    for rl in receipt_lines:
        r_item = ReceiptItem(
            receipt_id=receipt.id,
            item_id=rl["item_id"],
            batch_id=rl["batch_id"],
            dispatched_quantity=rl["dispatched_quantity"],
            received_quantity=rl["received_quantity"],
            discrepancy_quantity=rl["discrepancy_quantity"],
            notes=rl["notes"],
        )
        db.add(r_item)

        # Credit farm stock with actual received quantity
        if rl["received_quantity"] > 0:
            ledger_entry = InventoryLedger(
                company_id=company_id,
                farm_id=farm_id,
                item_id=rl["item_id"],
                batch_id=rl["batch_id"],
                transaction_type=LedgerTransactionType.RECEIPT_CREDIT,
                quantity_delta=rl["received_quantity"],
                reference_id=receipt.id,
                actor_id=confirmed_by_id,
                reason=f"Farm receipt confirmation for dispatch {dispatch.dispatch_number}",
                timestamp=now,
            )
            db.add(ledger_entry)

    # 5. Update dispatch status
    dispatch.status = DispatchStatus.DISCREPANCY_REVIEW if has_any_discrepancy else DispatchStatus.RECEIVED
    await db.commit()
    await db.refresh(receipt)
    return receipt


async def process_consumption(
    db: AsyncSession,
    company_id: str,
    farm_id: str,
    shed_id: str,
    section_id: str,
    flock_id: str,
    item_id: str,
    quantity: float,
    unit: str,
    consumption_date,
    recorded_by_id: str,
    batch_id: Optional[str] = None,
) -> ConsumptionRecord:
    now = datetime.utcnow()
    # 1. Check available farm stock
    farm_avail = await get_stock_balance(db, company_id, item_id, farm_id=farm_id)
    if farm_avail < quantity:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Insufficient farm stock. Available on farm: {farm_avail} {unit}, attempted consumption: {quantity} {unit}",
        )

    # 2. Create consumption record
    consumption = ConsumptionRecord(
        company_id=company_id,
        farm_id=farm_id,
        shed_id=shed_id,
        section_id=section_id,
        flock_id=flock_id,
        item_id=item_id,
        batch_id=batch_id,
        quantity=quantity,
        unit=unit,
        consumption_date=consumption_date,
        recorded_by_id=recorded_by_id,
        verification_status=VerificationStatus.PENDING,
    )
    db.add(consumption)
    await db.flush()

    # 3. Debit farm stock in ledger
    ledger_entry = InventoryLedger(
        company_id=company_id,
        farm_id=farm_id,
        item_id=item_id,
        batch_id=batch_id,
        transaction_type=LedgerTransactionType.CONSUMPTION_DEBIT,
        quantity_delta=-float(quantity),
        reference_id=consumption.id,
        actor_id=recorded_by_id,
        reason=f"Daily flock consumption for flock {flock_id}",
        timestamp=now,
    )
    db.add(ledger_entry)

    await db.commit()
    await db.refresh(consumption)
    return consumption
