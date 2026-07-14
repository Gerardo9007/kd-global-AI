from enum import Enum
from datetime import datetime
from pydantic import BaseModel


class CardStatus(str, Enum):
    normal   = "normal"
    warning  = "warning"
    critical = "critical"


class ProductionCard(BaseModel):
    value: int;    unit: str = "건";  progress: int
    status: CardStatus; trend: str;   target: int; label: str = "생산현황"


class QualityCard(BaseModel):
    value: str;    unit: str = "%";   status: CardStatus
    trend: str;    top_defect: str;   label: str = "불량률"


class EquipmentCard(BaseModel):
    value: str;    unit: str = "%";   status: CardStatus
    alarms: int;   total: int;        running: int; label: str = "설비가동률"


class ShipmentCard(BaseModel):
    value: int;    unit: str = "건";  delayed: int
    ontime: int;   progress: int;     status: CardStatus; label: str = "출하현황"


class DashboardSummary(BaseModel):
    production: ProductionCard
    quality:    QualityCard
    equipment:  EquipmentCard
    shipment:   ShipmentCard
    as_of:      str


class ProductionChartItem(BaseModel):
    label:  str
    value:  int
    target: int


class EquipmentItem(BaseModel):
    name:   str
    status: str
    line:   str
    uptime: int


class QualityTrendItem(BaseModel):
    label: str
    value: float


class ShipmentItem(BaseModel):
    order:    str
    customer: str
    item:     str
    due_date: str
    status:   str
    progress: int


class AlarmItem(BaseModel):
    id:             int
    type:           str
    equipment:      str
    lot:            str | None = None
    message:        str
    time:           str
    acked:          bool


# ── 응답 래퍼 (response_model 용) ────────────────────────────────────────────

class ProductionResponse(BaseModel):
    chart: list[ProductionChartItem]


class EquipmentResponse(BaseModel):
    items: list[EquipmentItem]


class QualityResponse(BaseModel):
    trend:     list[QualityTrendItem]
    threshold: float


class ShipmentResponse(BaseModel):
    schedule: list[ShipmentItem]


class AlarmListResponse(BaseModel):
    alarms: list[AlarmItem]


class AckResponse(BaseModel):
    success: bool
