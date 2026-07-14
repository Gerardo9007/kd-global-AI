"""M5 설비 모니터링 라우터 — REST + WebSocket

REST:
  GET  /api/v1/equipment                     설비 목록 (Redis 캐시)
  GET  /api/v1/equipment/{id}                설비 상세 + OEE
  GET  /api/v1/equipment/{id}/readings       최근 센서 데이터
  GET  /api/v1/equipment/{id}/oee            OEE 계산

WS:
  WS   /ws/equipment/{equipment_id}          실시간 스트리밍
"""
from __future__ import annotations

import asyncio
import json
import logging
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from jose import JWTError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, text
from redis.asyncio import Redis as AsyncRedis

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.redis import get_redis
from app.core.security import decode_token
from app.models.equipment import Equipment, EquipmentAlarm
from app.schemas.common import single_response, list_response
from app.schemas.equipment import EquipmentResponse, OEEResponse
from app.services.equipment_service import calculate_oee
from app.ws.manager import equipment_manager

logger = logging.getLogger(__name__)
router = APIRouter()
ws_router = APIRouter()  # prefix 없이 등록 → /ws/equipment/{id}


# ── 헬퍼 ──────────────────────────────────────────────────────────

def _status_from_cache(raw_status: str | None, last_seen_ts: str | None) -> str:
    """Redis 캐시 값으로 설비 상태 결정 (60초 미수신 → offline)"""
    if last_seen_ts is None:
        return "offline"
    try:
        last_seen = datetime.fromisoformat(last_seen_ts)
        age_sec = (datetime.now(timezone.utc) - last_seen).total_seconds()
        if age_sec > 60:
            return "offline"
    except Exception:
        return "offline"
    return raw_status or "idle"


async def _get_latest_metrics(equipment_id: str, redis: AsyncRedis) -> dict | None:
    raw = await redis.get(f"equipment:latest:{equipment_id}")
    if raw is None:
        return None
    return json.loads(raw)


async def _unacked_alarm_count(equipment_id: str, db: AsyncSession) -> int:
    result = await db.execute(
        select(EquipmentAlarm).where(
            EquipmentAlarm.equipment_id == equipment_id,
            EquipmentAlarm.ack.is_(False),
        )
    )
    return len(result.scalars().all())


# ── REST 엔드포인트 ────────────────────────────────────────────────

@router.get("/equipment")
async def list_equipment(
    status: str | None = Query(None),
    line: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
    redis: AsyncRedis = Depends(get_redis),
    user: dict = Depends(get_current_user),
):
    """설비 목록 (Redis 캐시 기반, <100ms 목표)"""
    stmt = select(Equipment)
    if line:
        stmt = stmt.where(Equipment.line == line)

    result = await db.execute(stmt)
    equipments = result.scalars().all()

    items = []
    for eq in equipments:
        metrics = await _get_latest_metrics(eq.id, redis)
        last_seen_ts = metrics.get("recorded_at") if metrics else None
        computed_status = _status_from_cache(
            metrics.get("raw_status") if metrics else None, last_seen_ts
        )

        # status 필터 적용
        if status and computed_status != status:
            continue

        alarm_count = await _unacked_alarm_count(eq.id, db)
        last_seen = datetime.fromisoformat(last_seen_ts) if last_seen_ts else None

        items.append({
            "id": eq.id,
            "code": eq.code,
            "name": eq.name,
            "line": eq.line,
            "type": eq.type,
            "status": computed_status,
            "latest_metrics": metrics,
            "alarm_count": alarm_count,
            "utilization": 0.0,  # OEE 집계는 /oee 전용 엔드포인트 사용
            "last_seen": last_seen,
            "ip_address": eq.ip_address,
            "modbus_unit_id": eq.modbus_unit_id,
            "created_at": eq.created_at,
        })

    return list_response(items, total=len(items))


@router.get("/equipment/{equipment_id}")
async def get_equipment(
    equipment_id: str,
    db: AsyncSession = Depends(get_db),
    redis: AsyncRedis = Depends(get_redis),
    user: dict = Depends(get_current_user),
):
    """설비 상세 + 최신 메트릭 + OEE"""
    result = await db.execute(select(Equipment).where(Equipment.id == equipment_id))
    eq = result.scalar_one_or_none()
    if eq is None:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "설비를 찾을 수 없습니다."})

    metrics = await _get_latest_metrics(equipment_id, redis)
    last_seen_ts = metrics.get("recorded_at") if metrics else None
    computed_status = _status_from_cache(
        metrics.get("raw_status") if metrics else None, last_seen_ts
    )
    alarm_count = await _unacked_alarm_count(equipment_id, db)
    last_seen = datetime.fromisoformat(last_seen_ts) if last_seen_ts else None

    # OEE (오늘 기준, production_targets 없으면 TARGET_NOT_SET)
    oee_result = await calculate_oee(equipment_id, date.today(), db)

    data = {
        "id": eq.id,
        "code": eq.code,
        "name": eq.name,
        "line": eq.line,
        "type": eq.type,
        "status": computed_status,
        "ip_address": eq.ip_address,
        "modbus_unit_id": eq.modbus_unit_id,
        "created_at": eq.created_at,
        "latest_metrics": metrics,
        "alarm_count": alarm_count,
        "utilization": 0.0,
        "last_seen": last_seen,
        "oee": {
            "availability": oee_result.availability,
            "performance": oee_result.performance,
            "quality": oee_result.quality,
            "oee": oee_result.oee,
            "planned_time": oee_result.planned_time,
            "actual_time": oee_result.actual_time,
            "total_qty": oee_result.total_qty,
            "defect_qty": oee_result.defect_qty,
            "reason": oee_result.reason,
        },
    }
    return single_response(data)


