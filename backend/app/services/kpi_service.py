import json
from datetime import date, datetime
from decimal import Decimal
from calendar import monthrange
from typing import Any

import redis.asyncio as aioredis
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text

REDIS_URL = "redis://redis:6379/0"
_redis: aioredis.Redis | None = None


async def get_redis() -> aioredis.Redis:
    global _redis
    if _redis is None:
        _redis = await aioredis.from_url(REDIS_URL, decode_responses=True)
    return _redis


class DecimalDateEncoder(json.JSONEncoder):
    def default(self, obj):
        if isinstance(obj, Decimal):
            return float(obj)
        if isinstance(obj, (date, datetime)):
            return obj.isoformat()
        return super().default(obj)


class KPIRepository:
    TTL_SUMMARY = 300   # 5분
    TTL_TREND   = 300
    TTL_TARGETS = 600   # 10분 (목표값은 변경 빈도 낮음)

    def __init__(self, db: AsyncSession):
        self.db = db

    async def _cache_get(self, key: str) -> Any | None:
        r = await get_redis()
        raw = await r.get(key)
        return json.loads(raw) if raw else None

    async def _cache_set(self, key: str, value: Any, ttl: int):
        r = await get_redis()
        await r.setex(key, ttl, json.dumps(value, cls=DecimalDateEncoder))

    async def invalidate_kpi_cache(self):
        r = await get_redis()
        keys = await r.keys("kpi:*")
        if keys:
            await r.delete(*keys)

    async def get_summary(self, period: str) -> dict:
        cache_key = f"kpi:summary:{period}"
        cached = await self._cache_get(cache_key)
        if cached:
            return cached

        result = await self.db.execute(text("""
            SELECT
                (SELECT COALESCE(AVG(delivery_rate_pct), 0)
                 FROM v_delivery_kpi
                 WHERE TO_CHAR(period, 'YYYY-MM') = :period)   AS delivery_rate,

                (SELECT COALESCE(AVG(defect_rate_pct), 0)
                 FROM v_quality_kpi
                 WHERE TO_CHAR(period, 'YYYY-MM') = :period)   AS defect_rate,

                (SELECT COALESCE(AVG(pass_rate_pct), 0)
                 FROM v_quality_kpi
                 WHERE TO_CHAR(period, 'YYYY-MM') = :period)   AS pass_rate,

                (SELECT COALESCE(AVG(avg_lead_time_hours), 0)
                 FROM v_productivity_kpi
                 WHERE TO_CHAR(period, 'YYYY-MM') = :period)   AS avg_lead_time
        """), {"period": period})
        row = result.mappings().one_or_none()

        # Fetch current-period targets
        targets_result = await self.db.execute(text("""
            SELECT kpi_metric, target_value, unit
            FROM kpi_targets
            WHERE effective_from <= CURRENT_DATE
              AND (effective_to IS NULL OR effective_to >= CURRENT_DATE)
        """))
        targets = {r["kpi_metric"]: float(r["target_value"])
                   for r in targets_result.mappings()}

        delivery = float(row["delivery_rate"]) if row else 0.0
        data = {
            "period": period,
            "categories": [
                {
                    "type": "delivery",
                    "label": "납기준수율",
                    "value": round(delivery, 1),
                    "target": targets.get("delivery_rate", 80.0),
                    "unit": "%",
                    "achievement_pct": round(
                        delivery / targets.get("delivery_rate", 80.0) * 100, 1
                    ) if targets.get("delivery_rate") else 0,
                },
                {
                    "type": "quality_pass",
                    "label": "품질 합격률",
                    "value": round(float(row["pass_rate"]), 1) if row else 0.0,
                    "target": targets.get("pass_rate", 98.0),
                    "unit": "%",
                    "achievement_pct": round(
                        float(row["pass_rate"]) / targets.get("pass_rate", 98.0) * 100, 1
                    ) if row and targets.get("pass_rate") else 0,
                },
                {
                    "type": "defect",
                    "label": "불량률",
                    "value": round(float(row["defect_rate"]), 2) if row else 0.0,
                    "target": targets.get("defect_rate", 2.0),
                    "unit": "%",
                    "achievement_pct": None,  # 낮을수록 좋음 — 역방향 KPI
                },
                {
                    "type": "lead_time",
                    "label": "평균 리드타임",
                    "value": round(float(row["avg_lead_time"]), 0) if row else 0.0,
                    "target": targets.get("lead_time_mfg", 1100.0),
                    "unit": "h",
                    "achievement_pct": None,  # 역방향 KPI
                },
            ],
        }
        await self._cache_set(cache_key, data, self.TTL_SUMMARY)
        return data

    async def get_productivity(self, period_from: str, period_to: str,
                               process_type: str | None = None) -> dict:
        cache_key = f"kpi:productivity:{period_from}:{period_to}:{process_type or 'all'}"
        cached = await self._cache_get(cache_key)
        if cached:
            return cached

        where = "WHERE TO_CHAR(period, 'YYYY-MM') BETWEEN :from AND :to"
        params: dict = {"from": period_from, "to": period_to}
        if process_type:
            where += " AND process_type = :pt"
            params["pt"] = process_type

        result = await self.db.execute(text(f"""
            SELECT
                TO_CHAR(period, 'YYYY-MM')  AS month,
                process_type,
                ROUND(avg_lead_time_hours::numeric, 1) AS avg_lead_time_hours,
                ROUND(completion_rate_pct::numeric, 1)  AS completion_rate_pct,
                total_records
            FROM v_productivity_kpi
            {where}
            ORDER BY period, process_type
        """), params)
        rows = [dict(r) for r in result.mappings()]
        data = {"period_from": period_from, "period_to": period_to, "rows": rows}
        await self._cache_set(cache_key, data, self.TTL_SUMMARY)
        return data

    async def get_quality(self, period_from: str, period_to: str,
                          process_type: str | None = None) -> dict:
        cache_key = f"kpi:quality:{period_from}:{period_to}:{process_type or 'all'}"
        cached = await self._cache_get(cache_key)
        if cached:
            return cached

        where = "WHERE TO_CHAR(period, 'YYYY-MM') BETWEEN :from AND :to"
        params: dict = {"from": period_from, "to": period_to}
        if process_type:
            where += " AND process_type = :pt"
            params["pt"] = process_type

        result = await self.db.execute(text(f"""
            SELECT
                TO_CHAR(period, 'YYYY-MM')  AS month,
                process_type,
                total_lots,
                defect_count,
                ROUND(defect_rate_pct::numeric, 2)  AS defect_rate_pct,
                ROUND(pass_rate_pct::numeric, 2)    AS pass_rate_pct
            FROM v_quality_kpi
            {where}
            ORDER BY period, process_type
        """), params)
        rows = [dict(r) for r in result.mappings()]
        data = {"period_from": period_from, "period_to": period_to, "rows": rows}
        await self._cache_set(cache_key, data, self.TTL_SUMMARY)
        return data

    async def get_delivery(self, period_from: str, period_to: str,
                           customer_name: str | None = None) -> dict:
        cache_key = f"kpi:delivery:{period_from}:{period_to}:{customer_name or 'all'}"
        cached = await self._cache_get(cache_key)
        if cached:
            return cached

        where = "WHERE TO_CHAR(period, 'YYYY-MM') BETWEEN :from AND :to"
        params: dict = {"from": period_from, "to": period_to}
        if customer_name:
            where += " AND customer_name ILIKE :cn"
            params["cn"] = f"%{customer_name}%"

        result = await self.db.execute(text(f"""
            SELECT
                TO_CHAR(period, 'YYYY-MM')           AS month,
                customer_name,
                total_orders,
                on_time_count,
                ROUND(delivery_rate_pct::numeric, 1) AS delivery_rate_pct
            FROM v_delivery_kpi
            {where}
            ORDER BY period, customer_name
        """), params)
        rows = [dict(r) for r in result.mappings()]
        data = {"period_from": period_from, "period_to": period_to, "rows": rows}
        await self._cache_set(cache_key, data, self.TTL_SUMMARY)
        return data

    async def get_equipment_oee(self, period_from: str, period_to: str) -> dict:
        cache_key = f"kpi:oee:{period_from}:{period_to}"
        cached = await self._cache_get(cache_key)
        if cached:
            return cached

        result = await self.db.execute(text("""
            SELECT
                el.equipment_id,
                e.name                                       AS equipment_name,
                TO_CHAR(DATE_TRUNC('month', el.logged_at), 'YYYY-MM') AS month,
                ROUND(
                    SUM(CASE WHEN el.status = 'running' THEN 1 ELSE 0 END)::numeric
                    / NULLIF(COUNT(*), 0) * 100, 1
                )                                            AS availability_pct,
                ROUND(
                    AVG(CASE WHEN el.status = 'running'
                        THEN el.production_rate ELSE NULL END)::numeric, 1
                )                                            AS performance_pct,
                ROUND(
                    (SELECT pass_rate_pct FROM v_quality_kpi vq
                     WHERE vq.period = DATE_TRUNC('month', el.logged_at)
                     LIMIT 1)::numeric, 1
                )                                            AS quality_pct
            FROM equipment_logs el
            JOIN equipment e ON e.id = el.equipment_id
            WHERE TO_CHAR(DATE_TRUNC('month', el.logged_at), 'YYYY-MM')
                  BETWEEN :from AND :to
            GROUP BY el.equipment_id, e.name,
                     DATE_TRUNC('month', el.logged_at)
            ORDER BY month, equipment_name
        """), {"from": period_from, "to": period_to})
        rows = []
        for r in result.mappings():
            avail = float(r["availability_pct"] or 0)
            perf  = float(r["performance_pct"] or 0)
            qual  = float(r["quality_pct"] or 0)
            oee   = round(avail * perf * qual / 10000, 1)
            rows.append({**dict(r), "oee_pct": oee})

        data = {"period_from": period_from, "period_to": period_to, "rows": rows}
        await self._cache_set(cache_key, data, self.TTL_SUMMARY)
        return data

    async def get_trend(self, kpi_type: str, months: int = 12) -> dict:
        cache_key = f"kpi:trend:{kpi_type}:{months}"
        cached = await self._cache_get(cache_key)
        if cached:
            return cached

        view_map = {
            "delivery":     ("v_delivery_kpi",    "delivery_rate_pct", "납기준수율"),
            "defect":       ("v_quality_kpi",      "defect_rate_pct",   "불량률"),
            "pass_rate":    ("v_quality_kpi",      "pass_rate_pct",     "품질 합격률"),
            "productivity": ("v_productivity_kpi", "completion_rate_pct", "생산성"),
        }
        view, metric_col, label = view_map.get(kpi_type, ("v_delivery_kpi", "delivery_rate_pct", ""))

        result = await self.db.execute(text(f"""
            SELECT
                TO_CHAR(period, 'YYYY-MM')       AS month,
                ROUND(AVG({metric_col})::numeric, 2) AS value
            FROM {view}
            WHERE period >= DATE_TRUNC('month', NOW()) - INTERVAL '{months - 1} months'
            GROUP BY period
            ORDER BY period
        """))
        rows = [dict(r) for r in result.mappings()]

        target_result = await self.db.execute(text("""
            SELECT target_value FROM kpi_targets
            WHERE kpi_type = :kt
              AND effective_from <= CURRENT_DATE
              AND (effective_to IS NULL OR effective_to >= CURRENT_DATE)
            LIMIT 1
        """), {"kt": kpi_type})
        target_row = target_result.mappings().one_or_none()
        target = float(target_row["target_value"]) if target_row else None

        data = {"kpi_type": kpi_type, "label": label, "months": months,
                "target": target, "series": rows}
        await self._cache_set(cache_key, data, self.TTL_TREND)
        return data

    async def get_targets(self) -> list[dict]:
        cached = await self._cache_get("kpi:targets:all")
        if cached:
            return cached
        result = await self.db.execute(text("""
            SELECT id, kpi_type, kpi_metric, period_type, target_value,
                   unit, effective_from, effective_to, description
            FROM kpi_targets
            ORDER BY kpi_type, kpi_metric
        """))
        rows = [dict(r) for r in result.mappings()]
        await self._cache_set("kpi:targets:all", rows, self.TTL_TARGETS)
        return rows

    async def upsert_target(self, payload: dict, user_id: int) -> dict:
        existing = await self.db.execute(text("""
            SELECT id FROM kpi_targets
            WHERE kpi_type = :kt AND kpi_metric = :km AND period_type = :pt
        """), {"kt": payload["kpi_type"], "km": payload["kpi_metric"],
               "pt": payload["period_type"]})
        row = existing.mappings().one_or_none()

        if row:
            await self.db.execute(text("""
                UPDATE kpi_targets
                SET target_value = :target_value, unit = :unit,
                    effective_from = :effective_from, effective_to = :effective_to,
                    description = :description, updated_by = :uid,
                    updated_at = NOW()
                WHERE id = :id
            """), {**payload, "uid": user_id, "id": row["id"]})
            record_id = row["id"]
        else:
            result = await self.db.execute(text("""
                INSERT INTO kpi_targets
                    (kpi_type, kpi_metric, period_type, target_value, unit,
                     effective_from, effective_to, description, created_by)
                VALUES
                    (:kpi_type, :kpi_metric, :period_type, :target_value,
                     :unit, :effective_from, :effective_to, :description, :uid)
                RETURNING id
            """), {**payload, "uid": user_id})
            record_id = result.scalar()

        await self.db.commit()
        await self.invalidate_kpi_cache()

        # audit log
        await self.db.execute(text("""
            INSERT INTO audit_logs (table_name, record_id, action, changed_by, changes)
            VALUES ('kpi_targets', :rid, 'upsert', :uid, :changes::jsonb)
        """), {"rid": record_id, "uid": user_id,
               "changes": json.dumps(payload, cls=DecimalDateEncoder)})
        await self.db.commit()
        return {"id": record_id, **payload}


