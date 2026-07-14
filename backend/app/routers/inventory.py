import uuid as _uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.inventory import Receipt, Material, Supplier, LotHistory
from app.models.user import User
from app.schemas.inventory import (
    ReceiptCreate, ReceiptUpdate, ReceiptOut,
    MaterialOut, SupplierOut, LotHistoryOut,
    SupplierQualityStats, DataQualityIssue,
    AiChatRequest, AiChatResponse,
)

router = APIRouter()

_LOT_CATEGORY_MAP = {
    "강판": "STL", "환봉": "BAR", "배관": "PIP",
    "소모품": "MCH", "볼트": "MCH",
}


async def _generate_lot_id(category: str, db: AsyncSession) -> str:
    month = datetime.now(timezone.utc).strftime("%Y%m")
    cat = _LOT_CATEGORY_MAP.get(category, "MAT")
    prefix = f"LOT-{month}-{cat}-"
    result = await db.execute(
        select(func.count(Receipt.id)).where(Receipt.lot_id.like(f"{prefix}%"))
    )
    seq = (result.scalar() or 0) + 1
    return f"{prefix}{seq:03d}"


def _receipt_to_out(r: Receipt) -> dict:
    return {
        "id": str(r.id),
        "lot_id": r.lot_id,
        "material_id": str(r.material_id),
        "material_code": r.material.code if r.material else "",
        "material_name": r.material.name if r.material else "",
        "supplier_id": str(r.supplier_id),
        "supplier_name": r.supplier.name if r.supplier else "",
        "quantity": r.quantity,
        "unit": r.unit,
        "spec": r.spec,
        "status": r.status,
        "insp_result": r.insp_result,
        "note": r.note,
        "received_at": r.received_at.isoformat() if r.received_at else "",
    }


