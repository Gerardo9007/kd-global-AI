import uuid as _uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.m3 import (
    Drawing, DrawingAnalysisJob, Quotation, QuotationCostLine,
    BomItem, QuotationAnalysisResult, QuotationApprovalHistory,
)
from app.models.user import User
from app.schemas.m3 import (
    QuotationCreate, QuotationUpdate, QuotationOut, QuotationDetailOut, QuotationListOut,
    BomItemCreate, BomItemUpdate, BomItemOut,
    CostLineUpdate, CostLineOut,
    ApprovalActionBody, ApprovalHistoryOut,
    DrawingOut, AnalysisJobOut, AnalysisResultOut,
    QuotationAiChatRequest, QuotationAiChatResponse,
)

router = APIRouter()

_QUOTE_NO_PREFIX = "QUO"


async def _generate_quote_no(db: AsyncSession) -> str:
    month = datetime.now(timezone.utc).strftime("%Y%m")
    prefix = f"{_QUOTE_NO_PREFIX}-{month}-"
    result = await db.execute(
        select(func.count(Quotation.id)).where(Quotation.quote_no.like(f"{prefix}%"))
    )
    seq = (result.scalar() or 0) + 1
    return f"{prefix}{seq:04d}"


def _quotation_to_out(q: Quotation) -> dict:
    return {
        "id": str(q.id),
        "quote_no": q.quote_no,
        "drawing_id": str(q.drawing_id) if q.drawing_id else None,
        "customer_name": q.customer_name,
        "quantity": q.quantity,
        "status": q.status,
        "profit_rate": float(q.profit_rate),
        "subtotal": q.subtotal,
        "total": q.total,
        "accuracy": float(q.accuracy) if q.accuracy is not None else None,
        "accuracy_status": q.accuracy_status,
        "bom_status": q.bom_status,
        "bom_version": q.bom_version,
        "notes": q.notes,
        "delivery_date": q.delivery_date.isoformat() if q.delivery_date else None,
        "submitted_at": q.submitted_at.isoformat() if q.submitted_at else None,
        "approved_at": q.approved_at.isoformat() if q.approved_at else None,
        "reject_reason": q.reject_reason,
        "created_at": q.created_at.isoformat() if q.created_at else "",
        "updated_at": q.updated_at.isoformat() if q.updated_at else "",
    }


def _cost_line_to_out(c: QuotationCostLine) -> dict:
    return {
        "id": str(c.id),
        "process": c.process,
        "label_ko": c.label_ko,
        "quantity": c.quantity,
        "unit_price": c.unit_price,
        "amount": c.amount,
        "is_ai_generated": c.is_ai_generated,
        "seq": c.seq,
    }


def _bom_item_to_out(b: BomItem) -> dict:
    return {
        "id": str(b.id),
        "quotation_id": str(b.quotation_id),
        "part_no": b.part_no,
        "part_name": b.part_name,
        "material": b.material,
        "process": b.process,
        "quantity": b.quantity,
        "unit": b.unit,
        "unit_price": b.unit_price,
        "amount": b.amount,
        "is_ai_generated": b.is_ai_generated,
        "seq": b.seq,
    }