class KPIService:
    def __init__(self, db: AsyncSession):
        self.repo = KPIRepository(db)

    def _default_period_range(self, months: int = 3) -> tuple[str, str]:
        today = date.today()
        period_to = today.strftime("%Y-%m")
        y, m = today.year, today.month - months + 1
        if m <= 0:
            m += 12
            y -= 1
        period_from = f"{y:04d}-{m:02d}"
        return period_from, period_to

    async def summary(self, period: str | None = None) -> dict:
        if not period:
            period = date.today().strftime("%Y-%m")
        return await self.repo.get_summary(period)

    async def productivity(self, period_from: str | None, period_to: str | None,
                           process_type: str | None) -> dict:
        if not period_from or not period_to:
            period_from, period_to = self._default_period_range(3)
        return await self.repo.get_productivity(period_from, period_to, process_type)

    async def quality(self, period_from: str | None, period_to: str | None,
                      process_type: str | None) -> dict:
        if not period_from or not period_to:
            period_from, period_to = self._default_period_range(3)
        return await self.repo.get_quality(period_from, period_to, process_type)

    async def delivery(self, period_from: str | None, period_to: str | None,
                       customer_name: str | None) -> dict:
        if not period_from or not period_to:
            period_from, period_to = self._default_period_range(6)
        return await self.repo.get_delivery(period_from, period_to, customer_name)

    async def equipment_oee(self, period_from: str | None, period_to: str | None) -> dict:
        if not period_from or not period_to:
            period_from, period_to = self._default_period_range(3)
        return await self.repo.get_equipment_oee(period_from, period_to)

    async def trend(self, kpi_type: str, months: int) -> dict:
        return await self.repo.get_trend(kpi_type, months)

    async def get_targets(self) -> list[dict]:
        return await self.repo.get_targets()

    async def upsert_target(self, payload: dict, user_id: int) -> dict:
        return await self.repo.upsert_target(payload, user_id)
