"""Pydantic schemas for M7 기준정보관리"""
from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict


# ─── Lookup ───────────────────────────────────────────────────────────────────

class LookupItem(BaseModel):
    id: str
    code: str
    name: str


class LookupResponse(BaseModel):
    type: str
    items: List[LookupItem]


# ─── Customer ─────────────────────────────────────────────────────────────────

class CustomerCreate(BaseModel):
    code: str
    name: str
    type: Literal["client", "supplier"]
    bizno: Optional[str] = None
    contact_name: Optional[str] = None
    contact_phone: Optional[str] = None
    payment_terms: Optional[str] = None


class CustomerUpdate(BaseModel):
    name: Optional[str] = None
    type: Optional[Literal["client", "supplier"]] = None
    bizno: Optional[str] = None
    contact_name: Optional[str] = None
    contact_phone: Optional[str] = None
    payment_terms: Optional[str] = None
    is_active: Optional[bool] = None


class CustomerResponse(BaseModel):
    id: UUID
    code: str
    name: str
    type: str
    bizno: Optional[str] = None
    contact_name: Optional[str] = None
    contact_phone: Optional[str] = None
    payment_terms: Optional[str] = None
    is_active: bool
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class CustomerListResponse(BaseModel):
    items: List[CustomerResponse]
    total: int
    page: int
    size: int


# ─── Product ──────────────────────────────────────────────────────────────────

class ProductCreate(BaseModel):
    code: str
    name: str
    material: Optional[str] = None
    thickness: Optional[float] = None
    capacity: Optional[float] = None
    unit: str = "EA"
    cost: Optional[float] = None


class ProductUpdate(BaseModel):
    name: Optional[str] = None
    material: Optional[str] = None
    thickness: Optional[float] = None
    capacity: Optional[float] = None
    unit: Optional[str] = None
    cost: Optional[float] = None
    is_active: Optional[bool] = None


class ProductResponse(BaseModel):
    id: UUID
    code: str
    name: str
    material: Optional[str] = None
    thickness: Optional[float] = None
    capacity: Optional[float] = None
    unit: str
    cost: Optional[float] = None
    is_active: bool
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class ProductListResponse(BaseModel):
    items: List[ProductResponse]
    total: int
    page: int
    size: int


# ─── Process ──────────────────────────────────────────────────────────────────

class ProcessCreate(BaseModel):
    code: str
    name: str
    sequence: int
    cycle_time_sec: Optional[int] = None
    equipment_code: Optional[str] = None


class ProcessUpdate(BaseModel):
    name: Optional[str] = None
    sequence: Optional[int] = None
    cycle_time_sec: Optional[int] = None
    equipment_code: Optional[str] = None
    is_active: Optional[bool] = None


class ProcessResponse(BaseModel):
    id: UUID
    code: str
    name: str
    sequence: int
    cycle_time_sec: Optional[int] = None
    equipment_code: Optional[str] = None
    is_active: bool
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class ProcessListResponse(BaseModel):
    items: List[ProcessResponse]
    total: int
    page: int
    size: int


# ─── EquipmentMaster ──────────────────────────────────────────────────────────

class EquipmentMasterCreate(BaseModel):
    code: str
    name: str
    process_code: Optional[str] = None
    plc_ip: Optional[str] = None
    status: str = "idle"


class EquipmentMasterUpdate(BaseModel):
    name: Optional[str] = None
    process_code: Optional[str] = None
    plc_ip: Optional[str] = None
    status: Optional[str] = None
    is_active: Optional[bool] = None


class EquipmentMasterResponse(BaseModel):
    id: UUID
    code: str
    name: str
    process_code: Optional[str] = None
    plc_ip: Optional[str] = None
    status: str
    is_active: bool
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class EquipmentMasterListResponse(BaseModel):
    items: List[EquipmentMasterResponse]
    total: int
    page: int
    size: int


# ─── WorkStandard ─────────────────────────────────────────────────────────────

class WorkStandardStep(BaseModel):
    seq: int
    title: str
    description: str
    condition: Optional[str] = None


class WorkStandardCreate(BaseModel):
    process_code: str
    version: str
    title: str
    steps: List[WorkStandardStep]


class WorkStandardUpdate(BaseModel):
    title: Optional[str] = None
    steps: Optional[List[WorkStandardStep]] = None
    is_active: Optional[bool] = None


class WorkStandardResponse(BaseModel):
    id: UUID
    process_code: str
    version: str
    title: Optional[str] = None
    steps: Optional[list] = None
    is_current: bool
    is_active: bool
    created_by: Optional[UUID] = None
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class WorkStandardListResponse(BaseModel):
    items: List[WorkStandardResponse]
    total: int
    page: int
    size: int


# ─── QualityStandard ──────────────────────────────────────────────────────────

class QualityCriterion(BaseModel):
    item: str
    min: Optional[float] = None
    max: Optional[float] = None
    unit: str
    method: str


class QualityStandardCreate(BaseModel):
    target_type: Optional[Literal["product", "process"]] = None
    target_code: str
    version: str
    criteria: Optional[List[QualityCriterion]] = None


class QualityStandardUpdate(BaseModel):
    target_type: Optional[str] = None
    criteria: Optional[List[QualityCriterion]] = None
    is_active: Optional[bool] = None


class QualityStandardResponse(BaseModel):
    id: UUID
    target_type: Optional[str] = None
    target_code: str
    version: str
    criteria: Optional[list] = None
    is_current: bool
    is_active: bool
    created_by: Optional[UUID] = None
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class QualityStandardListResponse(BaseModel):
    items: List[QualityStandardResponse]
    total: int
    page: int
    size: int
