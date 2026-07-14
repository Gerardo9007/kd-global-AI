from typing import Optional
from pydantic import BaseModel


class ReceiptCreate(BaseModel):
    material_id: str
    supplier_id: str
    quantity: float
    unit: str = "kg"
    spec: Optional[str] = None
    note: Optional[str] = None


class ReceiptUpdate(BaseModel):
    status: Optional[str] = None
    insp_result: Optional[str] = None
    note: Optional[str] = None


class ReceiptOut(BaseModel):
    id: str
    lot_id: str
    material_id: str
    material_code: str
    material_name: str
    supplier_id: str
    supplier_name: str
    quantity: float
    unit: str
    spec: Optional[str]
    status: str
    insp_result: Optional[str]
    note: Optional[str]
    received_at: str

    model_config = {"from_attributes": True}


class MaterialOut(BaseModel):
    id: str
    code: str
    name: str
    category: str
    unit: str
    safety_stock: float
    current_stock: float
    stock_ratio: float
    location: Optional[str]

    model_config = {"from_attributes": True}


class SupplierOut(BaseModel):
    id: str
    code: str
    name: str
    contact: Optional[str]
    score: float
    status: str

    model_config = {"from_attributes": True}


class LotHistoryOut(BaseModel):
    id: str
    lot_id: str
    stage: str
    actor_name: Optional[str]
    note: Optional[str]
    occurred_at: str

    model_config = {"from_attributes": True}


class SupplierQualityStats(BaseModel):
    supplier_id: str
    supplier_name: str
    defect_rate: float
    delivery_count: int
    on_time_rate: float
    qty_accuracy: float
    score: float


class DataQualityIssue(BaseModel):
    id: str
    lot_id: Optional[str]
    issue_type: str
    description: str
    status: str
    created_at: str


class AiChatRequest(BaseModel):
    message: str
    lot_id: Optional[str] = None
    session_id: Optional[str] = None


class AiChatResponse(BaseModel):
    answer: str
    sources: list[str] = []
    session_id: str
