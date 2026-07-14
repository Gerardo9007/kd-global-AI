"""M1 AI 대시보드 라우터 — Redis 캐시 30s"""
import json
from datetime import datetime, timezone
from typing import Literal
from fastapi import APIRouter, Depends, Query

from app.core.redis import get_redis
from app.core.deps import get_current_user
from app.schemas.common import single_response, SingleResponse
from app.schemas.dashboard import (
    DashboardSummary,
    ProductionResponse, EquipmentResponse, QualityResponse, ShipmentResponse,
)

router = APIRouter()

# Mock 데이터 (실 DB 집계 쿼리 전까지 사용)
MOCK_SUMMARY = {
    "production": {"value": 128, "unit": "건", "progress": 86, "status": "normal", "trend": "+3", "target": 150, "label": "생산현황"},
    "quality":    {"value": "3.1", "unit": "%", "status": "warning", "trend": "+0.4", "top_defect": "용접부 기공", "label": "불량률"},
    "equipment":  {"value": "78", "unit": "%", "status": "critical", "alarms": 2, "total": 8, "running": 6, "label": "설비가동률"},
    "shipment":   {"value": 24, "unit": "건", "delayed": 1, "ontime": 23, "progress": 75, "status": "normal", "label": "출하현황"},
    "as_of": datetime.now(timezone.utc).strftime("%H:%M"),
}

MOCK_PRODUCTION = [
    {"label": "절단",  "value": 42, "target": 45},
    {"label": "성형",  "value": 38, "target": 40},
    {"label": "용접",  "value": 51, "target": 50},
    {"label": "가공",  "value": 29, "target": 35},
    {"label": "조립",  "value": 35, "target": 38},
    {"label": "검사",  "value": 47, "target": 45},
]

MOCK_EQUIPMENT = [
    {"name": "레이저커팅1", "status": "normal",   "line": "A라인", "uptime": 98},
    {"name": "레이저커팅2", "status": "critical",  "line": "A라인", "uptime": 61},
    {"name": "벤딩기1",    "status": "normal",    "line": "B라인", "uptime": 95},
    {"name": "용접로봇1",   "status": "warning",  "line": "B라인", "uptime": 82},
    {"name": "용접로봇2",   "status": "normal",   "line": "B라인", "uptime": 97},
    {"name": "CNC밀링1",   "status": "normal",   "line": "C라인", "uptime": 99},
    {"name": "CNC밀링2",   "status": "warning",  "line": "C라인", "uptime": 74},
    {"name": "피클링탱크",  "status": "normal",   "line": "C라인", "uptime": 100},
]

MOCK_QUALITY = {
    "trend": [
        {"label": "05/22", "value": 2.3}, {"label": "05/23", "value": 2.1},
        {"label": "05/24", "value": 2.8}, {"label": "05/25", "value": 2.6},
        {"label": "05/26", "value": 2.9}, {"label": "05/27", "value": 3.1},
        {"label": "05/28", "value": 3.1},
    ],
    "threshold": 3.0,
}

MOCK_SHIPMENT = [
    {"order": "ORD-2026-0188", "customer": "A중공업",    "item": "반응기 본체",   "due_date": "05/28", "status": "normal",   "progress": 95},
    {"order": "ORD-2026-0192", "customer": "B화학",      "item": "교반기 임펠러", "due_date": "05/29", "status": "normal",   "progress": 80},
    {"order": "ORD-2026-0185", "customer": "C플랜트",    "item": "건조기 셸",    "due_date": "05/28", "status": "warning",  "progress": 60},
    {"order": "ORD-2026-0179", "customer": "D엔지니어링", "item": "열교환기 튜브", "due_date": "05/27", "status": "critical", "progress": 100},
]


@router.get("/summary", response_model=SingleResponse[DashboardSummary])
async def get_summary(
    period: Literal["today", "week", "month"] = "today",
    process_id: str | None = Query(None),
    line_id: str | None = Query(None),
    user=Depends(get_current_user),
    redis=Depends(get_redis),
):
    cache_key = f"mes:m1:summary:{period}:{process_id}:{line_id}"
    cached = await redis.get(cache_key)
    if cached:
        data = json.loads(cached)
        return {"data": data, "meta": {"timestamp": datetime.utcnow().isoformat(), "request_id": "cached", "cached_at": datetime.utcnow().isoformat()}}

    # TODO: 실 DB 집계 쿼리로 교체
    data = {**MOCK_SUMMARY, "as_of": datetime.now(timezone.utc).strftime("%H:%M")}
    await redis.setex(cache_key, 30, json.dumps(data, ensure_ascii=False))
    return single_response(data)


@router.get("/production", response_model=SingleResponse[ProductionResponse])
async def get_production(
    period: Literal["today", "week", "month"] = "today",
    user=Depends(get_current_user),
):
    multiplier = {"today": 1, "week": 5, "month": 22}.get(period, 1)
    chart = [{"label": d["label"], "value": d["value"] * multiplier, "target": d["target"] * multiplier} for d in MOCK_PRODUCTION]
    return single_response({"chart": chart})


@router.get("/equipment", response_model=SingleResponse[EquipmentResponse])
async def get_equipment(user=Depends(get_current_user)):
    return single_response({"items": MOCK_EQUIPMENT})


@router.get("/quality", response_model=SingleResponse[QualityResponse])
async def get_quality(user=Depends(get_current_user)):
    return single_response(MOCK_QUALITY)


@router.get("/shipment", response_model=SingleResponse[ShipmentResponse])
async def get_shipment(user=Depends(get_current_user)):
    return single_response({"schedule": MOCK_SHIPMENT})
