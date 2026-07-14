from typing import Optional
from pydantic import BaseModel


# ── Drawing ──────────────────────────────────────────────────────────────────

class DrawingOut(BaseModel):
    id: str
    drawing_no: Optional[str]
    filename: str
    file_size: int
    mime_type: str
    status: str
    customer_id: Optional[str]
    created_at: str

    model_config = {"from_attributes": True}


# ── Analysis Job ──────────────────────────────────────────────────────────────

class AnalysisJobOut(BaseModel):
    id: str
    drawing_id: str
    status: str
    overall_progress: int
    started_at: Optional[str]
    completed_at: Optional[str]
    error_message: Optional[str]
    created_at: str

    model_config = {"from_attributes": True}


# ── Analysis Result ───────────────────────────────────────────────────────────

class AnalysisResultOut(BaseModel):
    id: str
    drawing_id: str
    job_id: Optional[str]
    features: Optional[dict]
    ml_score: Optional[float]
    estimated_cost: Optional[int]
    confidence: Optional[float]
    created_at: str

    model_config = {"from_attributes": True}


# ── Cost Line ─────────────────────────────────────────────────────────────────

class CostLineOut(BaseModel):
    id: str
    process: str
    label_ko: str
    quantity: int
    unit_price: int
    amount: int
    is_ai_generated: bool
    seq: int

    model_config = {"from_attributes": True}


class CostLineUpdate(BaseModel):
    unit_price: Optional[int] = None
    quantity: Optional[int] = None
    correction_reason: Optional[str] = None


# ── BOM Item ──────────────────────────────────────────────────────────────────

class BomItemOut(BaseModel):
    id: str
    quotation_id: str
    part_no: str
    part_name: str
    material: Optional[str]
    process: Optional[str]
    quantity: int
    unit: str
    unit_price: int
    amount: int
    is_ai_generated: bool
    seq: int

    model_config = {"from_attributes": True}


class BomItemCreate(BaseModel):
    part_no: str
    part_name: str
    material: Optional[str] = None
    process: Optional[str] = None
    quantity: int = 1
    unit: str = "ea"
    unit_price: int = 0


class BomItemUpdate(BaseModel):
    part_name: Optional[str] = None
    material: Optional[str] = None
    process: Optional[str] = None
    quantity: Optional[int] = None
    unit_price: Optional[int] = None


# ── Quotation ─────────────────────────────────────────────────────────────────

class QuotationCreate(BaseModel):
    customer_name: str
    quantity: int = 1
    drawing_id: Optional[str] = None
    profit_rate: float = 18.0
    notes: Optional[str] = None
    delivery_date: Optional[str] = None


class QuotationUpdate(BaseModel):
    customer_name: Optional[str] = None
    quantity: Optional[int] = None
    profit_rate: Optional[float] = None
    notes: Optional[str] = None
    delivery_date: Optional[str] = None
    status: Optional[str] = None


class QuotationOut(BaseModel):
    id: str
    quote_no: str
    drawing_id: Optional[str]
    customer_name: str
    quantity: int
    status: str
    profit_rate: float
    subtotal: int
    total: int
    accuracy: Optional[float]
    accuracy_status: Optional[str]
    bom_status: str
    bom_version: int
    notes: Optional[str]
    delivery_date: Optional[str]
    submitted_at: Optional[str]
    approved_at: Optional[str]
    reject_reason: Optional[str]
    created_at: str
    updated_at: str

    model_config = {"from_attributes": True}


class QuotationDetailOut(QuotationOut):
    cost_lines: list[CostLineOut] = []
    bom_items: list[BomItemOut] = []


class QuotationListOut(BaseModel):
    data: list[QuotationOut]
    total: int
    page: int
    page_size: int


# ── Approval ──────────────────────────────────────────────────────────────────

class ApprovalActionBody(BaseModel):
    action: str  # submit | approve | reject | withdraw
    comment: Optional[str] = None


class ApprovalHistoryOut(BaseModel):
    id: str
    quotation_id: str
    action: str
    actor_id: str
    comment: Optional[str]
    occurred_at: str

    model_config = {"from_attributes": True}


# ── AI Chat ───────────────────────────────────────────────────────────────────

class QuotationAiChatRequest(BaseModel):
    message: str
    quotation_id: Optional[str] = None
    session_id: Optional[str] = None


class QuotationAiChatResponse(BaseModel):
    answer: str
    sources: list[str] = []
    session_id: str
