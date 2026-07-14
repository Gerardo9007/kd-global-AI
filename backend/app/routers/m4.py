import uuid as _uuid
from datetime import datetime, timezone, date as _date
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.m4 import Shipment, ShipmentItem, QualityCheck
from app.models.user import User
from app.schemas.m4 import (
    ShipmentCreate, ShipmentUpdate, ShipmentOut, ShipmentDetailOut,
    ShipmentItemCreate, ShipmentItemOut,
    QualityCheckCreate, QualityCheckOut,
    DeliveryPerformanceOut, ShipmentSummaryOut,
    AiChatRequest, AiChatResponse,
)

router = APIRouter()


# ── 출하번호 생성 ────────────────────────────────────────
async def _generate_shipment_no(db: AsyncSession) -> str:
    month = datetime.now(timezone.utc).strftime("%Y%m")
    prefix = f"SHP-{month}-"
    result = await db.execute(
        select(func.count(Shipment.id)).where(Shipment.shipment_no.like(f"{prefix}%"))
    )
    seq = (result.scalar() or 0) + 1
    return f"{prefix}{seq:03d}"


# ── 품질 게이트 검증 ─────────────────────────────────────
async def _validate_quality_gate(shipment_id: str, db: AsyncSession) -> bool:
    result = await db.execute(
        select(QualityCheck).where(QualityCheck.shipment_id == _uuid.UUID(shipment_id))
    )
    checks = result.scalars().all()
    if not checks:
        return False
    return all(c.result == "pass" for c in checks)


# ── 직렬화 헬퍼 ─────────────────────────────────────────
def _shipment_to_out(s: Shipment, customer_name: str = "") -> dict:
    is_on_time = None
    if s.actual_date and s.planned_date:
        is_on_time = s.actual_date <= s.planned_date
    return {
        "id": str(s.id),
        "shipment_no": s.shipment_no,
        "customer_id": str(s.customer_id),
        "customer_name": customer_name,
        "order_id": str(s.order_id) if s.order_id else None,
        "planned_date": s.planned_date.isoformat() if s.planned_date else "",
        "actual_date": s.actual_date.isoformat() if s.actual_date else None,
        "status": s.status,
        "carrier": s.carrier,
        "tracking_no": s.tracking_no,
        "destination": s.destination,
        "item_count": len(s.items) if s.items else 0,
        "is_on_time": is_on_time,
        "note": s.note,
        "created_at": s.created_at.isoformat() if s.created_at else "",
    }


def _item_to_out(item: ShipmentItem) -> dict:
    return {
        "id": str(item.id),
        "shipment_id": str(item.shipment_id),
        "product_id": str(item.product_id) if item.product_id else None,
        "lot_id": item.lot_id,
        "item_name": item.item_name,
        "quantity": item.quantity,
        "unit": item.unit,
        "weight_kg": item.weight_kg,
        "note": item.note,
    }


def _check_to_out(c: QualityCheck, inspector_name: str | None = None) -> dict:
    return {
        "id": str(c.id),
        "shipment_id": str(c.shipment_id),
        "check_type": c.check_type,
        "item_name": c.item_name,
        "standard": c.standard,
        "result": c.result,
        "inspector_id": str(c.inspector_id) if c.inspector_id else None,
        "inspector_name": inspector_name,
        "checked_at": c.checked_at.isoformat() if c.checked_at else None,
        "note": c.note,
    }


