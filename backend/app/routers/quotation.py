"""M3 수주견적AI — 견적·도면 라우터"""
from __future__ import annotations

import asyncio
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.schemas.common import single_response, list_response
from app.schemas.quotation import (
    DrawingUploadRequest,
    CompleteUploadRequest,
    AnalyzeRequest,
    AnalysisJobResponse,
    QuotationCreate,
    QuotationUpdate,
    QuotationSubmit,
    QuotationApprove,
    QuotationReject,
    QuotationResponse,
    BomItemCreate,
    BomItemResponse,
)
from app.services import quotation_service as svc

router = APIRouter()

_SUPPORTED_MIME = {
    "application/dwg",
    "application/dxf",
    "application/pdf",
    "application/octet-stream",
    "image/vnd.dxf",
}
_MAX_FILE_SIZE = 500 * 1024 * 1024  # 500MB


# ── 도면 업로드 ───────────────────────────────────────────────────────────────

@router.post("/drawings/upload-url")
async def get_drawing_upload_url(
    req: DrawingUploadRequest,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """
    CAD 도면 presigned 멀티파트 업로드 URL 발급.
    MinIO/S3 Mock URL 반환 (MinIO 컨테이너 없는 환경에서도 동작).
    """
    # 파일 크기 검증
    if req.file_size > _MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail={"code": "PAYLOAD_TOO_LARGE", "message": "파일 크기가 500MB를 초과합니다."},
        )
    # MIME 타입 검증
    if req.content_type not in _SUPPORTED_MIME:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "INVALID_REQUEST",
                "message": f"지원하지 않는 파일 형식입니다. ({', '.join(_SUPPORTED_MIME)})",
            },
        )

    user_id = user.get("sub", str(uuid.uuid4()))
    tenant_id = user.get("tenant_id", str(uuid.uuid4()))
    drawing_id = str(uuid.uuid4())

    # presigned URL 생성
    upload_response = svc.generate_presigned_upload_url(req, drawing_id, user_id)

    # Drawing 레코드 생성 (status=uploading)
    await svc.create_drawing(
        db=db,
        req=req,
        s3_key=upload_response.s3_key,
        upload_id=upload_response.upload_id,
        user_id=user_id,
        tenant_id=tenant_id,
    )

    return single_response(upload_response.model_dump())


@router.post("/drawings/{drawing_id}/complete-upload")
async def complete_drawing_upload(
    drawing_id: str,
    req: CompleteUploadRequest,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """멀티파트 업로드 완료 통지 — drawing.status = uploaded"""
    drawing = await svc.get_drawing_or_404(db, drawing_id)
    drawing = await svc.mark_drawing_uploaded(db, drawing)
    return single_response({"drawing_id": str(drawing.id), "status": drawing.status})


# ── AI 도면 분석 ──────────────────────────────────────────────────────────────

@router.post("/drawings/{drawing_id}/analyze", status_code=202)
async def start_drawing_analysis(
    drawing_id: str,
    req: AnalyzeRequest,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """
    AI 도면 분석 비동기 작업 시작.
    Celery 워커가 있으면 task를 queue에 등록하고,
    없으면 asyncio.create_task() 로 직접 실행한다.
    """
    drawing = await svc.get_drawing_or_404(db, drawing_id)

    if drawing.status not in ("uploaded", "done") and not req.force_rerun:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "BUSINESS_RULE_VIOLATION",
                "message": f"도면 업로드가 완료되지 않았습니다. 현재 상태: {drawing.status}",
            },
        )

    # drawing_no, customer_id 업데이트
    if req.drawing_no:
        drawing.drawing_no = req.drawing_no
    if req.customer_id:
        try:
            drawing.customer_id = uuid.UUID(req.customer_id)
        except ValueError:
            pass
    drawing.status = "analyzing"
    drawing.updated_at = datetime.now(tz=timezone.utc)

    # Analysis Job 레코드 생성
    job = await svc.create_analysis_job(db, drawing_id)
    job_id = str(job.id)

    # Celery task 등록 시도 → 실패 시 asyncio fallback
    task_dispatched = False
    try:
        from app.tasks.analysis_tasks import analyze_drawing
        result = analyze_drawing.delay(drawing_id, job_id)
        task_dispatched = True
    except Exception:
        task_dispatched = False

    if not task_dispatched:
        # Celery 워커 없음 — FastAPI 내에서 비동기 실행
        from app.tasks.analysis_tasks import run_analysis_async
        asyncio.create_task(run_analysis_async(drawing_id, job_id))

    return single_response(
        AnalysisJobResponse(
            job_id=job_id,
            drawing_id=drawing_id,
            status="queued",
            overall_progress=0,
            estimated_duration_sec=8,
        ).model_dump()
    )


