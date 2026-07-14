from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel


class QueryRequest(BaseModel):
    query: str
    module_filter: Optional[List[str]] = None
    lot_filter: Optional[str] = None
    session_id: Optional[str] = None


class QueryResponse(BaseModel):
    query_id: str
    answer: str
    sources: List[Dict[str, Any]]
    confidence_score: float
    suggested_actions: List[str]
    module_context: List[str]
    created_at: datetime

    model_config = {"from_attributes": True}


class AnalysisResult(BaseModel):
    id: str
    severity: str
    title: str
    description: str
    related_module: str
    chart_data: Optional[Dict[str, Any]] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class DecisionItem(BaseModel):
    id: str
    subject: str
    reasoning: str
    recommendation: str
    confidence_score: float
    related_lot: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class RecommendationItem(BaseModel):
    id: str
    type: str
    priority: str
    title: str
    description: str
    related_module: str
    suggested_actions: List[Dict[str, str]]
    status: str

    model_config = {"from_attributes": True}


class FeedbackRequest(BaseModel):
    feedback: Literal["up", "down"]
