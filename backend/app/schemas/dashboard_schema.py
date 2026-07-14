"""M1 AI 대시보드 — Pydantic 스키마 (Step 3)"""
from __future__ import annotations

import uuid
from datetime import datetime
from enum import Enum
from typing import Optional, List

from pydantic import BaseModel


# ── 공통 ──────────────────────────────────────────────────────────────────────

class KPIStatus(str, Enum):
    normal   = "normal"
    warning  = "warning"
    critical = "critical"


# ── KPI 카드 ──────────────────────────────────────────────────────────────────

class KPICardData(BaseModel):
    value:  float
    unit:   str
    status: KPIStatus
    trend:  float        # 전일 대비 변화율 (%)
    as_of:  datetime


class DashboardSummaryResponse(BaseModel):
    production: KPICardData
    quality:    KPICardData
    equipment:  KPICardData
    shipment:   KPICardData
    as_of:      datetime


# ── 생산 차트 ─────────────────────────────────────────────────────────────────

class ProductionChartItem(BaseModel):
    process_code: str
    process_name: str
    actual:       int
    target:       int


# ── 설비 상태 ─────────────────────────────────────────────────────────────────

class EquipmentStatusItem(BaseModel):
    equipment_id:   str
    equipment_name: str
    status:         str        # running / warning / critical / offline
    utilization:    float
    last_updated:   datetime


# ── 품질 트렌드 ───────────────────────────────────────────────────────────────

class QualityTrendItem(BaseModel):
    dt:          str           # "YYYY-MM-DD"
    defect_rate: float


class QualityTrendResponse(BaseModel):
    trend:     List[QualityTrendItem]
    threshold: float


# ── 출하 일정 ─────────────────────────────────────────────────────────────────

class ShipmentScheduleItem(BaseModel):
    id:                  str
    order_no:            str
    customer_name:       str
    planned_date:        str   # "YYYY-MM-DD"
    status:              str
    production_progress: float


# ── 알람 ──────────────────────────────────────────────────────────────────────

class AlarmItem(BaseModel):
    id:           str
    severity:     str          # critical / warning / info
    message:      str
    equipment_id: Optional[str] = None
    created_at:   datetime
    acked:        bool


class AlarmAckRequest(BaseModel):
    note: Optional[str] = None


class AlarmAckResponse(BaseModel):
    status:   str = "acked"
    alarm_id: str


# ── 대시보드 설정 ─────────────────────────────────────────────────────────────

class DashboardSettingItem(BaseModel):
    key:         str
    value:       float
    unit:        Optional[str]        = None
    description: Optional[str]        = None


class DashboardSettingsResponse(BaseModel):
    settings: List[DashboardSettingItem]


class DashboardSettingsUpdateRequest(BaseModel):
    settings: List[DashboardSettingItem]