@router.get("/drawings/{drawing_id}/status")
async def get_drawing_analysis_status(
    drawing_id: str,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """가장 최근 분석 작업 상태 조회"""
    from sqlalchemy import select
    from app.models.quotation import DrawingAnalysisJob

    result = await db.execute(
        select(DrawingAnalysisJob)
        .where(DrawingAnalysisJob.drawing_id == uuid.UUID(drawing_id))
        .order_by(DrawingAnalysisJob.created_at.desc())
        .limit(1)
    )
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(
            status_code=404,
            detail={"code": "NOT_FOUND", "message": "분석 작업이 없습니다."},
        )
    return single_response(
        AnalysisJobResponse(
            job_id=str(job.id),
            drawing_id=drawing_id,
            status=job.status,
            overall_progress=job.overall_progress,
            started_at=job.started_at,
            completed_at=job.completed_at,
            error_message=job.error_message,
        ).model_dump()
    )


# ── 견적 (Quotation) ──────────────────────────────────────────────────────────

@router.get("/quotations")
async def list_quotations(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    status: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """견적 목록 조회 (페이지네이션 + 상태 필터)"""
    tenant_id = user.get("tenant_id", str(uuid.uuid4()))
    quotations, total = await svc.list_quotations(
        db, tenant_id=tenant_id, page=page, limit=limit, status=status
    )
    data = [_quotation_to_dict(q) for q in quotations]
    return list_response(data, total=total, page=page, limit=limit)


@router.post("/quotations", status_code=201)
async def create_quotation(
    req: QuotationCreate,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """
    견적 생성 — Mock XGBoost 원가 계산 후 저장.
    drawing_id 에 연결된 Feature 기반으로 원가를 추정한다.
    """
    user_id = user.get("sub", str(uuid.uuid4()))
    tenant_id = user.get("tenant_id", str(uuid.uuid4()))

    # drawing 존재 확인
    await svc.get_drawing_or_404(db, req.drawing_id)

    # Mock 원가 계산 (Feature 없으면 빈 리스트로 계산)
    features: list[dict] = []
    try:
        from app.core.config import settings as cfg
        import motor.motor_asyncio
        mongo_client = motor.motor_asyncio.AsyncIOMotorClient(cfg.MONGODB_URL)
        mongo_db = mongo_client.get_default_database()
        cursor = mongo_db.features.find({"drawing_id": req.drawing_id})
        features = await cursor.to_list(length=200)
        mongo_client.close()
    except Exception:
        features = []

    from app.adapters.cad_analyzer import _MOCK_FEATURES  # noqa: reuse mock data when empty
    if not features:
        # drawing 분석이 아직 안 됐거나 MongoDB 없는 환경 — Mock feature 사용
        features = list(_MOCK_FEATURES)

    # Mock 원가 계산
    complexity = 1.0 + len(features) * 0.05
    sus316_count = sum(1 for f in features if "316" in str(f.get("material", "")))
    complexity += sus316_count * 0.15

    _UNIT_PRICES = {
        "material":  {"label_ko": "재료비",      "base": 1_200_000},
        "laser_cut": {"label_ko": "레이저 커팅", "base": 350_000},
        "welding":   {"label_ko": "용접",        "base": 800_000},
        "machining": {"label_ko": "가공/밀링",   "base": 600_000},
        "surface":   {"label_ko": "표면처리",    "base": 250_000},
    }
    cost_lines = []
    subtotal = 0
    for process, info in _UNIT_PRICES.items():
        unit_price = int(info["base"] * complexity)
        amount = unit_price * req.quantity
        subtotal += amount
        cost_lines.append({
            "process": process,
            "label_ko": info["label_ko"],
            "quantity": req.quantity,
            "unit_price": unit_price,
            "amount": amount,
            "is_ai_generated": True,
        })

    quotation = await svc.create_quotation(
        db=db,
        req=req,
        cost_lines=cost_lines,
        subtotal=subtotal,
        accuracy=9.2,
        user_id=user_id,
        tenant_id=tenant_id,
    )
    return single_response(_quotation_to_dict(quotation))


@router.get("/quotations/{quotation_id}")
async def get_quotation(
    quotation_id: str,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """견적 상세 조회"""
    q = await svc.get_quotation_or_404(db, quotation_id)
    return single_response(_quotation_to_dict(q))


@router.put("/quotations/{quotation_id}")
async def update_quotation(
    quotation_id: str,
    req: QuotationUpdate,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """견적 수정 (이윤율·메모·납기일)"""
    q = await svc.get_quotation_or_404(db, quotation_id)
    if q.status not in ("draft",):
        raise HTTPException(
            status_code=409,
            detail={"code": "CONFLICT", "message": "draft 상태의 견적만 수정할 수 있습니다."},
        )
    q = await svc.update_quotation(db, q, req)
    return single_response(_quotation_to_dict(q))


@router.post("/quotations/{quotation_id}/submit")
async def submit_quotation(
    quotation_id: str,
    req: QuotationSubmit = QuotationSubmit(),
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """견적 결재 제출"""
    q = await svc.get_quotation_or_404(db, quotation_id)
    q = await svc.submit_quotation(db, q)
    return single_response(_quotation_to_dict(q))


@router.post("/quotations/{quotation_id}/approve")
async def approve_quotation(
    quotation_id: str,
    req: QuotationApprove,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """견적 승인 (BR-4: 이윤율 < 15% 시 사유 필수)"""
    q = await svc.get_quotation_or_404(db, quotation_id)
    approver_id = user.get("sub", str(uuid.uuid4()))
    q = await svc.approve_quotation(
        db, q,
        approver_id=approver_id,
        comment=req.comment,
        low_margin_reason=req.low_margin_reason,
    )
    return single_response(_quotation_to_dict(q))


@router.post("/quotations/{quotation_id}/reject")
async def reject_quotation(
    quotation_id: str,
    req: QuotationReject,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """견적 반려 (사유 필수)"""
    q = await svc.get_quotation_or_404(db, quotation_id)
    q = await svc.reject_quotation(db, q, reject_reason=req.reject_reason)
    return single_response(_quotation_to_dict(q))


# ── BOM ───────────────────────────────────────────────────────────────────────

@router.get("/quotations/{quotation_id}/bom")
async def get_bom(
    quotation_id: str,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """견적 BOM(원가 라인) 목록 조회"""
    await svc.get_quotation_or_404(db, quotation_id)
    items = await svc.list_bom_items(db, quotation_id)
    data = [_bom_item_to_dict(i) for i in items]
    return list_response(data, total=len(data))


@router.post("/quotations/{quotation_id}/bom", status_code=201)
async def add_bom_item(
    quotation_id: str,
    req: BomItemCreate,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """BOM 항목 수동 추가"""
    await svc.get_quotation_or_404(db, quotation_id)
    item = await svc.add_bom_item(
        db=db,
        quotation_id=quotation_id,
        process=req.process,
        label_ko=req.label_ko,
        quantity=req.quantity,
        unit_price=req.unit_price,
    )
    return single_response(_bom_item_to_dict(item))


# ── 헬퍼 ──────────────────────────────────────────────────────────────────────

def _quotation_to_dict(q) -> dict:
    return {
        "id": str(q.id),
        "quote_no": q.quote_no,
        "drawing_id": str(q.drawing_id) if q.drawing_id else None,
        "customer_id": str(q.customer_id),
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
        "needs_recalc": q.needs_recalc,
        "notes": q.notes,
        "delivery_date": q.delivery_date.isoformat() if q.delivery_date else None,
        "submitted_at": q.submitted_at.isoformat() if q.submitted_at else None,
        "approved_at": q.approved_at.isoformat() if q.approved_at else None,
        "approved_by": str(q.approved_by) if q.approved_by else None,
        "reject_reason": q.reject_reason,
        "low_margin_reason": q.low_margin_reason,
        "created_by": str(q.created_by),
        "created_at": q.created_at.isoformat(),
        "updated_at": q.updated_at.isoformat(),
        "cost_lines": [_bom_item_to_dict(i) for i in (q.cost_lines or [])],
    }


def _bom_item_to_dict(i) -> dict:
    return {
        "id": str(i.id),
        "quotation_id": str(i.quotation_id),
        "process": i.process,
        "label_ko": i.label_ko,
        "quantity": i.quantity,
        "unit_price": i.unit_price,
        "amount": i.amount,
        "is_ai_generated": i.is_ai_generated,
        "corrected_by": str(i.corrected_by) if i.corrected_by else None,
        "corrected_at": i.corrected_at.isoformat() if i.corrected_at else None,
        "correction_reason": i.correction_reason,
        "seq": i.seq,
    }
