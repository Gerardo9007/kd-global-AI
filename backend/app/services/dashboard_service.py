"""M1 AI 대시보드 — Service (Step 5)"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.dashboard_repository import DashboardRepository

logger = logging.getLogger(__name__)

dashboard_repo = DashboardRepository()


class DashboardService:
    # ── 내부 유틸 ─────────────────────────────────────────────────────────────
    @staticmethod
    def _get_status(
        value: float,
        warn_threshold: float,
        crit_threshold: float,
        higher_is_worse: bool = True,
    ) -> str:
        if higher_is_worse:
            if value >= crit_threshold:
                return "critical"
            if value >= warn_threshold:
                return "warning"
        else:
            if value <= crit_threshold:
                return "critical"
            if value <= warn_threshold:
                return "warning"
        return "normal"

    def _build_summary(self, data: dict[str, Any], thresholds: dict[str, float]) -> dict[str, Any]:
        defect_threshold  = thresholds.get("defect_rate_threshold", 3.0)
        equip_crit        = thresholds.get("equipment_utilization_threshold", 70.0)
        equip_warn        = thresholds.get("equipment_utilization_warning", 80.0)
        now               = datetime.now(timezone.utc).isoformat()

        production_count      = int(data.get("production_count", 0) or 0)
        defect_rate           = float(data.get("defect_rate", 0.0) or 0.0)
        equipment_utilization = float(data.get("equipment_utilization", 0.0) or 0.0)
        shipment_delayed      = int(data.get("shipment_delayed", 0) or 0)

        return {
            "production": {
                "value":  production_count,
                "unit":   "건",
                "status": "normal",
                "trend":  0.0,
                "as_of":  now,
            },
            "quality": {
                "value":  round(defect_rate, 2),
                "unit":   "%",
                "status": self._get_status(
                    defect_rate,
                    defect_threshold * 0.7,
                    defect_threshold,
                    higher_is_worse=True,
                ),
                "trend":  0.0,
                "as_of":  now,
            },
            "equipment": {
                "value":  round(equipment_utilization, 1),
                "unit":   "%",
                "status": self._get_status(
                    equipment_utilization,
                    equip_warn,
                    equip_crit,
                    higher_is_worse=False,
                ),
                "trend":  0.0,
                "as_of":  now,
            },
            "shipment": {
                "value":  shipment_delayed,
                "unit":   "건",
                "status": "critical" if shipment_delayed > 0 else "normal",
                "trend":  0.0,
                "as_of":  now,
            },
            "as_of": now,
        }

    # ── 공개 메서드 ───────────────────────────────────────────────────────────
    async def get_summary(self, db: AsyncSession, redis: Redis) -> dict[str, Any]:
        raw        = await dashboard_repo.get_summary_raw(db, redis)
        thresholds = await dashboard_repo.get_thresholds(db)
        return self._build_summary(raw, thresholds)

    async def get_production_chart(self, db: AsyncSession, redis: Redis) -> list[dict[str, Any]]:
        return await dashboard_repo.get_production_chart(db, redis)

    async def get_equipment_status(self, db: AsyncSession, redis: Redis) -> list[dict[str, Any]]:
        return await dashboard_repo.get_equipment_status(db, redis)

    async def get_quality_trend(self, db: AsyncSession, redis: Redis) -> dict[str, Any]:
        thresholds = await dashboard_repo.get_thresholds(db)
        trend      = await dashboard_repo.get_quality_trend(db, redis)
        return {
            "trend":     trend,
            "threshold": thresholds.get("defect_rate_threshold", 3.0),
        }

    async def get_shipment_schedule(self, db: AsyncSession, redis: Redis) -> list[dict[str, Any]]:
        return await dashboard_repo.get_shipment_schedule(db, redis)

    async def get_alarms(self, db: AsyncSession, redis: Redis) -> list[dict[str, Any]]:
        return await dashboard_repo.get_active_alarms(db, redis)

    async def ack_alarm(
        self,
        db: AsyncSession,
        redis: Redis,
        alarm_id: str,
        user_id: str | None,
        note: str | None = None,
    ) -> None:
        await dashboard_repo.ack_alarm(db, redis, alarm_id, user_id, note)

    async def get_settings(self, db: AsyncSession) -> list[dict[str, Any]]:
        return await dashboard_repo.get_settings(db)

    async def update_settings(
        self,
        db: AsyncSession,
        settings: list[dict[str, Any]],
        user_id: str | None = None,
    ) -> None:
        await dashboard_repo.upsert_settings(db, settings, user_id)


dashboard_service = DashboardService()
