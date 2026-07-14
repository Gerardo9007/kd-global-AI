"""M1 AI 대시보드 — 라우터 (Step 6) — 9 엔드포인트"""
from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.redis import get_redis
from app.services.dashboard_service import dashboard_service
from app.schemas.dashboard_schema import (
    DashboardSummaryResponse,
    AlarmAckRequest,
    AlarmAckResponse,
    DashboardSettingsUpdateRequest,
)

logger  = logging.getLogger(__name__)
router  = APIRouter(prefix="/api/v1/dashboard", tags=["m1-dashboard"])


# ── 1. 오늘 요약 KPI (30s TTL) ────────────────────────────────────────────────
@router.get("/summary")
async def get_summary(
    current_user: dict = Depends(get_current_user),
    db:    AsyncSession = Depends(get_db),
    redis                = Depends(get_redis),
) -> JSONResponse:
    data = await dashboard_service.get_summary(db, redis)
    return JSONResponse(content=data)


# ── 2. 공정별 생산량 (60s TTL) ────────────────────────────────────────────────
@router.get("/production-chart")
async def get_production_chart(
    current_user: dict = Depends(get_current_user),
    db:    AsyncSession = Depends(get_db),
    redis                = Depends(get_redis),
) -> Any:
    data = await dashboard_service.get_production_chart(db, redis)
    return {"data": data}


# ── 3. 설비 현황 (15s TTL) ────────────────────────────────────────────────────
@router.get("/equipment-status")
async def get_equipment_status(
    current_user: dict = Depends(get_current_user),
    db:    AsyncSession = Depends(get_db),
    redis                = Depends(get_redis),
) -> Any:
    data = await dashboard_service.get_equipment_status(db, redis)
    return {"data": data}


# ── 4. 품질 트렌드 7일 (5min TTL) ────────────────────────────────────────────
@router.get("/quality-trend")
async def get_quality_trend(
    current_user: dict = Depends(get_current_user),
    db:    AsyncSession = Depends(get_db),
    redis                = Depends(get_redis),
) -> Any:
    data = await dashboard_service.get_quality_trend(db, redis)
    return {"data": data}


# ── 5. 출하 일정 (60s TTL) ────────────────────────────────────────────────────
@router.get("/shipment-schedule")
async def get_shipment_schedule(
    current_user: dict = Depends(get_current_user),
    db:    AsyncSession = Depends(get_db),
    redis                = Depends(get_redis),
) -> Any:
    data = await dashboard_service.get_shipment_schedule(db, redis)
    return {"data": data}


# ── 6. 활성 알람 목록 ─────────────────────────────────────────────────────────
@router.get("/alarms")
async def get_alarms(
    current_user: dict = Depends(get_current_user),
    db:    AsyncSession = Depends(get_db),
    redis                = Depends(get_redis),
) -> Any:
    data = await dashboard_service.get_alarms(db, redis)
    return {"data": data}


# ── 7. 알람 Ack ───────────────────────────────────────────────────────────────
@router.patch("/alarms/{alarm_id}/ack", response_model=AlarmAckResponse)
async def ack_alarm(
    alarm_id:     str,
    body:         AlarmAckRequest = AlarmAckRequest(),
    current_user: dict            = Depends(get_current_user),
    db:           AsyncSession    = Depends(get_db),
    redis                         = Depends(get_redis),
) -> AlarmAckResponse:
    try:
        await dashboard_service.ack_alarm(
            db, redis, alarm_id,
            user_id=current_user.get("sub"),
            note=body.note,
        )
    except Exception as e:
        logger.error("alarm ack 실패: %s", e)
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "알람을 찾을 수 없습니다."})
    return AlarmAckResponse(status="acked", alarm_id=alarm_id)


# ── 8. 설정 조회 ──────────────────────────────────────────────────────────────
@router.get("/settings")
async def get_settings(
    current_user: dict = Depends(get_current_user),
    db:    AsyncSession = Depends(get_db),
) -> Any:
    data = await dashboard_service.get_settings(db)
    return {"data": data}


# ── 9. 설정 수정 (system_admin only) ─────────────────────────────────────────
@router.put("/settings")
async def update_settings(
    body:         DashboardSettingsUpdateRequest,
    current_user: dict         = Depends(require_roles(["system_admin", "admin"])),
    db:           AsyncSession = Depends(get_db),
) -> Any:
    await dashboard_service.update_settings(
        db,
        [s.model_dump() for s in body.settings],
        user_id=current_user.get("sub"),
    )
    return {"status": "updated"}
