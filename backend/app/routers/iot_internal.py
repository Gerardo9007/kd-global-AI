"""IoT 내부 API (FR-03~FR-04)

POST /internal/iot/metrics              Gateway → Backend 배치 수신
GET  /internal/iot/status               전체 IoT 연결 상태
POST /internal/iot/simulate/{id}        수동 Mock 데이터 발생 (개발용)
"""
from __future__ import annotations

import json
import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.redis import get_redis
from app.schemas.equipment import IoTMetricBatchRequest, IoTStatusResponse
from app.services.iot.adapter_base import PLCReading
from app.services.iot.ingest_service import IoTIngestService
from app.services.iot.mock_adapter import EQUIPMENT_REGISTER_MAP

logger = logging.getLogger(__name__)
router = APIRouter()

# Gateway 토큰 (settings 또는 환경변수에서 읽음, 없으면 기본값)
_GATEWAY_TOKEN = getattr(settings, "IOT_GATEWAY_TOKEN", "dev-gateway-token-kd-mes")


def _check_gateway_token(x_gateway_token: str | None = Header(None)) -> None:
    if x_gateway_token != _GATEWAY_TOKEN:
        raise HTTPException(
            status_code=401,
            detail={"code": "UNAUTHORIZED", "message": "유효하지 않은 X-Gateway-Token입니다."},
        )


@router.post("/iot/metrics")
async def ingest_iot_metrics(
    body: IoTMetricBatchRequest,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
    _: None = Depends(_check_gateway_token),
):
    """Gateway → Backend IoT 메트릭 배치 수신"""
    # PLCReading 변환
    readings = [
        PLCReading(
            equipment_id=m.equipment_id,
            recorded_at=m.recorded_at,
            temperature=m.temperature,
            pressure=m.pressure,
            current=m.current,
            speed=m.speed,
            is_running=m.is_running,
            raw_status=m.raw_status,
        )
        for m in body.batch
    ]

    # MongoDB 연결 (선택적)
    mongo_db = None
    try:
        import motor.motor_asyncio
        mongo_client = motor.motor_asyncio.AsyncIOMotorClient(settings.MONGODB_URL)
        mongo_db = mongo_client.get_default_database()
    except Exception:
        pass

    ingest_svc = IoTIngestService(db=db, redis=redis, mongo_db=mongo_db)
    result = await ingest_svc.process_batch(readings)

    return {
        "accepted": result["accepted"],
        "rejected": result["rejected"],
        "request_id": str(uuid.uuid4()),
    }


@router.get("/iot/status")
async def get_iot_status(
    redis=Depends(get_redis),
    _: None = Depends(_check_gateway_token),
):
    """전체 IoT 설비 연결 상태"""
    equipment_list = []
    online = 0
    offline = 0

    for equip_id in EQUIPMENT_REGISTER_MAP:
        raw = await redis.get(f"equipment:latest:{equip_id}")
        if raw:
            data = json.loads(raw)
            last_seen_str = data.get("recorded_at")
            try:
                last_seen = datetime.fromisoformat(last_seen_str)
                age_ms = (datetime.now(timezone.utc) - last_seen).total_seconds() * 1000
                status = "online" if age_ms < 60000 else "offline"
            except Exception:
                age_ms = None
                status = "offline"
        else:
            age_ms = None
            status = "offline"
            last_seen = None

        if status == "online":
            online += 1
        else:
            offline += 1

        equipment_list.append({
            "id": equip_id,
            "last_seen": last_seen.isoformat() if raw and last_seen else None,
            "status": status,
            "latency_ms": round(age_ms, 1) if age_ms is not None else None,
        })

    return {
        "equipment": equipment_list,
        "total": len(EQUIPMENT_REGISTER_MAP),
        "online": online,
        "offline": offline,
        "adapter": "MockPLCAdapter",
    }


@router.post("/iot/simulate/{equipment_id}")
async def simulate_iot_metric(
    equipment_id: str,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
    _: None = Depends(_check_gateway_token),
):
    """수동 Mock 데이터 발생 (개발용)"""
    from app.services.iot.mock_adapter import MockPLCAdapter

    if equipment_id not in EQUIPMENT_REGISTER_MAP:
        raise HTTPException(
            status_code=404,
            detail={"code": "NOT_FOUND", "message": f"설비 {equipment_id}를 찾을 수 없습니다."},
        )

    adapter = MockPLCAdapter()
    await adapter.connect()
    reading = await adapter.read_registers(equipment_id)

    # MongoDB 연결 (선택적)
    mongo_db = None
    try:
        import motor.motor_asyncio
        mongo_client = motor.motor_asyncio.AsyncIOMotorClient(settings.MONGODB_URL)
        mongo_db = mongo_client.get_default_database()
    except Exception:
        pass

    ingest_svc = IoTIngestService(db=db, redis=redis, mongo_db=mongo_db)
    result = await ingest_svc.process_batch([reading])

    return {
        "equipment_id": equipment_id,
        "simulated": reading.model_dump(),
        "result": result,
    }
