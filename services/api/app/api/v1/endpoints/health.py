import uuid
from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import check_farm_scope_access, enforce_tenant_boundary, get_current_user, get_db
from app.models.identity import User, UserRole
from app.models.hierarchy import Farm, Flock
from app.models.health import (
    HealthCase,
    HealthCaseSeverity,
    HealthCaseStatus,
    HealthMessage,
    HealthMessageSender,
    HealthReport,
)
from app.schemas.health import (
    HealthCaseCreate,
    HealthCaseDetailResponse,
    HealthCaseSummaryResponse,
    HealthMessageCreate,
    HealthMessageResponse,
    HealthReportResponse,
)
from app.services.gemini_health_service import gemini_health_service

router = APIRouter()


async def _build_case_detail_response(db: AsyncSession, case_id: str) -> HealthCaseDetailResponse:
    stmt = select(HealthCase).where(HealthCase.id == case_id)
    case_obj = (await db.execute(stmt)).scalar_one()

    messages_stmt = (
        select(HealthMessage)
        .where(HealthMessage.case_id == case_id)
        .order_by(HealthMessage.created_at)
    )
    all_msgs = (await db.execute(messages_stmt)).scalars().all()

    report_stmt = select(HealthReport).where(HealthReport.case_id == case_id)
    rep = (await db.execute(report_stmt)).scalar_one_or_none()

    return HealthCaseDetailResponse(
        id=case_obj.id,
        case_number=case_obj.case_number,
        company_id=case_obj.company_id,
        farm_id=case_obj.farm_id,
        flock_id=case_obj.flock_id,
        title=case_obj.title,
        status=case_obj.status,
        severity=case_obj.severity,
        primary_diagnosis=case_obj.primary_diagnosis,
        confidence_score=case_obj.confidence_score,
        symptoms_summary=case_obj.symptoms_summary,
        created_at=case_obj.created_at,
        updated_at=case_obj.updated_at,
        messages=all_msgs,
        report=rep,
    )


