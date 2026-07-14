"""M5 설비 모니터링 Pydantic 스키마"""
from __future__ import annotations

import uuid
from datetime import datetime, date
from typing import Optional, Literal
from pydantic import BaseModel, Field


# ── 설비 마스터 ──────────────────────────────────────────────────

class EquipmentResponse(BaseModel):
    id: str
    code: str
    name: str
    line: str
    type: str
    status: Literal["running", "idle", "alarm", "offline", "maintenance"]
    ip_address: Optional[str] = None
    modbus_unit_id: Optional[int] = None
    created_at: datetime
    latest_metrics: Optional[dict] = None
    alarm_count: int = 0
    utilization: float = 0.0      # 당일 가동률 %
    last_seen: Optional[datetime] = None

    model_config = {"from_attributes": True}


class EquipmentSummary(BaseModel):
    id: str
    name: str
    type: str
    line: str
    status: Literal["running", "idle", "alarm", "offline", "maintenance"]
    utilization: float = 0.0
    latest_metrics: Optional[dict] = None
    alarm_count: int = 0
    last_seen: Optional[datetime] = None


# ── 공정실적 ──────────────────────────────────────────────────────

class ProcessRecordCreate(BaseModel):
    lot_no: str
    equipment_id: str
    process_step: str
    actual_qty: int = Field(ge=0)
    defect_qty: int = Field(ge=0, default=0)
    defect_reason: Optional[str] = None
    order_no: Optional[str] = None
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    notes: Optional[str] = None
    client_request_id: str  # 24h 멱등성 키


class ProcessRecordResponse(BaseModel):
    id: uuid.UUID
    lot_no: str
    order_no: Optional[str] = None
    equipment_id: str
    process_step: str
    operator_id: str
    started_at: datetime
    ended_at: Optional[datetime] = None
    actual_qty: int
    defect_qty: int
    defect_rate: Optional[float] = None
    defect_reason: Optional[str] = None
    status: str
    notes: Optional[str] = None
    client_request_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ProcessRecordSummaryItem(BaseModel):
    process_step: str
    total_qty: int
    defect_qty: int
    defect_rate: float
    record_count: int


# ── OEE ───────────────────────────────────────────────────────────

class OEEResponse(BaseModel):
    equipment_id: str
    date: date
    availability: Optional[float] = None
    performance: Optional[float] = None
    quality: Optional[float] = None
    oee: Optional[float] = None
    planned_time: float = 0.0
    actual_time: float = 0.0
    total_qty: int = 0
    defect_qty: int = 0
    reason: Optional[str] = None  # "TARGET_NOT_SET" 등


# ── IoT 메트릭 ────────────────────────────────────────────────────

class IoTMetricResponse(BaseModel):
    equipment_id: str
    recorded_at: datetime
    temperature: Optional[float] = None
    pressure: Optional[float] = None
    current: Optional[float] = None
    speed: Optional[float] = None
    is_running: bool = False
    raw_status: str = "idle"


# ── 알람 ─────────────────────────────────────────────────────────

class EquipmentAlarmResponse(BaseModel):
    id: uuid.UUID
    equipment_id: str
    alarm_code: str
    level: str
    message: str
    occurred_at: datetime
    resolved_at: Optional[datetime] = None
    resolved_by: Optional[str] = None
    ack: bool = False
    ack_by: Optional[str] = None
    ack_at: Optional[datetime] = None
    ack_note: Optional[str] = None

    model_config = {"from_attributes": True}


class AlarmAckRequest(BaseModel):
    ack_note: Optional[str] = None


# ── IoT 내부 API ──────────────────────────────────────────────────

class IoTMetricBatchRequest(BaseModel):
    gateway_id: str = "GW-MOCK-01"
    batch: list[IoTMetricResponse]


class IoTStatusResponse(BaseModel):
    equipment: list[dict]
    total: int
    online: int
    offline: int
    adapter: str = "MockPLCAdapter"
