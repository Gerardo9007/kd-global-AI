"""M3 수주견적AI — Pydantic v2 요청/응답 스키마"""
from __future__ import annotations

import uuid
from datetime import datetime, date
from typing import Any

from pydantic import BaseModel, Field


# ── 도면 (Drawing) ────────────────────────────────────────────────────────────

class DrawingUploadRequest(BaseModel):
    filename: str = Field(..., description="업로드할 파일명 (예: DWG-C-051.dwg)")
    file_size: int = Field(..., description="파일 크기 (bytes, 최대 500MB)")
    content_type: str = Field(..., description="MIME 타입 (application/dwg|pdf|dxf)")
    customer_id: str | None = Field(None, description="고객 UUID")


class PartUploadUrl(BaseModel):
    part_number: int
    presigned_url: str
    expires_in: int = 3600


class DrawingUploadResponse(BaseModel):
    drawing_id: str
    upload_id: str
    chunk_size: int
    parts: list[PartUploadUrl]
    s3_key: str
    complete_url: str


class CompleteUploadRequest(BaseModel):
    upload_id: str
    parts: list[dict[str, Any]] = Field(..., description="[{part_number, etag}, ...]")


class DrawingResponse(BaseModel):
    id: str
    drawing_no: str | None
    file_key: str
    filename: str
    file_size: int
    mime_type: str
    status: str
    created_by: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# ── 분석 작업 (AnalysisJob) ───────────────────────────────────────────────────

class AnalyzeRequest(BaseModel):
    drawing_no: str = Field(..., description="도면 번호")
    customer_id: str = Field(..., description="고객 UUID")
    notes: str | None = None
    force_rerun: bool = False


class AnalysisJobResponse(BaseModel):
    job_id: str
    drawing_id: str
    status: str
    overall_progress: int = 0
    estimated_duration_sec: int = 8
    started_at: datetime | None = None
    completed_at: datetime | None = None
    error_message: str | None = None


# ── BOM 항목 (Cost Line) ──────────────────────────────────────────────────────

class BomItemCreate(BaseModel):
    process: str = Field(..., description="공정 코드 (material|laser_cut|welding|machining|surface)")
    label_ko: str
    quantity: int = 1
    unit_price: int = 0


class BomItemResponse(BaseModel):
    id: str
    quotation_id: str
    process: str
    label_ko: str
    quantity: int
    unit_price: int
    amount: int
    is_ai_generated: bool
    corrected_by: str | None = None
    corrected_at: datetime | None = None
    correction_reason: str | None = None
    seq: int = 0

    model_config = {"from_attributes": True}


# ── 견적 (Quotation) ──────────────────────────────────────────────────────────

class QuotationCreate(BaseModel):
    drawing_id: str = Field(..., description="Drawing UUID")
    customer_id: str = Field(..., description="고객 UUID")
    customer_name: str = Field(..., description="고객명")
    quantity: int = Field(1, ge=1)
    profit_rate: float | None = Field(None, description="이윤율(%). 미지정 시 18.0%")
    delivery_date: date | None = None
    notes: str | None = None


class QuotationUpdate(BaseModel):
    profit_rate: float | None = None
    notes: str | None = None
    delivery_date: date | None = None


class QuotationSubmit(BaseModel):
    comment: str | None = None


class QuotationApprove(BaseModel):
    comment: str | None = None
    low_margin_reason: str | None = Field(
        None, description="BR-4: 이윤율 < 15% 시 필수 입력"
    )


class QuotationReject(BaseModel):
    reject_reason: str = Field(..., description="반려 사유 (필수)")


class QuotationResponse(BaseModel):
    id: str
    quote_no: str
    drawing_id: str | None = None
    customer_id: str
    customer_name: str
    quantity: int
    status: str
    profit_rate: float
    subtotal: int
    total: int
    accuracy: float | None = None
    accuracy_status: str | None = None
    bom_status: str
    bom_version: int
    needs_recalc: bool
    notes: str | None = None
    delivery_date: date | None = None
    submitted_at: datetime | None = None
    approved_at: datetime | None = None
    approved_by: str | None = None
    reject_reason: str | None = None
    low_margin_reason: str | None = None
    created_by: str
    created_at: datetime
    updated_at: datetime
    cost_lines: list[BomItemResponse] = []

    model_config = {"from_attributes": True}
