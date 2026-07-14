from typing import Optional
from pydantic import BaseModel
from datetime import date, datetime


# ── 출하 품목 ──────────────────────────────────────────
class ShipmentItemCreate(BaseModel):
    product_id: Optional[str] = None
    lot_id: Optional[str] = None
    item_name: str
    quantity: float
    unit: str = "ea"
    weight_kg: Optional[float] = None
    note: Optional[str] = None


class ShipmentItemOut(BaseModel):
    id: str
    shipment_id: str
    product_id: Optional[str]
    lot_id: Optional[str]
    item_name: str
    quantity: float
    unit: str
    weight_kg: Optional[float]
    note: Optional[str]

    model_config = {"from_attributes": True}


# ── 출하 마스터 ────────────────────────────────────────
class ShipmentCreate(BaseModel):
    order_id: Optional[str] = None
    customer_id: str
    planned_date: date
    destination: str
    carrier: Optional[str] = None
    note: Optional[str] = None
    items: list[ShipmentItemCreate] = []


class ShipmentUpdate(BaseModel):
    planned_date: Optional[date] = None
    destination: Optional[str] = None
    carrier: Optional[str] = None
    tracking_no: Optional[str] = None
    note: Optional[str] = None


class ShipmentOut(BaseModel):
    id: str
    shipment_no: str
    customer_id: str
    customer_name: str
    order_id: Optional[str]
    planned_date: str
    actual_date: Optional[str]
    status: str
    carrier: Optional[str]
    tracking_no: Optional[str]
    destination: str
    item_count: int
    is_on_time: Optional[bool]
    note: Optional[str]
    created_at: str

    model_config = {"from_attributes": True}


class ShipmentDetailOut(ShipmentOut):
    items: list[ShipmentItemOut] = []
    quality_checks: list["QualityCheckOut"] = []


# ── 품질 게이트 ────────────────────────────────────────
class QualityCheckCreate(BaseModel):
    check_type: str
    item_name: str
    standard: Optional[str] = None
    result: str = "pending"
    note: Optional[str] = None


class QualityCheckUpdate(BaseModel):
    result: str
    note: Optional[str] = None


class QualityCheckOut(BaseModel):
    id: str
    shipment_id: str
    check_type: str
    item_name: str
    standard: Optional[str]
    result: str
    inspector_id: Optional[str]
    inspector_name: Optional[str]
    checked_at: Optional[str]
    note: Optional[str]

    model_config = {"from_attributes": True}


# ── 납기 실적 ──────────────────────────────────────────
class DeliveryPerformanceOut(BaseModel):
    period: str
    total_count: int
    on_time_count: int
    on_time_rate: float
    avg_delay_days: float
    target_rate: float = 95.0


# ── 출하 요약 KPI ──────────────────────────────────────
class ShipmentSummaryOut(BaseModel):
    today_planned: int
    delayed_count: int
    in_transit_count: int
    monthly_on_time_rate: float


# ── AI Chat ────────────────────────────────────────────
class AiChatRequest(BaseModel):
    message: str
    shipment_id: Optional[str] = None
    session_id: Optional[str] = None


class AiChatResponse(BaseModel):
    answer: str
    sources: list[str] = []
    session_id: str