# ── 입고 목록 ───────────────────────────────────────────
@router.get("/receipts")
async def list_receipts(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    supplier_id: Optional[str] = None,
    status: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = select(Receipt).options(
        selectinload(Receipt.material),
        selectinload(Receipt.supplier),
    )
    if supplier_id:
        q = q.where(Receipt.supplier_id == supplier_id)
    if status:
        q = q.where(Receipt.status == status)
    if date_from:
        q = q.where(Receipt.received_at >= date_from)
    if date_to:
        q = q.where(Receipt.received_at <= date_to)

    total_q = select(func.count()).select_from(q.subquery())
    total = (await db.execute(total_q)).scalar() or 0

    q = q.order_by(Receipt.received_at.desc()).offset((page - 1) * page_size).limit(page_size)
    rows = (await db.execute(q)).scalars().all()

    return {"data": [_receipt_to_out(r) for r in rows], "total": total, "page": page, "page_size": page_size}


# ── 입고 등록 ───────────────────────────────────────────
@router.post("/receipts", status_code=201)
async def create_receipt(
    body: ReceiptCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    mat = await db.get(Material, body.material_id)
    if not mat:
        raise HTTPException(404, "자재를 찾을 수 없습니다.")
    sup = await db.get(Supplier, body.supplier_id)
    if not sup:
        raise HTTPException(404, "공급처를 찾을 수 없습니다.")

    lot_id = await _generate_lot_id(mat.category, db)

    receipt = Receipt(
        lot_id=lot_id,
        material_id=_uuid.UUID(body.material_id),
        supplier_id=_uuid.UUID(body.supplier_id),
        quantity=body.quantity,
        unit=body.unit,
        spec=body.spec,
        status="pending",
        note=body.note,
    )
    db.add(receipt)

    history = LotHistory(
        lot_id=lot_id,
        stage="입고등록",
        actor_id=current_user.id,
        note="입고 등록 완료",
    )
    db.add(history)

    await db.commit()
    await db.refresh(receipt)
    await db.refresh(receipt, ["material", "supplier"])
    return {"data": _receipt_to_out(receipt)}


# ── 입고 단건 조회 ──────────────────────────────────────
@router.get("/receipts/{lot_id}")
async def get_receipt(
    lot_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Receipt)
        .options(selectinload(Receipt.material), selectinload(Receipt.supplier))
        .where(Receipt.lot_id == lot_id)
    )
    receipt = result.scalar_one_or_none()
    if not receipt:
        raise HTTPException(404, "입고 기록을 찾을 수 없습니다.")
    return {"data": _receipt_to_out(receipt)}


# ── 입고 수정 ───────────────────────────────────────────
@router.put("/receipts/{lot_id}")
async def update_receipt(
    lot_id: str,
    body: ReceiptUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(Receipt).where(Receipt.lot_id == lot_id))
    receipt = result.scalar_one_or_none()
    if not receipt:
        raise HTTPException(404, "입고 기록을 찾을 수 없습니다.")

    if body.status is not None:
        receipt.status = body.status
    if body.insp_result is not None:
        receipt.insp_result = body.insp_result
        stage = "검사완료"
        db.add(LotHistory(lot_id=lot_id, stage=stage, actor_id=current_user.id,
                          note=f"검사결과: {body.insp_result}"))
    if body.note is not None:
        receipt.note = body.note
    receipt.updated_at = datetime.now(timezone.utc)

    await db.commit()
    return {"data": {"lot_id": lot_id, "status": receipt.status}}


# ── 원자재 재고 목록 ────────────────────────────────────
@router.get("/materials")
async def list_materials(
    category: Optional[str] = None,
    danger_only: bool = False,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = select(Material)
    if category:
        q = q.where(Material.category == category)
    if danger_only:
        q = q.where(Material.current_stock < Material.safety_stock)
    rows = (await db.execute(q.order_by(Material.category, Material.name))).scalars().all()

    def mat_out(m: Material) -> dict:
        ratio = (m.current_stock / m.safety_stock) if m.safety_stock > 0 else 99.0
        return {
            "id": str(m.id),
            "code": m.code,
            "name": m.name,
            "category": m.category,
            "unit": m.unit,
            "safety_stock": m.safety_stock,
            "current_stock": m.current_stock,
            "stock_ratio": round(ratio, 2),
            "location": m.location,
        }

    return {"data": [mat_out(m) for m in rows]}


# ── 자재 단건 ───────────────────────────────────────────
@router.get("/materials/{material_id}")
async def get_material(
    material_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    mat = await db.get(Material, material_id)
    if not mat:
        raise HTTPException(404, "자재를 찾을 수 없습니다.")

    receipts_q = await db.execute(
        select(Receipt)
        .options(selectinload(Receipt.supplier))
        .where(Receipt.material_id == material_id)
        .order_by(Receipt.received_at.desc())
        .limit(10)
    )
    recent = receipts_q.scalars().all()
    ratio = (mat.current_stock / mat.safety_stock) if mat.safety_stock > 0 else 99.0

    return {
        "data": {
            "id": str(mat.id),
            "code": mat.code,
            "name": mat.name,
            "category": mat.category,
            "unit": mat.unit,
            "safety_stock": mat.safety_stock,
            "current_stock": mat.current_stock,
            "stock_ratio": round(ratio, 2),
            "location": mat.location,
            "recent_receipts": [_receipt_to_out(r) for r in recent],
        }
    }


# ── 공급처 목록 ─────────────────────────────────────────
@router.get("/suppliers")
async def list_suppliers(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    rows = (await db.execute(select(Supplier).order_by(Supplier.score.desc()))).scalars().all()
    return {
        "data": [
            {
                "id": str(s.id), "code": s.code, "name": s.name,
                "contact": s.contact, "score": s.score, "status": s.status,
            }
            for s in rows
        ]
    }


# ── 공급처 단건 ─────────────────────────────────────────
@router.get("/suppliers/{supplier_id}")
async def get_supplier(
    supplier_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    sup = await db.get(Supplier, supplier_id)
    if not sup:
        raise HTTPException(404, "공급처를 찾을 수 없습니다.")

    receipts_q = await db.execute(
        select(Receipt)
        .options(selectinload(Receipt.material))
        .where(Receipt.supplier_id == supplier_id)
        .order_by(Receipt.received_at.desc())
        .limit(20)
    )
    recent = receipts_q.scalars().all()

    return {
        "data": {
            "id": str(sup.id), "code": sup.code, "name": sup.name,
            "contact": sup.contact, "score": sup.score, "status": sup.status,
            "recent_receipts": [_receipt_to_out(r) for r in recent],
        }
    }


# ── LOT 이력 타임라인 ───────────────────────────────────
@router.get("/lot/{lot_id}/history")
async def get_lot_history(
    lot_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    rows = (await db.execute(
        select(LotHistory)
        .options(selectinload(LotHistory.actor_id))
        .where(LotHistory.lot_id == lot_id)
        .order_by(LotHistory.occurred_at)
    )).scalars().all()

    return {
        "data": [
            {
                "id": str(h.id),
                "lot_id": h.lot_id,
                "stage": h.stage,
                "actor_name": None,
                "note": h.note,
                "occurred_at": h.occurred_at.isoformat() if h.occurred_at else "",
            }
            for h in rows
        ]
    }


# ── 데이터 정합성 ───────────────────────────────────────
@router.get("/data-quality")
async def list_data_quality(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    # 음수 수량 검출
    neg_q = await db.execute(
        select(Receipt).where(Receipt.quantity <= 0).limit(50)
    )
    issues = []
    for r in neg_q.scalars().all():
        issues.append({
            "id": str(r.id),
            "lot_id": r.lot_id,
            "issue_type": "수량오류",
            "description": f"수량이 0 이하입니다: {r.quantity}",
            "status": "미처리",
            "created_at": r.received_at.isoformat() if r.received_at else "",
        })
    return {"data": issues}


@router.put("/data-quality/{issue_id}")
async def resolve_data_quality(
    issue_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return {"data": {"id": issue_id, "status": "처리완료"}}


# ── 공급처 품질 통계 ────────────────────────────────────
@router.get("/supplier-quality")
async def get_supplier_quality(
    period: str = Query("3m", regex="^(3m|6m|12m)$"),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    suppliers = (await db.execute(select(Supplier))).scalars().all()
    result = []
    for sup in suppliers:
        receipts = (await db.execute(
            select(Receipt).where(Receipt.supplier_id == sup.id)
        )).scalars().all()
        total = len(receipts)
        if total == 0:
            continue
        fail_count = sum(1 for r in receipts if r.insp_result == "fail")
        defect_rate = round(fail_count / total * 100, 1)
        score = max(0.0, round(100 - defect_rate * 2, 1))
        result.append({
            "supplier_id": str(sup.id),
            "supplier_name": sup.name,
            "defect_rate": defect_rate,
            "delivery_count": total,
            "on_time_rate": 95.0,
            "qty_accuracy": 98.0,
            "score": score,
        })
    return {"data": result}


# ── AI Agent ────────────────────────────────────────────
@router.post("/ai-chat")
async def inventory_ai_chat(
    body: AiChatRequest,
    _: User = Depends(get_current_user),
):
    session_id = body.session_id or str(_uuid.uuid4())
    answer = (
        f"'{body.message}'에 대한 입고 이력 분석 결과입니다. "
        "현재 RAG 연결 전 Mock 응답입니다. "
        "실제 운영 시 LangChain + MongoDB 검색 결과가 반환됩니다."
    )
    if body.lot_id:
        answer = f"[{body.lot_id}] LOT 분석: {answer}"

    return {"data": {"answer": answer, "sources": [], "session_id": session_id}}
