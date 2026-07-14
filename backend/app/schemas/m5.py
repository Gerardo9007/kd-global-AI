from typing import Optional
from pydantic import BaseModel


# ── OEE ──────────────────────────────────────────────────────────────────────

class OEEOut(BaseModel):
    availability: float
    performance: float
    quality: float
    oee: float
    target_not_set: bool

    model_config = {"from_attributes": True}


# ── Threshold ─────────────────────────────────────────────────────────────────

class ThresholdOut(BaseModel):
    metric_type: str
    warn_min: Optional[float]
    warn_max: Optional[float]
    crit_min: Optional[float]
    crit_max: Optional[float]

    model_config = {"from_attributes": True}


class ThresholdUpdate(BaseModel):
    warn_min: Optional[float] = None
    warn_max: Optional[float] = None
    crit_min: Optional[float] = None
    crit_max: Optional[float] = None


# ── Equipment ─────────────────────────────────────────────────────────────────

class EquipmentOut(BaseModel):
    id: str
    code: str
    name: str
    line_id: str
    type: str
    status: str
    last_seen_at: Optional[str]
    is_online: bool
    latest_metrics: dict[str, float]
    oee: Optional[OEEOut]

    model_config = {"from_attributes": True}


class EquipmentDetailOut(EquipmentOut):
    thresholds: list[ThresholdOut]


# ── Metrics ───────────────────────────────────────────────────────────────────

class MetricPointOut(BaseModel):
    recorded_at: str
    value: float
    unit: Optional[str]


class MetricSeriesOut(BaseModel):
    equipment_id: str
    metric_type: str
    points: list[MetricPointOut]


# ── ProcessRecord ─────────────────────────────────────────────────────────────

class ProcessRecordCreate(BaseModel):
    lot_id: str
    process_code: str
    line_id: str
    equipment_id: Optional[str] = None
    qty_total: float
    qty_defect: float = 0.0
    note: Optional[str] = None
    client_request_id: Optional[str] = None


class ProcessRecordUpdate(BaseModel):
    status: Optional[str] = None
    qty_defect: Optional[float] = None
    ended_at: Optional[str] = None
    note: Optional[str] = None


class ProcessRecordOut(BaseModel):
    id: str
    lot_id: str
    process_code: str
    line_id: str
    equipment_code: Optional[str]
    operator_name: str
    qty_total: float
    qty_defect: float
    defect_rate: Optional[float]
    status: str
    started_at: str
    ended_at: Optional[str]
    note: Optional[str]
    defect_warning: bool

    model_config = {"from_attributes": True}


class ProcessRecordListOut(BaseModel):
    items: list[ProcessRecordOut]
    next_cursor: Optional[str]
    total: int


class ProcessSummaryOut(BaseModel):
    process_code: str
    qty_target: float
    qty_actual: float
    achievement_rate: float
    defect_rate: float
    period: str


# ── Alarm ─────────────────────────────────────────────────────────────────────

class AlarmOut(BaseModel):
    id: str
    equipment_id: str
    equipment_name: str
    alarm_type: str
    severity: str
    message: str
    metric_type: Optional[str]
    metric_value: Optional[float]
    triggered_at: str
    acked_at: Optional[str]
    acked_by_name: Optional[str]
    is_active: bool

    model_config = {"from_attributes": True}


class AlarmAckOut(BaseModel):
    id: str
    acked_at: str
    acked_by_name: str


# ── IoT Ingest ────────────────────────────────────────────────────────────────

class MetricPayload(BaseModel):
    equipment_id: str
    metric_type: str
    value: float
    unit: Optional[str] = None
    recorded_at: Optional[str] = None


class IoTIngestRequest(BaseModel):
    metrics: list[MetricPayload]


class IoTIngestResponse(BaseModel):
    accepted: int
    rejected: int
    alarms_triggered: int


# ── AI Optimize ───────────────────────────────────────────────────────────────

class AIOptimizeRequest(BaseModel):
    message: str
    equipment_id: Optional[str] = None
    process_code: Optional[str] = None
    session_id: Optional[str] = None


class AIOptimizeSuggestion(BaseModel):
    parameter: str
    current_value: Optional[str]
    suggested_value: str
    reason: str


class AIOptimizeResponse(BaseModel):
    answer: str
    suggestions: list[AIOptimizeSuggestion]
    session_id: str