# ── GET /shipments/summary ── (정적 라우트 먼저)
@router.get("/shipments/summary")
async def get_shipment_summary(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    today = _date.today()
    today_q = await db.execute(
        select(func.count(Shipment.id)).where(Shipment.planned_date == today)
    )
    today_planned = today_q.scalar() or 0

    delayed_q = await db.execute(
        select(func.count(Shipment.id)).where(
            Shipment.actual_date > Shipment.planned_date
        )
    )
    delayed_count = delayed_q.scalar() or 0

    transit_q = await db.execute(
        select(func.count(Shipment.id)).where(Shipment.status == "in_transit")
    )
    in_transit_count = transit_q.scalar() or 0

    month_start = today.replace(day=1)
    month_q = await db.execute(
        select(Shipment).where(
            Shipment.actual_date >= month_start,
            Shipment.status == "delivered",
        )
    )
    month_shipments = month_q.scalars().all()
    on_time = sum(1 for s in month_shipments if s.actual_date and s.planned_date and s.actual_date <= s.planned_date)
    monthly_on_time_rate = round(on_time / len(month_shipments) * 100, 1) if month_shipments else 0.0

    return {
        "today_planned": today_planned,
        "delayed_count": delayed_count,
        "in_transit_count": in_transit_count,
        "monthly_on_time_rate": monthly_on_time_rate,
    }


# ── GET /shipments/performance ── (정적 라우트 먼저)
@router.get("/shipments/performance")
async def get_performance(
    period: str = Query("6m", regex="^(3m|6m|12m)$"),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    # Mock 집계 — 실제 운영 시 MongoDB delivery_performance 컬렉션에서 조회
    months = 3 if period == "3m" else 12 if period == "12m" else 6
    mock_data = [
        {"period": "2026-01", "total_count": 8,  "on_time_count": 7,  "on_time_rate": 87.5, "avg_delay_days": 1.2, "target_rate": 95.0},
        {"period": "2026-02", "total_count": 10, "on_time_count": 9,  "on_time_rate": 90.0, "avg_delay_days": 0.9, "target_rate": 95.0},
        {"period": "2026-03", "total_count": 12, "on_time_count": 11, "on_time_rate": 91.7, "avg_delay_days": 0.7, "target_rate": 95.0},
        {"period": "2026-04", "total_count": 9,  "on_time_count": 9,  "on_time_rate": 100.0,"avg_delay_days": 0.0, "target_rate": 95.0},
        {"period": "2026-05", "total_count": 11, "on_time_count": 10, "on_time_rate": 90.9, "avg_delay_days": 1.5, "target_rate": 95.0},
        {"period": "2026-06", "total_count": 4,  "on_time_count": 3,  "on_time_rate": 75.0, "avg_delay_days": 3.0, "target_rate": 95.0},
    ]
    return mock_data[-months:]


# ── GET /shipments ─────────────────────────────────────
@router.get("/shipments")
async def list_shipments(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    customer_id: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = select(Shipment).options(selectinload(Shipment.items))
    if status:
        q = q.where(Shipment.status == status)
    if customer_id:
        q = q.where(Shipment.customer_id == _uuid.UUID(customer_id))
    if date_from:
        q = q.where(Shipment.planned_date >= date_from)
    if date_to:
        q = q.where(Shipment.planned_date <= date_to)

    total_q = select(func.count()).select_from(q.subquery())
    total = (await db.execute(total_q)).scalar() or 0

    q = q.order_by(Shipment.planned_date.desc()).offset((page - 1) * page_size).limit(page_size)
    rows = (await db.execute(q)).scalars().all()

    return {
        "items": [_shipment_to_out(s) for s in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


# ── POST /shipments ────────────────────────────────────
@router.post("/shipments", status_code=201)
async def create_shipment(
    body: ShipmentCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    shipment_no = await _generate_shipment_no(db)
    shipment = Shipment(
        shipment_no=shipment_no,
        order_id=_uuid.UUID(body.order_id) if body.order_id else None,
        customer_id=_uuid.UUID(body.customer_id),
        planned_date=body.planned_date,
        destination=body.destination,
        carrier=body.carrier,
        note=body.note,
        status="planned",
    )
    db.add(shipment)
    await db.flush()

    for item_body in body.items:
        item = ShipmentItem(
            shipment_id=shipment.id,
            product_id=_uuid.UUID(item_body.product_id) if item_body.product_id else None,
            lot_id=item_body.lot_id,
            item_name=item_body.item_name,
            quantity=item_body.quantity,
            unit=item_body.unit,
            weight_kg=item_body.weight_kg,
            note=item_body.note,
        )
        db.add(item)

    await db.commit()
    await db.refresh(shipment)
    await db.refresh(shipment, ["items"])
    return _shipment_to_out(shipment)


# ── GET /shipments/{id} ────────────────────────────────
@router.get("/shipments/{shipment_id}")
async def get_shipment(
    shipment_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Shipment)
        .options(selectinload(Shipment.items), selectinload(Shipment.quality_checks))
        .where(Shipment.id == _uuid.UUID(shipment_id))
    )
    shipment = result.scalar_one_or_none()
    if not shipment:
        raise HTTPException(404, "출하 기록을 찾을 수 없습니다.")

    data = _shipment_to_out(shipment)
    data["items"] = [_item_to_out(i) for i in shipment.items]
    data["quality_checks"] = [_check_to_out(c) for c in shipment.quality_checks]
    return data


# ── PUT /shipments/{id} ────────────────────────────────
@router.put("/shipments/{shipment_id}")
async def update_shipment(
    shipment_id: str,
    body: ShipmentUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.items))
        .where(Shipment.id == _uuid.UUID(shipment_id))
    )
    shipment = result.scalar_one_or_none()
    if not shipment:
        raise HTTPException(404, "출하 기록을 찾을 수 없습니다.")

    if body.planned_date is not None:
        shipment.planned_date = body.planned_date
    if body.destination is not None:
        shipment.destination = body.destination
    if body.carrier is not None:
        shipment.carrier = body.carrier
    if body.tracking_no is not None:
        shipment.tracking_no = body.tracking_no
    if body.note is not None:
        shipment.note = body.note
    shipment.updated_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(shipment)
    await db.refresh(shipment, ["items"])
    return _shipment_to_out(shipment)


# ── GET /shipments/{id}/items ──────────────────────────
@router.get("/shipments/{shipment_id}/items")
async def list_items(
    shipment_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    result = await db.execute(
        select(ShipmentItem).where(ShipmentItem.shipment_id == _uuid.UUID(shipment_id))
    )
    items = result.scalars().all()
    return [_item_to_out(i) for i in items]


# ── POST /shipments/{id}/items ─────────────────────────
@router.post("/shipments/{shipment_id}/items", status_code=201)
async def add_item(
    shipment_id: str,
    body: ShipmentItemCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    item = ShipmentItem(
        shipment_id=_uuid.UUID(shipment_id),
        product_id=_uuid.UUID(body.product_id) if body.product_id else None,
        lot_id=body.lot_id,
        item_name=body.item_name,
        quantity=body.quantity,
        unit=body.unit,
        weight_kg=body.weight_kg,
        note=body.note,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return _item_to_out(item)


# ── POST /shipments/{id}/dispatch ─────────────────────
@router.post("/shipments/{shipment_id}/dispatch")
async def dispatch_shipment(
    shipment_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    gate_pass = await _validate_quality_gate(shipment_id, db)
    if not gate_pass:
        raise HTTPException(422, "품질 게이트 미통과: 미완료 검사 항목이 있습니다.")

    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.items))
        .where(Shipment.id == _uuid.UUID(shipment_id))
    )
    shipment = result.scalar_one_or_none()
    if not shipment:
        raise HTTPException(404, "출하 기록을 찾을 수 없습니다.")

    shipment.status = "dispatched"
    shipment.actual_date = _date.today()
    shipment.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(shipment)
    await db.refresh(shipment, ["items"])
    return _shipment_to_out(shipment)


# ── POST /shipments/{id}/complete ─────────────────────
@router.post("/shipments/{shipment_id}/complete")
async def complete_shipment(
    shipment_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.items))
        .where(Shipment.id == _uuid.UUID(shipment_id))
    )
    shipment = result.scalar_one_or_none()
    if not shipment:
        raise HTTPException(404, "출하 기록을 찾을 수 없습니다.")
    if shipment.status != "in_transit":
        raise HTTPException(422, "운송 중 상태인 출하만 완료 처리할 수 있습니다.")

    shipment.status = "delivered"
    shipment.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(shipment)
    await db.refresh(shipment, ["items"])
    return _shipment_to_out(shipment)


# ── GET /shipments/{id}/quality-check ─────────────────
@router.get("/shipments/{shipment_id}/quality-check")
async def get_quality_checks(
    shipment_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    result = await db.execute(
        select(QualityCheck).where(QualityCheck.shipment_id == _uuid.UUID(shipment_id))
    )
    checks = result.scalars().all()
    return [_check_to_out(c) for c in checks]


# ── POST /shipments/{id}/quality-check ────────────────
@router.post("/shipments/{shipment_id}/quality-check", status_code=201)
async def submit_quality_check(
    shipment_id: str,
    body: QualityCheckCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    check = QualityCheck(
        shipment_id=_uuid.UUID(shipment_id),
        check_type=body.check_type,
        item_name=body.item_name,
        standard=body.standard,
        result=body.result,
        inspector_id=current_user.id,
        checked_at=datetime.now(timezone.utc) if body.result != "pending" else None,
        note=body.note,
    )
    db.add(check)

    # 전 항목 pass 시 출하 상태 quality_pass 로 변경
    all_checks_result = await db.execute(
        select(QualityCheck).where(QualityCheck.shipment_id == _uuid.UUID(shipment_id))
    )
    existing = all_checks_result.scalars().all()
    all_checks = list(existing) + [check]
    if all_checks and all(c.result == "pass" for c in all_checks):
        shipment_result = await db.execute(
            select(Shipment).where(Shipment.id == _uuid.UUID(shipment_id))
        )
        shipment = shipment_result.scalar_one_or_none()
        if shipment:
            shipment.status = "quality_pass"
            shipment.updated_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(check)
    return [_check_to_out(check)]


# ── GET /shipments/{id}/tracking ──────────────────────
@router.get("/shipments/{shipment_id}/tracking")
async def get_tracking(
    shipment_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    # 실제 운영 시 MongoDB shipment_tracking 컬렉션에서 조회
    return {
        "shipment_id": shipment_id,
        "events": [],
        "current_location": None,
        "estimated_arrival": None,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }


# ── POST /shipments/ai-chat ────────────────────────────
@router.post("/shipments/ai-chat")
async def shipment_ai_chat(
    body: AiChatRequest,
    _: User = Depends(get_current_user),
):
    session_id = body.session_id or str(_uuid.uuid4())
    answer = (
        f"'{body.message}'에 대한 출하물류 분석 결과입니다. "
        "현재 RAG 연결 전 Mock 응답입니다. "
        "실제 운영 시 LangChain + MongoDB 검색 결과가 반환됩니다."
    )
    if body.shipment_id:
        answer = f"[{body.shipment_id}] 출하 분석: {answer}"
    return {"answer": answer, "sources": ["shipment_performance_2026", "delivery_history"], "session_id": session_id}
