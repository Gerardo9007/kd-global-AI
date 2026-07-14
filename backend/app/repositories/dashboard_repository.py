"""M1 AI 대시보드 — Repository (Step 4)"""
from __future__ import annotations

import json
import logging
from datetime import datetime
from typing import Any

from redis.asyncio import Redis
from sqlalchemy import text, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.alarm import Alarm

logger = logging.getLogger(__name__)


class DashboardRepository:
    # ── 오늘 요약 ─────────────────────────────────────────────────────────────
    async def get_summary_raw(self, db: AsyncSession, redis: Redis) -> dict[str, Any]:
        cache_key = "dashboard:summary_raw"
        cached = await redis.get(cache_key)
        if cached:
            return json.loads(cached)

        try:
            result = await db.execute(text("SELECT * FROM v_dashboard_summary_today"))
            row = result.mappings().first()
            data = dict(row) if row else self._empty_summary()
        except Exception as e:
            logger.warning("v_dashboard_summary_today 조회 실패 (fallback): %s", e)
            data = self._empty_summary()

        await redis.setex(cache_key, 30, json.dumps(data, default=str))
        return data

    def _empty_summary(self) -> dict[str, Any]:
        return {
            "production_count":      0,
            "defect_rate":           0.0,
            "equipment_utilization": 0.0,
            "shipment_delayed":      0,
        }

    # ── 설정 (임계값) ──────────────────────────────────────────────────────────
    async def get_thresholds(self, db: AsyncSession) -> dict[str, float]:
        try:
            result = await db.execute(text("SELECT key, value FROM dashboard_settings"))
            rows = result.mappings().all()
            return {r["key"]: float(r["value"]) for r in rows}
        except Exception as e:
            logger.warning("dashboard_settings 조회 실패 (fallback): %s", e)
            return {
                "defect_rate_threshold":            3.0,
                "equipment_utilization_threshold":  70.0,
                "equipment_utilization_warning":    80.0,
            }

    async def get_settings(self, db: AsyncSession) -> list[dict[str, Any]]:
        try:
            result = await db.execute(text(
                "SELECT key, value, unit, description FROM dashboard_settings ORDER BY key"
            ))
            return [dict(r) for r in result.mappings().all()]
        except Exception as e:
            logger.warning("dashboard_settings 전체 조회 실패: %s", e)
            return []

    async def upsert_settings(
        self, db: AsyncSession, settings: list[dict[str, Any]], user_id: str | None = None
    ) -> None:
        for s in settings:
            await db.execute(text("""
                INSERT INTO dashboard_settings (key, value, unit, description, updated_by)
                VALUES (:key, :value, :unit, :description, :user_id)
                ON CONFLICT (key) DO UPDATE
                  SET value      = EXCLUDED.value,
                      unit       = EXCLUDED.unit,
                      description= EXCLUDED.description,
                      updated_by = EXCLUDED.updated_by,
                      updated_at = NOW()
            """), {
                "key":         s["key"],
                "value":       s["value"],
                "unit":        s.get("unit"),
                "description": s.get("description"),
                "user_id":     user_id,
            })
        await db.commit()

    # ── 생산 차트 ─────────────────────────────────────────────────────────────
    async def get_production_chart(self, db: AsyncSession, redis: Redis) -> list[dict[str, Any]]:
        cache_key = "dashboard:production_chart"
        cached = await redis.get(cache_key)
        if cached:
            return json.loads(cached)

        try:
            result = await db.execute(text(
                "SELECT process_code, actual, target FROM v_production_by_process ORDER BY process_code"
            ))
            data = [dict(r) for r in result.mappings().all()]
        except Exception as e:
            logger.warning("v_production_by_process 조회 실패 (fallback): %s", e)
            data = []

        await redis.setex(cache_key, 60, json.dumps(data, default=str))
        return data

    # ── 설비 현황 ─────────────────────────────────────────────────────────────
    async def get_equipment_status(self, db: AsyncSession, redis: Redis) -> list[dict[str, Any]]:
        cache_key = "dashboard:equipment"
        cached = await redis.get(cache_key)
        if cached:
            return json.loads(cached)

        try:
            result = await db.execute(text("""
                SELECT
                    code           AS equipment_id,
                    name           AS equipment_name,
                    status,
                    COALESCE(utilization, 0.0) AS utilization,
                    updated_at     AS last_updated
                FROM equipment
                WHERE is_active = true
                ORDER BY code
            """))
            data = [dict(r) for r in result.mappings().all()]
        except Exception as e:
            logger.warning("equipment 조회 실패 (fallback): %s", e)
            data = []

        await redis.setex(cache_key, 15, json.dumps(data, default=str))
        return data

    # ── 품질 트렌드 ───────────────────────────────────────────────────────────
    async def get_quality_trend(self, db: AsyncSession, redis: Redis) -> list[dict[str, Any]]:
        cache_key = "dashboard:quality_trend"
        cached = await redis.get(cache_key)
        if cached:
            return json.loads(cached)

        try:
            result = await db.execute(text(
                "SELECT dt::text AS dt, ROUND(defect_rate::numeric, 2)::float AS defect_rate"
                " FROM v_quality_trend ORDER BY dt"
            ))
            data = [dict(r) for r in result.mappings().all()]
        except Exception as e:
            logger.warning("v_quality_trend 조회 실패 (fallback): %s", e)
            data = []

        await redis.setex(cache_key, 300, json.dumps(data, default=str))
        return data

    # ── 출하 일정 ─────────────────────────────────────────────────────────────
    async def get_shipment_schedule(self, db: AsyncSession, redis: Redis) -> list[dict[str, Any]]:
        cache_key = "dashboard:shipment_schedule"
        cached = await redis.get(cache_key)
        if cached:
            return json.loads(cached)

        try:
            result = await db.execute(text("""
                SELECT
                    id::text                AS id,
                    order_no,
                    customer_name,
                    planned_date::text      AS planned_date,
                    status,
                    production_progress
                FROM v_shipment_schedule
                ORDER BY planned_date
            """))
            data = [dict(r) for r in result.mappings().all()]
        except Exception as e:
            logger.warning("v_shipment_schedule 조회 실패 (fallback): %s", e)
            data = []

        await redis.setex(cache_key, 60, json.dumps(data, default=str))
        return data

    # ── 알람 ──────────────────────────────────────────────────────────────────
    async def get_active_alarms(self, db: AsyncSession, redis: Redis) -> list[dict[str, Any]]:
        cache_key = "dashboard:alarms"
        cached = await redis.get(cache_key)
        if cached:
            return json.loads(cached)

        result = await db.execute(
            select(Alarm)
            .where(Alarm.acked == False)
            .order_by(Alarm.occurred_at.desc())
            .limit(50)
        )
        alarms = result.scalars().all()
        data = [
            {
                "id":           str(a.id),
                "severity":     a.level,
                "message":      a.message,
                "equipment_id": a.equipment_name,
                "created_at":   a.occurred_at.isoformat() if a.occurred_at else datetime.utcnow().isoformat(),
                "acked":        a.acked,
            }
            for a in alarms
        ]
        await redis.setex(cache_key, 15, json.dumps(data, default=str))
        return data

    async def ack_alarm(
        self, db: AsyncSession, redis: Redis, alarm_id: str, user_id: str | None, note: str | None = None
    ) -> None:
        await db.execute(
            update(Alarm).where(Alarm.id == int(alarm_id)).values(
                acked=True,
                acked_by=user_id,
                acked_at=datetime.utcnow(),
            )
        )
        # alarm_ack_log 기록
        await db.execute(text("""
            INSERT INTO alarm_ack_log (alarm_id, acked_by, note)
            VALUES (:alarm_id, :user_id::uuid, :note)
        """), {"alarm_id": int(alarm_id), "user_id": user_id, "note": note})
        await db.commit()
        # 캐시 무효화
        await redis.delete("dashboard:alarms")
