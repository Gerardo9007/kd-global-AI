"""M3 수주견적AI — 비즈니스 로직 서비스"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.quotation import Drawing, DrawingAnalysisJob, Quotation, BomItem
from app.schemas.quotation import (
    DrawingUploadRequest, DrawingUploadResponse, PartUploadUrl,
    QuotationCreate, QuotationUpdate,
)
from app.core.config import settings


# ── 견적 번호 자동채번 ─────────────────────────────────────────────────────────

async def _next_quote_no(db: AsyncSession) -> str:
    """QUO-YYYY-NNNN 형식 견적 번호 채번"""
    year = datetime.now(tz=timezone.utc).year
    prefix = f"QUO-{year}-"
    result = await db.execute(
        select(func.count()).where(Quotation.quote_no.like(f"{prefix}%"))
    )
    count = result.scalar_one() + 1
    return f"{prefix}{count:04d}"


# ── Presigned URL (Mock MinIO) ────────────────────────────────────────────────

def generate_presigned_upload_url(
    req: DrawingUploadRequest, drawing_id: str, user_id: str
) -> DrawingUploadResponse:
    """
    MinIO/S3 presigned URL을 생성한다.
    MinIO 미설치 환경에서는 Mock URL을 반환한다.

    환경변수 MINIO_ENDPOINT 가 설정되면 실제 boto3 presigned URL 생성을 시도한다.
    """
    from app.core.config import settings as cfg

    endpoint = getattr(cfg, "MINIO_ENDPOINT", None)
    bucket = getattr(cfg, "MINIO_BUCKET_DRAWINGS", "drawings")

    year = datetime.now(tz=timezone.utc).year
    month = datetime.now(tz=timezone.utc).month
    s3_key = f"drawings/{year}/{month:02d}/{drawing_id}/{req.filename}"
    upload_id = str(uuid.uuid4())
    chunk_size = 5 * 1024 * 1024  # 5MB

    # 파일을 5MB 청크로 나눈 파트 수 계산 (최소 1)
    num_parts = max(1, (req.file_size + chunk_size - 1) // chunk_size)

    if endpoint:
        # boto3 presigned URL 생성 시도
        try:
            import boto3
            from botocore.client import Config

            s3 = boto3.client(
                "s3",
                endpoint_url=endpoint,
                aws_access_key_id=getattr(cfg, "MINIO_ACCESS_KEY", "minioadmin"),
                aws_secret_access_key=getattr(cfg, "MINIO_SECRET_KEY", "minioadmin"),
                config=Config(signature_version="s3v4"),
            )
            # 멀티파트 업로드 시작
            resp = s3.create_multipart_upload(
                Bucket=bucket, Key=s3_key, ContentType=req.content_type
            )
            real_upload_id = resp["UploadId"]
            parts = []
            for i in range(1, num_parts + 1):
                url = s3.generate_presigned_url(
                    "upload_part",
                    Params={
                        "Bucket": bucket,
                        "Key": s3_key,
                        "UploadId": real_upload_id,
                        "PartNumber": i,
                    },
                    ExpiresIn=3600,
                )
                parts.append(PartUploadUrl(part_number=i, presigned_url=url, expires_in=3600))

            return DrawingUploadResponse(
                drawing_id=drawing_id,
                upload_id=real_upload_id,
                chunk_size=chunk_size,
                parts=parts,
                s3_key=s3_key,
                complete_url=f"/api/v1/drawings/{drawing_id}/complete-upload",
            )
        except Exception:
            pass  # boto3 실패 → Mock URL fallback

    # Mock URL (MinIO 미설치 또는 boto3 실패)
    mock_base = f"http://localhost:9000/{bucket}/{s3_key}"
    parts = [
        PartUploadUrl(
            part_number=i,
            presigned_url=f"{mock_base}?partNumber={i}&uploadId={upload_id}",
            expires_in=3600,
        )
        for i in range(1, num_parts + 1)
    ]
    return DrawingUploadResponse(
        drawing_id=drawing_id,
        upload_id=upload_id,
        chunk_size=chunk_size,
        parts=parts,
        s3_key=s3_key,
        complete_url=f"/api/v1/drawings/{drawing_id}/complete-upload",
    )


# ── Drawing CRUD ──────────────────────────────────────────────────────────────

async def create_drawing(
    db: AsyncSession,
    req: DrawingUploadRequest,
    s3_key: str,
    upload_id: str,
    user_id: str,
    tenant_id: str,
) -> Drawing:
    drawing = Drawing(
        file_key=s3_key,
        filename=req.filename,
        file_size=req.file_size,
        mime_type=req.content_type,
        status="uploading",
        customer_id=uuid.UUID(req.customer_id) if req.customer_id else None,
        upload_id=upload_id,
        created_by=uuid.UUID(user_id),
        tenant_id=uuid.UUID(tenant_id),
    )
    db.add(drawing)
    await db.flush()
    return drawing


async def get_drawing_or_404(db: AsyncSession, drawing_id: str) -> Drawing:
    result = await db.execute(
        select(Drawing).where(Drawing.id == uuid.UUID(drawing_id))
    )
    drawing = result.scalar_one_or_none()
    if not drawing:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "도면을 찾을 수 없습니다."})
    return drawing


async def mark_drawing_uploaded(db: AsyncSession, drawing: Drawing) -> Drawing:
    drawing.status = "uploaded"
    drawing.updated_at = datetime.now(tz=timezone.utc)
    await db.flush()
    return drawing


# ── Analysis Job CRUD ─────────────────────────────────────────────────────────

async def create_analysis_job(
    db: AsyncSession,
    drawing_id: str,
    celery_task_id: str | None = None,
) -> DrawingAnalysisJob:
    job = DrawingAnalysisJob(
        drawing_id=uuid.UUID(drawing_id),
        celery_task_id=celery_task_id,
        status="queued",
        overall_progress=0,
    )
    db.add(job)
    await db.flush()
    return job


async def get_analysis_job_or_404(db: AsyncSession, job_id: str) -> DrawingAnalysisJob:
    result = await db.execute(
        select(DrawingAnalysisJob).where(DrawingAnalysisJob.id == uuid.UUID(job_id))
    )
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(
            status_code=404,
            detail={"code": "NOT_FOUND", "message": "분석 작업을 찾을 수 없습니다."},
        )
    return job


# ── Quotation CRUD ────────────────────────────────────────────────────────────

async def create_quotation(
    db: AsyncSession,
    req: QuotationCreate,
    cost_lines: list[dict],
    subtotal: int,
    accuracy: float,
    user_id: str,
    tenant_id: str,
) -> Quotation:
    profit_rate = req.profit_rate if req.profit_rate is not None else 18.0
    total = int(subtotal * (1 + profit_rate / 100))
    accuracy_status = "warning" if accuracy > 5.0 else "normal"   # BR-1

    quote_no = await _next_quote_no(db)

    quotation = Quotation(
        quote_no=quote_no,
        drawing_id=uuid.UUID(req.drawing_id) if req.drawing_id else None,
        customer_id=uuid.UUID(req.customer_id),
        customer_name=req.customer_name,
        quantity=req.quantity,
        status="draft",
        profit_rate=profit_rate,
        subtotal=subtotal,
        total=total,
        accuracy=accuracy,
        accuracy_status=accuracy_status,
        delivery_date=req.delivery_date,
        notes=req.notes,
        created_by=uuid.UUID(user_id),
        tenant_id=uuid.UUID(tenant_id),
    )
    db.add(quotation)
    await db.flush()

    # 원가 라인 저장
    for seq, line in enumerate(cost_lines):
        item = BomItem(
            quotation_id=quotation.id,
            process=line["process"],
            label_ko=line["label_ko"],
            quantity=line["quantity"],
            unit_price=line["unit_price"],
            amount=line["amount"],
            is_ai_generated=line.get("is_ai_generated", True),
            seq=seq,
        )
        db.add(item)

    await db.flush()
    return quotation


async def get_quotation_or_404(db: AsyncSession, quotation_id: str) -> Quotation:
    result = await db.execute(
        select(Quotation)
        .options(selectinload(Quotation.cost_lines))
        .where(Quotation.id == uuid.UUID(quotation_id))
    )
    q = result.scalar_one_or_none()
    if not q:
        raise HTTPException(
            status_code=404,
            detail={"code": "NOT_FOUND", "message": "견적을 찾을 수 없습니다."},
        )
    return q


async def list_quotations(
    db: AsyncSession,
    tenant_id: str,
    page: int = 1,
    limit: int = 20,
    status: str | None = None,
) -> tuple[list[Quotation], int]:
    base = select(Quotation).where(Quotation.tenant_id == uuid.UUID(tenant_id))
    if status:
        base = base.where(Quotation.status == status)

    count_result = await db.execute(select(func.count()).select_from(base.subquery()))
    total = count_result.scalar_one()

    rows_result = await db.execute(
        base.options(selectinload(Quotation.cost_lines))
        .order_by(Quotation.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
    )
    quotations = list(rows_result.scalars().all())
    return quotations, total


async def update_quotation(
    db: AsyncSession, quotation: Quotation, req: QuotationUpdate
) -> Quotation:
    if req.profit_rate is not None:
        quotation.profit_rate = req.profit_rate
        quotation.total = int(quotation.subtotal * (1 + req.profit_rate / 100))
    if req.notes is not None:
        quotation.notes = req.notes
    if req.delivery_date is not None:
        quotation.delivery_date = req.delivery_date
    quotation.updated_at = datetime.now(tz=timezone.utc)
    await db.flush()
    return quotation


async def submit_quotation(db: AsyncSession, quotation: Quotation) -> Quotation:
    if quotation.status != "draft":
        raise HTTPException(
            status_code=409,
            detail={"code": "CONFLICT", "message": "draft 상태의 견적만 제출할 수 있습니다."},
        )
    quotation.status = "submitted"
    quotation.submitted_at = datetime.now(tz=timezone.utc)
    quotation.updated_at = datetime.now(tz=timezone.utc)
    await db.flush()
    return quotation


async def approve_quotation(
    db: AsyncSession,
    quotation: Quotation,
    approver_id: str,
    comment: str | None,
    low_margin_reason: str | None,
) -> Quotation:
    if quotation.status != "submitted":
        raise HTTPException(
            status_code=409,
            detail={"code": "CONFLICT", "message": "submitted 상태의 견적만 승인할 수 있습니다."},
        )
    # BR-4: 이윤율 < 15% 시 low_margin_reason 필수
    if float(quotation.profit_rate) < 15.0 and not low_margin_reason:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "BUSINESS_RULE_VIOLATION",
                "message": "이윤율이 15% 미만입니다. 승인 사유(low_margin_reason)를 입력해 주세요. (BR-4)",
            },
        )
    quotation.status = "approved"
    quotation.approved_at = datetime.now(tz=timezone.utc)
    quotation.approved_by = uuid.UUID(approver_id)
    quotation.low_margin_reason = low_margin_reason
    quotation.updated_at = datetime.now(tz=timezone.utc)
    await db.flush()
    return quotation


async def reject_quotation(
    db: AsyncSession,
    quotation: Quotation,
    reject_reason: str,
) -> Quotation:
    if quotation.status not in ("submitted", "draft"):
        raise HTTPException(
            status_code=409,
            detail={"code": "CONFLICT", "message": "draft 또는 submitted 상태의 견적만 반려할 수 있습니다."},
        )
    quotation.status = "rejected"
    quotation.reject_reason = reject_reason
    quotation.updated_at = datetime.now(tz=timezone.utc)
    await db.flush()
    return quotation


# ── BOM Items ─────────────────────────────────────────────────────────────────

async def list_bom_items(db: AsyncSession, quotation_id: str) -> list[BomItem]:
    result = await db.execute(
        select(BomItem)
        .where(BomItem.quotation_id == uuid.UUID(quotation_id))
        .order_by(BomItem.seq)
    )
    return list(result.scalars().all())


async def add_bom_item(
    db: AsyncSession,
    quotation_id: str,
    process: str,
    label_ko: str,
    quantity: int,
    unit_price: int,
) -> BomItem:
    # 현재 마지막 seq 조회
    seq_result = await db.execute(
        select(func.max(BomItem.seq)).where(BomItem.quotation_id == uuid.UUID(quotation_id))
    )
    max_seq = seq_result.scalar_one() or 0

    item = BomItem(
        quotation_id=uuid.UUID(quotation_id),
        process=process,
        label_ko=label_ko,
        quantity=quantity,
        unit_price=unit_price,
        amount=quantity * unit_price,
        is_ai_generated=False,
        seq=max_seq + 1,
    )
    db.add(item)
    await db.flush()
    return item
