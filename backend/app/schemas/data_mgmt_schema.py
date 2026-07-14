from __future__ import annotations
import uuid
from datetime import datetime, date
from typing import Optional, Any
from pydantic import BaseModel, Field


# ── ERP Sync ──────────────────────────────────────────────────────────────────

class ERPSyncErrorOut(BaseModel):
    id: uuid.UUID
    sync_id: uuid.UUID
    record_id: Optional[str] = None
    field_name: Optional[str] = None
    error_type: Optional[str] = None
    raw_value: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ERPSyncLogOut(BaseModel):
    id: uuid.UUID
    synced_at: datetime
    total_count: int
    success_count: int
    error_count: int
    status: str
    triggered_by: str
    duration_sec: Optional[float] = None

    model_config = {"from_attributes": True}


class ERPStatusResponse(BaseModel):
    last_sync: Optional[ERPSyncLogOut] = None
    errors: list[ERPSyncErrorOut] = []


# ── Data Export ───────────────────────────────────────────────────────────────

class ExportRequest(BaseModel):
    query_params: dict[str, Any] = Field(default_factory=dict)
    format: str = Field(..., pattern="^(xlsx|csv)$")
    columns: list[str] = Field(default_factory=list)


class ExportJobResponse(BaseModel):
    export_id: str
    status: str
    file_url: Optional[str] = None
    row_count: Optional[int] = None
    expires_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


# ── AI Training Dataset ───────────────────────────────────────────────────────

class DatasetCreate(BaseModel):
    name: str = Field(..., max_length=200)
    version: str = Field(..., max_length=20)
    module_scope: list[str] = Field(default_factory=list)
    date_from: Optional[date] = None
    date_to: Optional[date] = None
    row_count: Optional[int] = None


class DatasetOut(BaseModel):
    id: uuid.UUID
    name: str
    version: str
    module_scope: Optional[list] = None
    date_from: Optional[date] = None
    date_to: Optional[date] = None
    accuracy: Optional[float] = None
    consistency: Optional[float] = None
    linkage: Optional[float] = None
    row_count: Optional[int] = None
    status: str
    created_by: Optional[uuid.UUID] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class DatasetValidateResponse(BaseModel):
    dataset_id: str
    accuracy: float
    consistency: float
    linkage: float
    status: str
    message: str


# ── Search ────────────────────────────────────────────────────────────────────

class SearchResultItem(BaseModel):
    source: str
    id: str
    code: Optional[str] = None
    description: Optional[str] = None
    lot_id: Optional[str] = None
    created_at: Optional[Any] = None


class SearchResponse(BaseModel):
    items: list[SearchResultItem]
    total: int
    page: int


# ── Digital Thread ─────────────────────────────────────────────────────────────

class TimelineStep(BaseModel):
    step: str
    source: str
    data: dict[str, Any]
    timestamp: Any


class DigitalThreadResponse(BaseModel):
    lot_id: str
    timeline: list[TimelineStep]


# ── Visualization ─────────────────────────────────────────────────────────────

class VisualizationPoint(BaseModel):
    label: str
    value: float


class VisualizationResponse(BaseModel):
    metric: str
    period: str
    aggregation: str
    data: list[VisualizationPoint]