@router.get("/equipment/{equipment_id}/readings")
async def get_equipment_readings(
    equipment_id: str,
    limit: int = Query(50, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
    redis: AsyncRedis = Depends(get_redis),
    user: dict = Depends(get_current_user),
):
    """최근 센서 데이터 (PostgreSQL equipment_metrics)"""
    result = await db.execute(
        text("""
        SELECT equipment_id, recorded_at, temperature, pressure, current, speed, is_running, raw_status
        FROM equipment_metrics
        WHERE equipment_id = :eid
        ORDER BY recorded_at DESC
        LIMIT :lim
        """),
        {"eid": equipment_id, "lim": limit},
    )
    rows = result.fetchall()
    data = [
        {
            "equipment_id": r.equipment_id,
            "recorded_at": r.recorded_at,
            "temperature": float(r.temperature) if r.temperature is not None else None,
            "pressure": float(r.pressure) if r.pressure is not None else None,
            "current": float(r.current) if r.current is not None else None,
            "speed": float(r.speed) if r.speed is not None else None,
            "is_running": r.is_running,
            "raw_status": r.raw_status,
        }
        for r in rows
    ]
    return list_response(data, total=len(data))


@router.get("/equipment/{equipment_id}/oee")
async def get_equipment_oee(
    equipment_id: str,
    target_date: date = Query(default=None),
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """OEE 계산 결과"""
    if target_date is None:
        target_date = date.today()

    oee = await calculate_oee(equipment_id, target_date, db)
    return single_response({
        "equipment_id": oee.equipment_id,
        "date": oee.date,
        "availability": oee.availability,
        "performance": oee.performance,
        "quality": oee.quality,
        "oee": oee.oee,
        "planned_time": oee.planned_time,
        "actual_time": oee.actual_time,
        "total_qty": oee.total_qty,
        "defect_qty": oee.defect_qty,
        "reason": oee.reason,
    })


# ── WebSocket ─────────────────────────────────────────────────────

@ws_router.websocket("/ws/equipment/{equipment_id}")
async def ws_equipment_stream(
    equipment_id: str,
    websocket: WebSocket,
    token: str = Query(...),
    redis: AsyncRedis = Depends(get_redis),
):
    """
    WS /ws/equipment/{equipment_id}

    메시지 타입:
      snapshot      — 연결 즉시 최신 스냅샷 1회
      metric        — 1초 센서 스냅샷
      alarm         — 임계값 초과 알람
      status_change — 설비 상태 변경
      heartbeat     — 30초 주기 핑
    """
    # 1. JWT 검증
    try:
        payload = decode_token(token)
        if payload.get("type") != "access":
            await websocket.close(code=4001, reason="Unauthorized")
            return
    except JWTError:
        await websocket.close(code=4001, reason="Unauthorized")
        return

    # 2. WS 연결 수락 및 매니저 등록
    await equipment_manager.connect(equipment_id, websocket)

    sub_task = None
    hb_task = None
    try:
        # 3. 연결 즉시 최신 스냅샷 1회 전송
        snapshot_raw = await redis.get(f"equipment:latest:{equipment_id}")
        if snapshot_raw:
            snapshot = json.loads(snapshot_raw)
            await websocket.send_json({"type": "snapshot", **snapshot})

        # 4. Redis Pub/Sub 구독 루프
        async def redis_subscriber():
            pubsub = redis.pubsub()
            await pubsub.subscribe(f"equipment:{equipment_id}")
            try:
                async for message in pubsub.listen():
                    if message["type"] == "message":
                        try:
                            data = json.loads(message["data"])
                            await websocket.send_json(data)
                        except Exception as e:
                            logger.warning("WS send error for %s: %s", equipment_id, e)
                            break
            finally:
                await pubsub.unsubscribe(f"equipment:{equipment_id}")
                await pubsub.aclose()

        sub_task = asyncio.create_task(redis_subscriber())

        # 5. Heartbeat 30초 주기
        async def heartbeat():
            while True:
                await asyncio.sleep(30)
                await websocket.send_json({
                    "type": "heartbeat",
                    "equipment_id": equipment_id,
                    "server_time": datetime.now(timezone.utc).isoformat(),
                })

        hb_task = asyncio.create_task(heartbeat())

        # 6. 클라이언트 메시지 수신 (연결 유지 목적)
        while True:
            try:
                await websocket.receive_text()
            except (WebSocketDisconnect, Exception):
                break

    finally:
        if sub_task:
            sub_task.cancel()
        if hb_task:
            hb_task.cancel()
        equipment_manager.disconnect(equipment_id, websocket)
