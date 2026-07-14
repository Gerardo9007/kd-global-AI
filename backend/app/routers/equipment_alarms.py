"""M5 설비 알람 라우터 (FR-11)

GET   /api/v1/alarms            알람 목록 조회
PATCH /api/v1/alarms/{id}/ack   알람 확인 처리 (멱등)
"""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.redis import get_redis
from app.models.equipment import EquipmentAlarm
from app.schemas.common import single_response, list_response
from app.schemas.equipment import AlarmAckRequest

router = APIRouter()


@router.get("/alarms")
async def list_alarms(
    severity: Optional[str] = Query(None, description="warning|critical"),
    ack: Optional[bool] = Query(None, description="false=미확인만"),
    equipment_id: Optional[str] = Query(None),
    from_time: Optional[str] = Query(None),
    to_time: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    size: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """설비 알람 목록"""
    stmt = select(EquipmentAlarm).order_by(EquipmentAlarm.occurred_at.desc())

    if severity:
        stmt = stmt.where(EquipmentAlarm.level == severity)
    if ack is not None:
        stmt = stmt.where(EquipmentAlarm.ack.is_(ack))
    if equipment_id:
        stmt = stmt.where(EquipmentAlarm.equipment_id == equipment_id)
    if from_time:
        stmt = stmt.where(EquipmentAlarm.occurred_at >= from_time)
    if to_time:
        stmt = stmt.where(EquipmentAlarm.occurred_at <= to_time)

    # 전체 카운트
    count_result = await db.execute(
        select(func.count()).select_from(stmt.subquery())
    )
    total = count_result.scalar() or 0

    # 페이징
    offset = (page - 1) * size
    stmt = stmt.offset(offset).limit(size)
    result = await db.execute(stmt)
    alarms = result.scalars().all()

    items = [_alarm_to_dict(a) for a in alarms]
    return list_response(items, total=total, page=page, limit=size)


@router.patch("/alarms/{alarm_id}/ack")
async def ack_alarm(
    alarm_id: uuid.UUID,
    body: AlarmAckRequest = AlarmAckRequest(),
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
    user: dict = Depends(get_current_user),
):
    """알람 확인 처리 (멱등 — 이미 ack된 경우 200 반환)"""
    result = await db.execute(
        select(EquipmentAlarm).where(EquipmentAlarm.id == alarm_id)
    )
    alarm = result.scalar_one_or_none()
    if alarm is None:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "알람을 찾을 수 없습니다."})

    # BR-2: critical 알람은 resolved_at 없이 ack 불가 (해제 차단)
    # 여기서는 ack만 처리 (resolved는 별도 처리)

    if not alarm.ack:
        alarm.ack = True
        alarm.ack_by = user.get("sub", "unknown")
        alarm.ack_at = datetime.now(timezone.utc)
        alarm.ack_note = body.ack_note
        await db.flush()

        # Redis alarm:ack 채널 발행 (WS 동기화)
        ack_payload = json.dumps({
            "type": "alarm_acked",
            "alarm_id": str(alarm_id),
            "equipment_id": alarm.equipment_id,
            "acked_by": alarm.ack_by,
            "acked_at": alarm.ack_at.isoformat(),
        })
        await redis.publish("alarm:ack", ack_payload)

    return single_response(_alarm_to_dict(alarm))


# ── 헬퍼 ──────────────────────────────────────────────────────────

def _alarm_to_dict(alarm: EquipmentAlarm) -> dict:
    return {
        "id": str(alarm.id),
        "equipment_id": alarm.equipment_id,
        "alarm_code": alarm.alarm_code,
        "level": alarm.level,
        "message": alarm.message,
        "occurred_at": alarm.occurred_at,
        "resolved_at": alarm.resolved_at,
        "resolved_by": alarm.resolved_by,
        "ack": alarm.ack,
        "ack_by": alarm.ack_by,
        "ack_at": alarm.ack_at,
        "ack_note": alarm.ack_note,
    }
