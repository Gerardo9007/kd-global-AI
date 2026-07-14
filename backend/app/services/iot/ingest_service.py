"""IoTIngestService — Ingest 파이프라인 핵심 비즈니스 로직

처리 순서 (FR-03, FR-04):
  1. 이상값 필터 (음수, 물리 범위 초과)
  2. Redis에서 임계값 조회 (equipment_thresholds:{id})
  3. 임계값 초과 시 → equipment_alarms INSERT + Redis Pub/Sub 발행
  4. Redis equipment:latest:{id} 캐시 갱신 (TTL 60s)
  5. PostgreSQL equipment_metrics 배치 INSERT
  6. MongoDB equipment_events 이벤트 기록 (선택)
"""
import json
import logging
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from redis.asyncio import Redis as AsyncRedis

from app.services.iot.adapter_base import PLCReading

logger = logging.getLogger(__name__)

# 물리적 유효 범위 (이상값 필터 기준)
PHYSICAL_LIMITS = {
    "temperature": (-10.0, 200.0),    # ℃
    "pressure": (-0.1, 20.0),         # kPa
    "current": (-1.0, 1000.0),        # A
    "speed": (0.0, 10000.0),          # rpm
}


class IoTIngestService:
    def __init__(self, db: AsyncSession, redis: AsyncRedis, mongo_db=None):
        self.db = db
        self.redis = redis
        self.mongo = mongo_db

    # ── 1. 배치 처리 진입점 ─────────────────────────────────────
    async def process_batch(self, readings: list[PLCReading]) -> dict:
        accepted = 0
        rejected = 0

        for reading in readings:
            cleaned, anomalies = self._filter_anomalies(reading)
            if anomalies:
                rejected += len(anomalies)
                logger.debug("Anomaly filtered for %s: %s", reading.equipment_id, anomalies)

            await self._check_thresholds_and_alarm(cleaned)
            await self._update_redis_cache(cleaned)
            accepted += 1

        # PostgreSQL 배치 INSERT (bulk)
        await self._bulk_insert_metrics(readings)

        return {"accepted": accepted, "rejected": rejected}

    # ── 2. 이상값 필터 ─────────────────────────────────────────
    def _filter_anomalies(self, reading: PLCReading) -> tuple[PLCReading, list[str]]:
        anomalies = []
        data = reading.model_dump()

        for field, (lo, hi) in PHYSICAL_LIMITS.items():
            val = data.get(field)
            if val is None:
                continue
            if not (lo <= val <= hi):
                anomalies.append(f"{field}={val} out of range [{lo}, {hi}]")
                data[field] = None  # 이상값은 None으로 대체

        return PLCReading(**data), anomalies

    # ── 3. 임계값 비교 + 알람 생성 ─────────────────────────────
    async def _check_thresholds_and_alarm(self, reading: PLCReading) -> None:
        cache_key = f"equipment_thresholds:{reading.equipment_id}"
        raw = await self.redis.get(cache_key)

        if raw is None:
            # Redis 캐시 미스 → DB에서 로드 후 캐시 (TTL 300s)
            thresholds = await self._load_thresholds_from_db(reading.equipment_id)
            await self.redis.setex(cache_key, 300, json.dumps(thresholds))
        else:
            thresholds = json.loads(raw)

        metrics_to_check = {
            "temperature": reading.temperature,
            "pressure": reading.pressure,
            "current": reading.current,
            "speed": reading.speed,
        }

        for metric, value in metrics_to_check.items():
            if value is None:
                continue
            threshold = thresholds.get(metric, {})
            critical_val = threshold.get("critical_value")
            warning_val = threshold.get("warning_value")

            level: Optional[str] = None
            if critical_val is not None and value >= critical_val:
                level = "critical"
            elif warning_val is not None and value >= warning_val:
                level = "warning"

            if level:
                await self._create_alarm(
                    equipment_id=reading.equipment_id,
                    metric=metric,
                    value=value,
                    threshold_value=critical_val if level == "critical" else warning_val,
                    level=level,
                    occurred_at=reading.recorded_at,
                )

    async def _create_alarm(
        self,
        equipment_id: str,
        metric: str,
        value: float,
        threshold_value: float,
        level: str,
        occurred_at: datetime,
    ) -> None:
        unit_map = {"temperature": "℃", "pressure": "kPa", "current": "A", "speed": "rpm"}
        unit = unit_map.get(metric, "")
        message = f"{metric} {level} 초과 ({value}{unit}, 임계 {threshold_value}{unit})"

        # PostgreSQL INSERT
        await self.db.execute(
            text("""
            INSERT INTO equipment_alarms
                (equipment_id, alarm_code, level, message, occurred_at)
            VALUES (:eid, :code, :level, :msg, :ts)
            """),
            {
                "eid": equipment_id,
                "code": f"{metric.upper()}_THRESHOLD_EXCEEDED",
                "level": level,
                "msg": message,
                "ts": occurred_at,
            },
        )
        await self.db.commit()

        # Redis Pub/Sub 발행 (WebSocket → 클라이언트)
        alarm_payload = json.dumps({
            "type": "alarm",
            "equipment_id": equipment_id,
            "level": level,
            "metric": metric,
            "value": value,
            "threshold": threshold_value,
            "message": message,
            "timestamp": occurred_at.isoformat(),
        })
        await self.redis.publish(f"equipment:{equipment_id}", alarm_payload)
        await self.redis.publish("alarm:all", alarm_payload)

        # MongoDB equipment_events 이력 기록
        if self.mongo is not None:
            try:
                await self.mongo.equipment_events.insert_one({
                    "equipment_id": equipment_id,
                    "event_type": "alarm_triggered",
                    "severity": level,
                    "message": message,
                    "occurred_at": occurred_at,
                    "resolved_at": None,
                    "metadata": {"metric": metric, "value": value, "threshold": threshold_value},
                })
            except Exception as e:
                logger.warning("MongoDB equipment_events 기록 실패: %s", e)

    # ── 4. Redis 캐시 갱신 ────────────────────────────────────
    async def _update_redis_cache(self, reading: PLCReading) -> None:
        cache_key = f"equipment:latest:{reading.equipment_id}"
        payload = {
            "equipment_id": reading.equipment_id,
            "recorded_at": reading.recorded_at.isoformat(),
            "temperature": reading.temperature,
            "pressure": reading.pressure,
            "current": reading.current,
            "speed": reading.speed,
            "is_running": reading.is_running,
            "raw_status": reading.raw_status,
        }
        # TTL 60s → 60s 이상 미수신 시 offline 처리
        await self.redis.setex(cache_key, 60, json.dumps(payload))

        # Pub/Sub 발행 (WebSocket 실시간 갱신)
        metric_payload = json.dumps({
            "type": "metric",
            **payload,
        })
        await self.redis.publish(f"equipment:{reading.equipment_id}", metric_payload)

    # ── 5. PostgreSQL 배치 INSERT ─────────────────────────────
    async def _bulk_insert_metrics(self, readings: list[PLCReading]) -> None:
        if not readings:
            return
        for r in readings:
            await self.db.execute(
                text("""
                INSERT INTO equipment_metrics
                    (equipment_id, recorded_at, temperature, pressure, current, speed,
                     is_running, raw_status)
                VALUES
                    (:equipment_id, :recorded_at, :temperature, :pressure, :current, :speed,
                     :is_running, :raw_status)
                """),
                {
                    "equipment_id": r.equipment_id,
                    "recorded_at": r.recorded_at,
                    "temperature": r.temperature,
                    "pressure": r.pressure,
                    "current": r.current,
                    "speed": r.speed,
                    "is_running": r.is_running,
                    "raw_status": r.raw_status,
                },
            )
        await self.db.commit()

    # ── 헬퍼: DB에서 임계값 로드 ──────────────────────────────
    async def _load_thresholds_from_db(self, equipment_id: str) -> dict:
        result = await self.db.execute(
            text("SELECT metric, warning_value, critical_value, unit "
                 "FROM iot_thresholds WHERE equipment_id = :eid"),
            {"eid": equipment_id},
        )
        rows = result.fetchall()
        return {
            row.metric: {
                "warning_value": float(row.warning_value) if row.warning_value else None,
                "critical_value": float(row.critical_value) if row.critical_value else None,
                "unit": row.unit,
            }
            for row in rows
        }