# ── 도면 목록 ────────────────────────────────────────────────────────────────
@router.get("/drawings")
async def list_drawings(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = select(Drawing)
    if status:
        q = q.where(Drawing.status == status)
    total_q = select(func.count()).select_from(q.subquery())
    total = (await db.execute(total_q)).scalar() or 0
    q = q.order_by(Drawing.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    rows = (await db.execute(q)).scalars().all()
    return {
        "data": [
            {
                "id": str(d.id), "drawing_no": d.drawing_no, "filename": d.filename,
                "file_size": d.file_size, "mime_type": d.mime_type, "status": d.status,
                "customer_id": str(d.customer_id) if d.customer_id else None,
                "created_at": d.created_at.isoformat() if d.created_at else "",
            }
            for d in rows
        ],
        "total": total, "page": page, "page_size": page_size,
    }


# ── 도면 단건 ────────────────────────────────────────────────────────────────
@router.get("/drawings/{drawing_id}")
async def get_drawing(
    drawing_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    d = await db.get(Drawing, _uuid.UUID(drawing_id))
    if not d:
        raise HTTPException(404, "도면을 찾을 수 없습니다.")
    return {
        "data": {
            "id": str(d.id), "drawing_no": d.drawing_no, "filename": d.filename,
            "file_size": d.file_size, "mime_type": d.mime_type, "status": d.status,
            "file_hash": d.file_hash,
            "customer_id": str(d.customer_id) if d.customer_id else None,
            "created_at": d.created_at.isoformat() if d.created_at else "",
            "updated_at": d.updated_at.isoformat() if d.updated_at else "",
        }
    }


# ── 도면 업로드 (메타데이터 등록) ─────────────────────────────────────────────
@router.post("/drawings", status_code=201)
async def register_drawing(
    body: dict,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    drawing = Drawing(
        file_key=body.get("file_key", ""),
        filename=body.get("filename", ""),
        file_size=body.get("file_size", 0),
        mime_type=body.get("mime_type", "application/octet-stream"),
        drawing_no=body.get("drawing_no"),
        customer_id=_uuid.UUID(body["customer_id"]) if body.get("customer_id") else None,
        created_by=current_user.id,
        tenant_id=current_user.id,  # placeholder — real tenant from JWT
        status="uploaded",
    )
    db.add(drawing)
    await db.commit()
    await db.refresh(drawing)
    return {
        "data": {
            "id": str(drawing.id), "filename": drawing.filename,
            "status": drawing.status, "created_at": drawing.created_at.isoformat(),
        }
    }


# ── 분석 작업 시작 ────────────────────────────────────────────────────────────
@router.post("/drawings/{drawing_id}/analyze", status_code=202)
async def start_analysis(
    drawing_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    d = await db.get(Drawing, _uuid.UUID(drawing_id))
    if not d:
        raise HTTPException(404, "도면을 찾을 수 없습니다.")
    job = DrawingAnalysisJob(
        drawing_id=d.id,
        status="queued",
        overall_progress=0,
    )
    db.add(job)
    d.status = "analyzing"
    await db.commit()
    await db.refresh(job)
    return {
        "data": {
            "job_id": str(job.id), "drawing_id": str(d.id),
            "status": job.status, "overall_progress": job.overall_progress,
        }
    }


# ── 분석 작업 상태 조회 ───────────────────────────────────────────────────────
@router.get("/drawings/{drawing_id}/analysis-job")
async def get_analysis_job(
    drawing_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    result = await db.execute(
        select(DrawingAnalysisJob)
        .where(DrawingAnalysisJob.drawing_id == _uuid.UUID(drawing_id))
        .order_by(DrawingAnalysisJob.created_at.desc())
        .limit(1)
    )
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(404, "분석 작업을 찾을 수 없습니다.")
    return {
        "data": {
            "id": str(job.id), "drawing_id": str(job.drawing_id),
            "status": job.status, "overall_progress": job.overall_progress,
            "started_at": job.started_at.isoformat() if job.started_at else None,
            "completed_at": job.completed_at.isoformat() if job.completed_at else None,
            "error_message": job.error_message,
        }
    }


# ── 분석 결과 조회 ────────────────────────────────────────────────────────────
@router.get("/drawings/{drawing_id}/analysis-result")
async def get_analysis_result(
    drawing_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    result = await db.execute(
        select(QuotationAnalysisResult)
        .where(QuotationAnalysisResult.drawing_id == _uuid.UUID(drawing_id))
        .order_by(QuotationAnalysisResult.created_at.desc())
        .limit(1)
    )
    ar = result.scalar_one_or_none()
    if not ar:
        raise HTTPException(404, "분석 결과를 찾을 수 없습니다.")
    return {
        "data": {
            "id": str(ar.id),
            "drawing_id": str(ar.drawing_id),
            "features": ar.features,
            "ml_score": float(ar.ml_score) if ar.ml_score is not None else None,
            "estimated_cost": ar.estimated_cost,
            "confidence": float(ar.confidence) if ar.confidence is not None else None,
            "created_at": ar.created_at.isoformat() if ar.created_at else "",
        }
    }


# ── 견적 목록 ────────────────────────────────────────────────────────────────
@router.get("/quotes")
async def list_quotations(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    customer_name: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = select(Quotation)
    if status:
        q = q.where(Quotation.status == status)
    if customer_name:
        q = q.where(Quotation.customer_name.ilike(f"%{customer_name}%"))
    if date_from:
        q = q.where(Quotation.created_at >= date_from)
    if date_to:
        q = q.where(Quotation.created_at <= date_to)

    total_q = select(func.count()).select_from(q.subquery())
    total = (await db.execute(total_q)).scalar() or 0

    q = q.order_by(Quotation.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    rows = (await db.execute(q)).scalars().all()

    return {"data": [_quotation_to_out(r) for r in rows], "total": total, "page": page, "page_size": page_size}


# ── 견적 생성 ────────────────────────────────────────────────────────────────
@router.post("/quotes", status_code=201)
async def create_quotation(
    body: QuotationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    quote_no = await _generate_quote_no(db)
    quotation = Quotation(
        quote_no=quote_no,
        drawing_id=_uuid.UUID(body.drawing_id) if body.drawing_id else None,
        customer_id=current_user.id,
        customer_name=body.customer_name,
        quantity=body.quantity,
        profit_rate=body.profit_rate,
        notes=body.notes,
        created_by=current_user.id,
        tenant_id=current_user.id,
        status="draft",
    )
    db.add(quotation)
    await db.commit()
    await db.refresh(quotation)
    return {"data": _quotation_to_out(quotation)}


# ── 견적 단건 ────────────────────────────────────────────────────────────────
@router.get("/quotes/{quote_id}")
async def get_quotation(
    quote_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Quotation)
        .options(
            selectinload(Quotation.cost_lines),
            selectinload(Quotation.bom_items),
        )
        .where(Quotation.id == _uuid.UUID(quote_id))
    )
    q = result.scalar_one_or_none()
    if not q:
        raise HTTPException(404, "견적을 찾을 수 없습니다.")
    data = _quotation_to_out(q)
    data["cost_lines"] = [_cost_line_to_out(c) for c in sorted(q.cost_lines, key=lambda x: x.seq)]
    data["bom_items"] = [_bom_item_to_out(b) for b in sorted(q.bom_items, key=lambda x: x.seq)]
    return {"data": data}


# ── 견적 수정 ────────────────────────────────────────────────────────────────
@router.put("/quotes/{quote_id}")
async def update_quotation(
    quote_id: str,
    body: QuotationUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = await db.get(Quotation, _uuid.UUID(quote_id))
    if not q:
        raise HTTPException(404, "견적을 찾을 수 없습니다.")
    if q.status in ("approved",):
        raise HTTPException(400, "승인된 견적은 수정할 수 없습니다.")

    if body.customer_name is not None:
        q.customer_name = body.customer_name
    if body.quantity is not None:
        q.quantity = body.quantity
    if body.profit_rate is not None:
        q.profit_rate = body.profit_rate
    if body.notes is not None:
        q.notes = body.notes
    if body.delivery_date is not None:
        from datetime import date
        q.delivery_date = date.fromisoformat(body.delivery_date)
    q.updated_at = datetime.now(timezone.utc)

    await db.commit()
    return {"data": _quotation_to_out(q)}


# ── 견적 삭제 ────────────────────────────────────────────────────────────────
@router.delete("/quotes/{quote_id}", status_code=204)
async def delete_quotation(
    quote_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = await db.get(Quotation, _uuid.UUID(quote_id))
    if not q:
        raise HTTPException(404, "견적을 찾을 수 없습니다.")
    if q.status not in ("draft", "rejected"):
        raise HTTPException(400, "초안 또는 거절된 견적만 삭제할 수 있습니다.")
    await db.delete(q)
    await db.commit()


# ── 원가 항목 수정 ────────────────────────────────────────────────────────────
@router.put("/quotes/{quote_id}/cost-lines/{line_id}")
async def update_cost_line(
    quote_id: str,
    line_id: str,
    body: CostLineUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    line = await db.get(QuotationCostLine, _uuid.UUID(line_id))
    if not line or str(line.quotation_id) != quote_id:
        raise HTTPException(404, "원가 항목을 찾을 수 없습니다.")

    if body.unit_price is not None:
        line.unit_price = body.unit_price
        line.amount = line.unit_price * line.quantity
    if body.quantity is not None:
        line.quantity = body.quantity
        line.amount = line.unit_price * line.quantity
    if body.correction_reason is not None:
        line.correction_reason = body.correction_reason
    line.is_ai_generated = False
    line.corrected_by = current_user.id
    line.corrected_at = datetime.now(timezone.utc)

    # 재계산 마크
    q = await db.get(Quotation, _uuid.UUID(quote_id))
    if q:
        q.needs_recalc = True
        q.updated_at = datetime.now(timezone.utc)

    await db.commit()
    return {"data": _cost_line_to_out(line)}


# ── BOM 목록 ──────────────────────────────────────────────────────────────────
@router.get("/quotes/{quote_id}/bom")
async def list_bom_items(
    quote_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    rows = (await db.execute(
        select(BomItem)
        .where(BomItem.quotation_id == _uuid.UUID(quote_id))
        .order_by(BomItem.seq)
    )).scalars().all()
    return {"data": [_bom_item_to_out(b) for b in rows]}


# ── BOM 항목 추가 ─────────────────────────────────────────────────────────────
@router.post("/quotes/{quote_id}/bom", status_code=201)
async def add_bom_item(
    quote_id: str,
    body: BomItemCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = await db.get(Quotation, _uuid.UUID(quote_id))
    if not q:
        raise HTTPException(404, "견적을 찾을 수 없습니다.")

    count_result = await db.execute(
        select(func.count(BomItem.id)).where(BomItem.quotation_id == _uuid.UUID(quote_id))
    )
    seq = (count_result.scalar() or 0) + 1

    item = BomItem(
        quotation_id=q.id,
        part_no=body.part_no,
        part_name=body.part_name,
        material=body.material,
        process=body.process,
        quantity=body.quantity,
        unit=body.unit,
        unit_price=body.unit_price,
        amount=body.unit_price * body.quantity,
        is_ai_generated=False,
        seq=seq,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return {"data": _bom_item_to_out(item)}


# ── BOM 항목 수정 ─────────────────────────────────────────────────────────────
@router.put("/quotes/{quote_id}/bom/{item_id}")
async def update_bom_item(
    quote_id: str,
    item_id: str,
    body: BomItemUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    item = await db.get(BomItem, _uuid.UUID(item_id))
    if not item or str(item.quotation_id) != quote_id:
        raise HTTPException(404, "BOM 항목을 찾을 수 없습니다.")

    if body.part_name is not None:
        item.part_name = body.part_name
    if body.material is not None:
        item.material = body.material
    if body.process is not None:
        item.process = body.process
    if body.quantity is not None:
        item.quantity = body.quantity
    if body.unit_price is not None:
        item.unit_price = body.unit_price
    item.amount = item.unit_price * item.quantity
    item.updated_at = datetime.now(timezone.utc)

    await db.commit()
    return {"data": _bom_item_to_out(item)}


# ── BOM 항목 삭제 ─────────────────────────────────────────────────────────────
@router.delete("/quotes/{quote_id}/bom/{item_id}", status_code=204)
async def delete_bom_item(
    quote_id: str,
    item_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    item = await db.get(BomItem, _uuid.UUID(item_id))
    if not item or str(item.quotation_id) != quote_id:
        raise HTTPException(404, "BOM 항목을 찾을 수 없습니다.")
    await db.delete(item)
    await db.commit()


# ── 승인 액션 ────────────────────────────────────────────────────────────────
@router.post("/quotes/{quote_id}/approval")
async def quotation_approval_action(
    quote_id: str,
    body: ApprovalActionBody,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = await db.get(Quotation, _uuid.UUID(quote_id))
    if not q:
        raise HTTPException(404, "견적을 찾을 수 없습니다.")

    now = datetime.now(timezone.utc)
    valid_transitions = {
        "submit":   ("draft",),
        "approve":  ("submitted",),
        "reject":   ("submitted",),
        "withdraw": ("submitted",),
    }
    allowed = valid_transitions.get(body.action, ())
    if q.status not in allowed:
        raise HTTPException(400, f"현재 상태 '{q.status}'에서 '{body.action}' 동작을 수행할 수 없습니다.")

    status_map = {
        "submit":   "submitted",
        "approve":  "approved",
        "reject":   "rejected",
        "withdraw": "draft",
    }
    q.status = status_map[body.action]
    if body.action == "submit":
        q.submitted_at = now
    elif body.action == "approve":
        q.approved_at = now
        q.approved_by = current_user.id
    elif body.action == "reject":
        q.reject_reason = body.comment
    q.updated_at = now

    history = QuotationApprovalHistory(
        quotation_id=q.id,
        action=body.action,
        actor_id=current_user.id,
        comment=body.comment,
    )
    db.add(history)
    await db.commit()
    return {"data": _quotation_to_out(q)}


# ── 승인 이력 조회 ────────────────────────────────────────────────────────────
@router.get("/quotes/{quote_id}/approval/history")
async def get_approval_history(
    quote_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    rows = (await db.execute(
        select(QuotationApprovalHistory)
        .where(QuotationApprovalHistory.quotation_id == _uuid.UUID(quote_id))
        .order_by(QuotationApprovalHistory.occurred_at)
    )).scalars().all()
    return {
        "data": [
            {
                "id": str(h.id),
                "quotation_id": str(h.quotation_id),
                "action": h.action,
                "actor_id": str(h.actor_id),
                "comment": h.comment,
                "occurred_at": h.occurred_at.isoformat() if h.occurred_at else "",
            }
            for h in rows
        ]
    }


# ── AI 견적 자동 산출 (Stub) ──────────────────────────────────────────────────
@router.post("/quotes/{quote_id}/auto-quote")
async def auto_quote(
    quote_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = await db.get(Quotation, _uuid.UUID(quote_id))
    if not q:
        raise HTTPException(404, "견적을 찾을 수 없습니다.")

    # Mock AI 견적 산출 — 실운영 시 XGBoost 모델 호출
    mock_lines = [
        {"process": "재료비",   "label_ko": "원자재 비용",  "quantity": q.quantity, "unit_price": 850000,  "seq": 1},
        {"process": "가공비",   "label_ko": "CNC 가공",      "quantity": q.quantity, "unit_price": 320000,  "seq": 2},
        {"process": "용접비",   "label_ko": "TIG 용접",      "quantity": q.quantity, "unit_price": 180000,  "seq": 3},
        {"process": "표면처리", "label_ko": "샌드블라스팅",  "quantity": q.quantity, "unit_price": 90000,   "seq": 4},
        {"process": "검사비",   "label_ko": "품질 검사",     "quantity": q.quantity, "unit_price": 60000,   "seq": 5},
    ]
    # 기존 원가 항목 삭제
    existing = (await db.execute(
        select(QuotationCostLine).where(QuotationCostLine.quotation_id == q.id)
    )).scalars().all()
    for e in existing:
        await db.delete(e)

    subtotal = 0
    for line_data in mock_lines:
        amount = line_data["unit_price"] * line_data["quantity"]
        subtotal += amount
        line = QuotationCostLine(
            quotation_id=q.id,
            process=line_data["process"],
            label_ko=line_data["label_ko"],
            quantity=line_data["quantity"],
            unit_price=line_data["unit_price"],
            amount=amount,
            is_ai_generated=True,
            seq=line_data["seq"],
        )
        db.add(line)

    total = int(subtotal * (1 + float(q.profit_rate) / 100))
    q.subtotal = subtotal
    q.total = total
    q.accuracy = 94.7
    q.accuracy_status = "high"
    q.bom_status = "generated"
    q.bom_version += 1
    q.needs_recalc = False
    q.updated_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(q, ["cost_lines"])
    return {
        "data": {
            **_quotation_to_out(q),
            "cost_lines": [_cost_line_to_out(c) for c in sorted(q.cost_lines, key=lambda x: x.seq)],
        }
    }


# ── AI 채팅 (Stub) ────────────────────────────────────────────────────────────
@router.post("/ai-chat")
async def quotation_ai_chat(
    body: QuotationAiChatRequest,
    _: User = Depends(get_current_user),
):
    session_id = body.session_id or str(_uuid.uuid4())
    context = f"[견적 {body.quotation_id}] " if body.quotation_id else ""
    answer = (
        f"{context}'{body.message}'에 대한 견적 분석 결과입니다. "
        "현재 RAG 연결 전 Mock 응답입니다. "
        "실제 운영 시 XGBoost + LangChain 분석 결과가 반환됩니다."
    )
    return {"data": {"answer": answer, "sources": [], "session_id": session_id}}