@router.get("/cases", response_model=List[HealthCaseSummaryResponse])
async def list_health_cases(
    status_filter: Optional[HealthCaseStatus] = Query(None, alias="status"),
    severity_filter: Optional[HealthCaseSeverity] = Query(None, alias="severity"),
    farm_id: Optional[str] = None,
    flock_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(HealthCase).order_by(desc(HealthCase.created_at))
    if current_user.role != UserRole.SUPER_ADMIN:
        stmt = stmt.where(HealthCase.company_id == current_user.company_id)

    if status_filter:
        stmt = stmt.where(HealthCase.status == status_filter)
    if severity_filter:
        stmt = stmt.where(HealthCase.severity == severity_filter)
    if farm_id:
        stmt = stmt.where(HealthCase.farm_id == farm_id)
    if flock_id:
        stmt = stmt.where(HealthCase.flock_id == flock_id)

    result = await db.execute(stmt)
    return result.scalars().all()


@router.post("/cases", response_model=HealthCaseDetailResponse, status_code=status.HTTP_201_CREATED)
async def create_health_case(
    case_in: HealthCaseCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if case_in.farm_id:
        await check_farm_scope_access(current_user, case_in.farm_id, db)

    case_number = f"CASE-{datetime.utcnow().strftime('%Y%m%d')}-{uuid.uuid4().hex[:4].upper()}"

    health_case = HealthCase(
        case_number=case_number,
        company_id=current_user.company_id,
        farm_id=case_in.farm_id,
        flock_id=case_in.flock_id,
        created_by_user_id=current_user.id,
        title=case_in.title,
        status=HealthCaseStatus.ACTIVE,
        severity=HealthCaseSeverity.MODERATE,
        symptoms_summary=", ".join(case_in.symptoms) if case_in.symptoms else None,
    )
    db.add(health_case)
    await db.flush()

    if case_in.initial_message or case_in.image_data or case_in.symptoms:
        user_msg = HealthMessage(
            case_id=health_case.id,
            sender_type=HealthMessageSender.FARMER,
            message_text=case_in.initial_message or "Requesting visual flock health assessment.",
            image_data=case_in.image_data,
            structured_data={"symptoms": case_in.symptoms or []},
        )
        db.add(user_msg)

        ai_reply, clinical_data = await gemini_health_service.analyze_symptoms_and_chat(
            conversation_history=[],
            new_message=user_msg.message_text,
            image_data=case_in.image_data,
            symptoms=case_in.symptoms,
            language=case_in.language or "en",
        )

        ai_msg = HealthMessage(
            case_id=health_case.id,
            sender_type=HealthMessageSender.ASSISTANT,
            message_text=ai_reply,
            structured_data=clinical_data,
        )
        db.add(ai_msg)

        health_case.primary_diagnosis = clinical_data.get("disease_candidate")
        health_case.confidence_score = clinical_data.get("confidence")
        if clinical_data.get("severity"):
            try:
                health_case.severity = HealthCaseSeverity(clinical_data.get("severity"))
            except Exception:
                pass

    await db.commit()
    return await _build_case_detail_response(db, health_case.id)


@router.get("/cases/{case_id}", response_model=HealthCaseDetailResponse)
async def get_health_case(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(HealthCase).where(HealthCase.id == case_id)
    result = await db.execute(stmt)
    case_obj = result.scalar_one_or_none()
    if not case_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Health case not found")

    enforce_tenant_boundary(current_user, case_obj.company_id)
    return await _build_case_detail_response(db, case_id)


@router.post("/cases/{case_id}/messages", response_model=HealthCaseDetailResponse)
async def send_case_message(
    case_id: str,
    msg_in: HealthMessageCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(HealthCase).where(HealthCase.id == case_id)
    result = await db.execute(stmt)
    case_obj = result.scalar_one_or_none()
    if not case_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Health case not found")

    enforce_tenant_boundary(current_user, case_obj.company_id)

    # Get conversation history
    history_stmt = (
        select(HealthMessage)
        .where(HealthMessage.case_id == case_id)
        .order_by(HealthMessage.created_at)
    )
    existing_msgs = (await db.execute(history_stmt)).scalars().all()
    history = [
        {"role": "user" if m.sender_type == HealthMessageSender.FARMER else "assistant", "content": m.message_text}
        for m in existing_msgs
    ]

    # Save user message
    user_msg = HealthMessage(
        case_id=case_obj.id,
        sender_type=HealthMessageSender.FARMER,
        message_text=msg_in.message_text,
        image_data=msg_in.image_data,
        structured_data={"symptoms": msg_in.symptoms or []},
    )
    db.add(user_msg)

    # Call Gemini Health Service
    ai_reply, clinical_data = await gemini_health_service.analyze_symptoms_and_chat(
        conversation_history=history,
        new_message=msg_in.message_text,
        image_data=msg_in.image_data,
        symptoms=msg_in.symptoms,
        language=msg_in.language or "en",
    )

    ai_msg = HealthMessage(
        case_id=case_obj.id,
        sender_type=HealthMessageSender.ASSISTANT,
        message_text=ai_reply,
        structured_data=clinical_data,
    )
    db.add(ai_msg)

    # Update case clinical summary
    if clinical_data.get("disease_candidate"):
        case_obj.primary_diagnosis = clinical_data.get("disease_candidate")
        case_obj.confidence_score = clinical_data.get("confidence")
    if clinical_data.get("severity"):
        try:
            case_obj.severity = HealthCaseSeverity(clinical_data.get("severity"))
        except Exception:
            pass

    await db.commit()
    return await _build_case_detail_response(db, case_id)


@router.post("/cases/{case_id}/generate-report", response_model=HealthReportResponse)
async def generate_health_report(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(HealthCase).where(HealthCase.id == case_id)
    result = await db.execute(stmt)
    case_obj = result.scalar_one_or_none()
    if not case_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Health case not found")

    enforce_tenant_boundary(current_user, case_obj.company_id)

    farm_name = "General Farm"
    if case_obj.farm_id:
        farm_stmt = select(Farm).where(Farm.id == case_obj.farm_id)
        farm_obj = (await db.execute(farm_stmt)).scalar_one_or_none()
        if farm_obj:
            farm_name = farm_obj.name

    flock_id_str = None
    if case_obj.flock_id:
        flock_stmt = select(Flock).where(Flock.id == case_obj.flock_id)
        flock_obj = (await db.execute(flock_stmt)).scalar_one_or_none()
        if flock_obj:
            flock_id_str = flock_obj.batch_identifier

    # Retrieve all messages
    messages_stmt = (
        select(HealthMessage)
        .where(HealthMessage.case_id == case_id)
        .order_by(HealthMessage.created_at)
    )
    all_msgs = (await db.execute(messages_stmt)).scalars().all()
    messages_dicts = [
        {"sender_type": m.sender_type.value, "message_text": m.message_text}
        for m in all_msgs
    ]

    report_payload = gemini_health_service.generate_structured_report(
        case_number=case_obj.case_number,
        all_messages=messages_dicts,
        farm_name=farm_name,
        flock_identifier=flock_id_str,
    )

    report_stmt = select(HealthReport).where(HealthReport.case_id == case_obj.id)
    existing_report = (await db.execute(report_stmt)).scalar_one_or_none()

    if existing_report:
        report = existing_report
        report.summary = report_payload["summary"]
        report.suspected_diseases = report_payload["suspected_diseases"]
        report.clinical_observations = report_payload["clinical_observations"]
        report.differential_diagnoses = report_payload["differential_diagnoses"]
        report.immediate_actions = report_payload["immediate_actions"]
        report.affordable_treatments = report_payload["affordable_treatments"]
        report.antibiotic_stewardship_warning = report_payload["antibiotic_stewardship_warning"]
        report.veterinary_referral_criteria = report_payload["veterinary_referral_criteria"]
        report.estimated_risk_level = report_payload["estimated_risk_level"]
    else:
        report = HealthReport(
            case_id=case_obj.id,
            report_number=report_payload["report_number"],
            summary=report_payload["summary"],
            suspected_diseases=report_payload["suspected_diseases"],
            clinical_observations=report_payload["clinical_observations"],
            differential_diagnoses=report_payload["differential_diagnoses"],
            immediate_actions=report_payload["immediate_actions"],
            affordable_treatments=report_payload["affordable_treatments"],
            antibiotic_stewardship_warning=report_payload["antibiotic_stewardship_warning"],
            veterinary_referral_criteria=report_payload["veterinary_referral_criteria"],
            estimated_risk_level=report_payload["estimated_risk_level"],
        )
        db.add(report)

    case_obj.status = HealthCaseStatus.REPORT_GENERATED
    await db.commit()
    await db.refresh(report)
    return report


@router.post("/cases/{case_id}/resolve", response_model=HealthCaseDetailResponse)
async def resolve_health_case(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(HealthCase).where(HealthCase.id == case_id)
    result = await db.execute(stmt)
    case_obj = result.scalar_one_or_none()
    if not case_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Health case not found")

    enforce_tenant_boundary(current_user, case_obj.company_id)
    case_obj.status = HealthCaseStatus.RESOLVED
    await db.commit()
    return await _build_case_detail_response(db, case_id)
