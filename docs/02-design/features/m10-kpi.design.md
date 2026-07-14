# M10 KPI 관리 — Design

> KD Global Tec MES — M10 KPI 관리 구현 설계서
> 작성일: 2026-06-08 | 레벨: Dynamic | Phase: Plan ✅ → Design ✅ → Do ⏳

---

## 구현 체크리스트

- [ ] Step 1: Alembic 마이그레이션 013 — `kpi_targets` 테이블
- [ ] Step 2: PostgreSQL View 3개 생성 (SQL)
- [ ] Step 3: `KPIRepository` — Redis 5분 캐시
- [ ] Step 4: `KPIService` — 집계 비즈니스 로직
- [ ] Step 5: `routers/kpi.py` — 9개 엔드포인트
- [ ] Step 6: `stub.py` 스텁 2개 제거
- [ ] Step 7: `mocks/data/kpi.json` — Mock 데이터
- [ ] Step 8: `mocks/handlers/kpiHandlers.ts` — MSW 핸들러 9개
- [ ] Step 9: `lib/api/endpoints/kpi.ts` — 서비스 레이어
- [ ] Step 10: `KPIGauge` 컴포넌트
- [ ] Step 11: `TrendLineChart` 컴포넌트
- [ ] Step 12: `TargetActualBar` 컴포넌트
- [ ] Step 13: `KPITable` 컴포넌트
- [ ] Step 14: `/kpi/productivity` 페이지
- [ ] Step 15: `/kpi/quality` 페이지
- [ ] Step 16: `/kpi/delivery` 페이지
- [ ] Step 17: `/kpi/equipment-oee` 페이지
- [ ] Step 18: `/kpi/trends` 페이지
- [ ] Step 19: `/kpi/management` 페이지 (system_admin 전용)
- [ ] Step 20: `useKPISummary`, `useKPITrend` React Query 훅

---

## 파일 구조

```
backend/app/
├── alembic/versions/
│   └── 013_m10_kpi.py              # kpi_targets 테이블 마이그레이션
├── routers/
│   └── kpi.py                      # 9개 엔드포인트
├── services/
│   └── kpi_service.py              # 집계 비즈니스 로직 + Redis 캐시
└── stub.py                         # /kpis/summary, /kpis/trend 스텁 제거

frontend/
├── mocks/
│   ├── data/
│   │   └── kpi.json                # Mock 데이터 (5개 카테고리 + 12개월 추이)
│   └── handlers/
│       └── kpiHandlers.ts          # MSW 핸들러 9개
├── lib/api/endpoints/
│   └── kpi.ts                      # 서비스 레이어 + React Query 훅
└── app/(mes)/kpi/
    ├── productivity/
    │   └── page.tsx                # KPIGauge×3 + FilterBar
    ├── quality/
    │   └── page.tsx                # KPITable(공정별 불량률) + SummaryCard
    ├── delivery/
    │   └── page.tsx                # TargetActualBar(납기준수율)
    ├── equipment-oee/
    │   └── page.tsx                # KPITable(설비별 OEE)
    ├── trends/
    │   └── page.tsx                # TrendLineChart + 기간 필터
    └── management/
        └── page.tsx                # 목표값 설정 폼 (system_admin)

components/mes/kpi/
├── KPIGauge.tsx                    # 원형 게이지 (Recharts RadialBarChart)
├── TrendLineChart.tsx              # 다중 시리즈 LineChart + 목표 기준선
├── TargetActualBar.tsx             # 이중 ProgressBar (목표 vs 실적)
└── KPITable.tsx                    # 조건부 색상 DataTable
```

---

## Step 1: Alembic 마이그레이션 013

**파일**: `backend/app/alembic/versions/013_m10_kpi.py`

```python
"""M10 KPI - kpi_targets table

Revision ID: 013
Revises: 012
Create Date: 2026-06-08
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = '013'
down_revision = '012'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'kpi_targets',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('kpi_type', sa.String(50), nullable=False),
        # productivity | quality | delivery | equipment_oee | lead_time
        sa.Column('kpi_metric', sa.String(100), nullable=False),
        # e.g. defect_rate, delivery_rate, oee, lead_time_mfg
        sa.Column('period_type', sa.String(20), nullable=False),
        # monthly | quarterly | annual
        sa.Column('target_value', sa.Numeric(10, 4), nullable=False),
        sa.Column('unit', sa.String(20), nullable=True),
        # %, hours, count
        sa.Column('effective_from', sa.Date(), nullable=False),
        sa.Column('effective_to', sa.Date(), nullable=True),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('created_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('updated_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True),
                  server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True),
                  onupdate=sa.func.now()),
    )
    op.create_index('ix_kpi_targets_type_metric',
                    'kpi_targets', ['kpi_type', 'kpi_metric'])
    op.create_index('ix_kpi_targets_effective',
                    'kpi_targets', ['effective_from', 'effective_to'])

    # Seed initial targets
    op.execute("""
        INSERT INTO kpi_targets
            (kpi_type, kpi_metric, period_type, target_value, unit, effective_from, description)
        VALUES
            ('delivery',     'delivery_rate',     'monthly',   80.0,   '%',     '2026-01-01', '납기준수율 목표 80%'),
            ('productivity', 'lead_time_mfg',     'monthly',   1100.0, 'hours', '2026-01-01', '제조 리드타임 목표 1,100h'),
            ('productivity', 'lead_time_ship',    'monthly',   1200.0, 'hours', '2026-01-01', '수주출하 리드타임 목표 1,200h'),
            ('quality',      'defect_rate',       'monthly',   2.0,    '%',     '2026-01-01', '불량률 목표 2% 이하'),
            ('quality',      'pass_rate',         'monthly',   98.0,   '%',     '2026-01-01', '출하 품질 합격률 목표 98%'),
            ('equipment_oee','oee_rate',          'monthly',   85.0,   '%',     '2026-01-01', '설비 OEE 목표 85%')
    """)


def downgrade():
    op.drop_index('ix_kpi_targets_effective', table_name='kpi_targets')
    op.drop_index('ix_kpi_targets_type_metric', table_name='kpi_targets')
    op.drop_table('kpi_targets')
```

---

## Step 2: PostgreSQL View 3개

**파일**: `backend/app/alembic/versions/013_m10_kpi.py` (upgrade 내 추가)

```python
# upgrade() 함수 내 kpi_targets 테이블 생성 후 추가

op.execute("""
    CREATE OR REPLACE VIEW v_productivity_kpi AS
    SELECT
        DATE_TRUNC('month', pr.started_at) AS period,
        pr.process_type,
        COUNT(*)                           AS total_records,
        AVG(EXTRACT(EPOCH FROM (pr.completed_at - pr.started_at))/3600)
                                           AS avg_lead_time_hours,
        SUM(CASE WHEN pr.status = 'completed' THEN 1 ELSE 0 END)::float
            / NULLIF(COUNT(*), 0) * 100    AS completion_rate_pct
    FROM process_records pr
    WHERE pr.completed_at IS NOT NULL
    GROUP BY DATE_TRUNC('month', pr.started_at), pr.process_type
""")

op.execute("""
    CREATE OR REPLACE VIEW v_quality_kpi AS
    SELECT
        DATE_TRUNC('month', pr.started_at) AS period,
        pr.process_type,
        COUNT(*)                            AS total_lots,
        SUM(CASE WHEN pr.quality_result = 'fail' THEN 1 ELSE 0 END)
                                            AS defect_count,
        SUM(CASE WHEN pr.quality_result = 'fail' THEN 1 ELSE 0 END)::float
            / NULLIF(COUNT(*), 0) * 100     AS defect_rate_pct,
        SUM(CASE WHEN pr.quality_result = 'pass' THEN 1 ELSE 0 END)::float
            / NULLIF(COUNT(*), 0) * 100     AS pass_rate_pct
    FROM process_records pr
    GROUP BY DATE_TRUNC('month', pr.started_at), pr.process_type
""")

op.execute("""
    CREATE OR REPLACE VIEW v_delivery_kpi AS
    SELECT
        DATE_TRUNC('month', o.requested_delivery_date) AS period,
        COUNT(*)                                        AS total_orders,
        SUM(CASE
            WHEN s.shipped_at::date <= o.requested_delivery_date THEN 1
            ELSE 0
        END)                                            AS on_time_count,
        SUM(CASE
            WHEN s.shipped_at::date <= o.requested_delivery_date THEN 1
            ELSE 0
        END)::float / NULLIF(COUNT(*), 0) * 100         AS delivery_rate_pct,
        o.customer_name
    FROM orders o
    LEFT JOIN shipments s ON s.order_id = o.id
    WHERE o.status IN ('shipped', 'delivered')
    GROUP BY DATE_TRUNC('month', o.requested_delivery_date), o.customer_name
""")
```

**downgrade 추가**:

```python
op.execute("DROP VIEW IF EXISTS v_delivery_kpi")
op.execute("DROP VIEW IF EXISTS v_quality_kpi")
op.execute("DROP VIEW IF EXISTS v_productivity_kpi")
```

---

## Step 3: KPIRepository (Redis 캐시)

**파일**: `backend/app/services/kpi_service.py`

```python
import json
from datetime import date, datetime
from decimal import Decimal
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
                SET target_value = :tv, unit = :unit,
                    effective_from = :ef, effective_to = :et,
                    description = :desc, updated_by = :uid,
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
```

---

## Step 4: KPIService (비즈니스 로직 래퍼)

`services/kpi_service.py` 하단에 추가:

```python
from datetime import date
from calendar import monthrange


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
```

---

## Step 5: routers/kpi.py — 9개 엔드포인트

**파일**: `backend/app/routers/kpi.py`

```python
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel
from datetime import date

from app.database import get_db
from app.auth import get_current_user, require_roles
from app.services.kpi_service import KPIService

router = APIRouter(prefix="/api/v1/kpi", tags=["KPI"])


class TargetUpsertRequest(BaseModel):
    kpi_type: str
    kpi_metric: str
    period_type: str
    target_value: float
    unit: str | None = None
    effective_from: date
    effective_to: date | None = None
    description: str | None = None


READ_ROLES = ["executive", "manager", "quality_mgr", "operator",
              "system_admin", "viewer"]
ADMIN_ROLES = ["system_admin"]


@router.get("/summary")
async def get_kpi_summary(
    period: str | None = Query(None, description="YYYY-MM 형식"),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(READ_ROLES)),
):
    svc = KPIService(db)
    return await svc.summary(period)


@router.get("/productivity")
async def get_productivity_kpi(
    period_from: str | None = Query(None),
    period_to: str | None = Query(None),
    process_type: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(READ_ROLES)),
):
    svc = KPIService(db)
    return await svc.productivity(period_from, period_to, process_type)


@router.get("/quality")
async def get_quality_kpi(
    period_from: str | None = Query(None),
    period_to: str | None = Query(None),
    process_type: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(READ_ROLES)),
):
    svc = KPIService(db)
    return await svc.quality(period_from, period_to, process_type)


@router.get("/delivery")
async def get_delivery_kpi(
    period_from: str | None = Query(None),
    period_to: str | None = Query(None),
    customer_name: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(READ_ROLES)),
):
    svc = KPIService(db)
    return await svc.delivery(period_from, period_to, customer_name)


@router.get("/equipment-oee")
async def get_equipment_oee(
    period_from: str | None = Query(None),
    period_to: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(READ_ROLES)),
):
    svc = KPIService(db)
    return await svc.equipment_oee(period_from, period_to)


@router.get("/trend")
async def get_kpi_trend(
    kpi_type: str = Query("delivery",
                          description="delivery|defect|pass_rate|productivity"),
    months: int = Query(12, ge=1, le=24),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(READ_ROLES)),
):
    svc = KPIService(db)
    return await svc.trend(kpi_type, months)


@router.get("/targets")
async def get_kpi_targets(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(READ_ROLES)),
):
    svc = KPIService(db)
    return await svc.get_targets()


@router.post("/targets", status_code=201)
async def create_kpi_target(
    payload: TargetUpsertRequest,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(ADMIN_ROLES)),
):
    svc = KPIService(db)
    return await svc.upsert_target(payload.model_dump(), current_user.id)


@router.put("/targets/{target_id}")
async def update_kpi_target(
    target_id: int,
    payload: TargetUpsertRequest,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(ADMIN_ROLES)),
):
    svc = KPIService(db)
    data = payload.model_dump()
    data["id"] = target_id
    return await svc.upsert_target(data, current_user.id)
```

---

## Step 6: stub.py 스텁 제거

`backend/app/stub.py`에서 아래 2개 라우트 제거:

```python
# 제거 대상:
# @router.get("/kpis/summary")
# async def stub_kpi_summary(): ...
#
# @router.get("/kpis/trend")
# async def stub_kpi_trend(): ...
```

`backend/app/main.py`에 kpi 라우터 등록 추가:

```python
from app.routers import kpi
app.include_router(kpi.router)
```

---

## Step 7: mocks/data/kpi.json

**파일**: `frontend/mocks/data/kpi.json`

```json
{
  "summary": {
    "period": "2026-06",
    "categories": [
      { "type": "delivery",    "label": "납기준수율",   "value": 72.5, "target": 80.0, "unit": "%", "achievement_pct": 90.6 },
      { "type": "quality_pass","label": "품질 합격률",  "value": 96.8, "target": 98.0, "unit": "%", "achievement_pct": 98.8 },
      { "type": "defect",      "label": "불량률",       "value": 3.2,  "target": 2.0,  "unit": "%", "achievement_pct": null },
      { "type": "lead_time",   "label": "평균 리드타임", "value": 1240, "target": 1100, "unit": "h", "achievement_pct": null }
    ]
  },
  "productivity": {
    "period_from": "2026-04",
    "period_to": "2026-06",
    "rows": [
      { "month": "2026-04", "process_type": "용접",   "avg_lead_time_hours": 1280, "completion_rate_pct": 88.5, "total_records": 42 },
      { "month": "2026-04", "process_type": "가공",   "avg_lead_time_hours": 1150, "completion_rate_pct": 92.0, "total_records": 38 },
      { "month": "2026-05", "process_type": "용접",   "avg_lead_time_hours": 1260, "completion_rate_pct": 89.2, "total_records": 45 },
      { "month": "2026-05", "process_type": "가공",   "avg_lead_time_hours": 1130, "completion_rate_pct": 93.1, "total_records": 41 },
      { "month": "2026-06", "process_type": "용접",   "avg_lead_time_hours": 1240, "completion_rate_pct": 90.0, "total_records": 28 },
      { "month": "2026-06", "process_type": "가공",   "avg_lead_time_hours": 1110, "completion_rate_pct": 94.5, "total_records": 24 }
    ]
  },
  "quality": {
    "period_from": "2026-04",
    "period_to": "2026-06",
    "rows": [
      { "month": "2026-04", "process_type": "용접", "total_lots": 42, "defect_count": 2, "defect_rate_pct": 4.76, "pass_rate_pct": 95.24 },
      { "month": "2026-04", "process_type": "가공", "total_lots": 38, "defect_count": 1, "defect_rate_pct": 2.63, "pass_rate_pct": 97.37 },
      { "month": "2026-05", "process_type": "용접", "total_lots": 45, "defect_count": 2, "defect_rate_pct": 4.44, "pass_rate_pct": 95.56 },
      { "month": "2026-05", "process_type": "가공", "total_lots": 41, "defect_count": 1, "defect_rate_pct": 2.44, "pass_rate_pct": 97.56 },
      { "month": "2026-06", "process_type": "용접", "total_lots": 28, "defect_count": 1, "defect_rate_pct": 3.57, "pass_rate_pct": 96.43 },
      { "month": "2026-06", "process_type": "가공", "total_lots": 24, "defect_count": 0, "defect_rate_pct": 0.00, "pass_rate_pct": 100.00 }
    ]
  },
  "delivery": {
    "period_from": "2026-01",
    "period_to": "2026-06",
    "rows": [
      { "month": "2026-01", "customer_name": "전체", "total_orders": 18, "on_time_count": 11, "delivery_rate_pct": 61.1 },
      { "month": "2026-02", "customer_name": "전체", "total_orders": 15, "on_time_count": 10, "delivery_rate_pct": 66.7 },
      { "month": "2026-03", "customer_name": "전체", "total_orders": 20, "on_time_count": 14, "delivery_rate_pct": 70.0 },
      { "month": "2026-04", "customer_name": "전체", "total_orders": 22, "on_time_count": 16, "delivery_rate_pct": 72.7 },
      { "month": "2026-05", "customer_name": "전체", "total_orders": 19, "on_time_count": 14, "delivery_rate_pct": 73.7 },
      { "month": "2026-06", "customer_name": "전체", "total_orders": 12, "on_time_count": 9,  "delivery_rate_pct": 75.0 }
    ]
  },
  "equipment_oee": {
    "period_from": "2026-04",
    "period_to": "2026-06",
    "rows": [
      { "equipment_id": 1, "equipment_name": "CNC 선반 #1",   "month": "2026-06", "availability_pct": 91.2, "performance_pct": 87.5, "quality_pct": 96.4, "oee_pct": 79.1 },
      { "equipment_id": 2, "equipment_name": "CNC 선반 #2",   "month": "2026-06", "availability_pct": 85.0, "performance_pct": 82.3, "quality_pct": 94.8, "oee_pct": 66.4 },
      { "equipment_id": 3, "equipment_name": "밀링 머신 #1",  "month": "2026-06", "availability_pct": 93.5, "performance_pct": 90.1, "quality_pct": 97.2, "oee_pct": 81.9 },
      { "equipment_id": 4, "equipment_name": "용접기 #1",     "month": "2026-06", "availability_pct": 78.4, "performance_pct": 88.6, "quality_pct": 95.1, "oee_pct": 66.1 },
      { "equipment_id": 5, "equipment_name": "드릴링 머신 #1","month": "2026-06", "availability_pct": 88.9, "performance_pct": 85.0, "quality_pct": 96.8, "oee_pct": 73.1 }
    ]
  },
  "trend_delivery": {
    "kpi_type": "delivery",
    "label": "납기준수율",
    "months": 12,
    "target": 80.0,
    "series": [
      { "month": "2025-07", "value": 55.2 },
      { "month": "2025-08", "value": 58.3 },
      { "month": "2025-09", "value": 60.0 },
      { "month": "2025-10", "value": 62.5 },
      { "month": "2025-11", "value": 61.8 },
      { "month": "2025-12", "value": 64.3 },
      { "month": "2026-01", "value": 61.1 },
      { "month": "2026-02", "value": 66.7 },
      { "month": "2026-03", "value": 70.0 },
      { "month": "2026-04", "value": 72.7 },
      { "month": "2026-05", "value": 73.7 },
      { "month": "2026-06", "value": 75.0 }
    ]
  },
  "targets": [
    { "id": 1, "kpi_type": "delivery",     "kpi_metric": "delivery_rate",  "period_type": "monthly", "target_value": 80.0, "unit": "%",     "effective_from": "2026-01-01", "effective_to": null, "description": "납기준수율 목표 80%" },
    { "id": 2, "kpi_type": "productivity", "kpi_metric": "lead_time_mfg",  "period_type": "monthly", "target_value": 1100, "unit": "hours", "effective_from": "2026-01-01", "effective_to": null, "description": "제조 리드타임 목표 1,100h" },
    { "id": 3, "kpi_type": "quality",      "kpi_metric": "defect_rate",    "period_type": "monthly", "target_value": 2.0,  "unit": "%",     "effective_from": "2026-01-01", "effective_to": null, "description": "불량률 목표 2% 이하" },
    { "id": 4, "kpi_type": "quality",      "kpi_metric": "pass_rate",      "period_type": "monthly", "target_value": 98.0, "unit": "%",     "effective_from": "2026-01-01", "effective_to": null, "description": "출하 품질 합격률 목표 98%" },
    { "id": 5, "kpi_type": "equipment_oee","kpi_metric": "oee_rate",       "period_type": "monthly", "target_value": 85.0, "unit": "%",     "effective_from": "2026-01-01", "effective_to": null, "description": "설비 OEE 목표 85%" }
  ]
}
```

---

## Step 8: mocks/handlers/kpiHandlers.ts

**파일**: `frontend/mocks/handlers/kpiHandlers.ts`

```typescript
import { http, HttpResponse } from 'msw'
import kpiData from '../data/kpi.json'

const BASE = '/api/v1/kpi'

export const kpiHandlers = [
  http.get(`${BASE}/summary`, ({ request }) => {
    return HttpResponse.json(kpiData.summary)
  }),

  http.get(`${BASE}/productivity`, ({ request }) => {
    return HttpResponse.json(kpiData.productivity)
  }),

  http.get(`${BASE}/quality`, ({ request }) => {
    return HttpResponse.json(kpiData.quality)
  }),

  http.get(`${BASE}/delivery`, ({ request }) => {
    return HttpResponse.json(kpiData.delivery)
  }),

  http.get(`${BASE}/equipment-oee`, ({ request }) => {
    return HttpResponse.json(kpiData.equipment_oee)
  }),

  http.get(`${BASE}/trend`, ({ request }) => {
    const url = new URL(request.url)
    const kpiType = url.searchParams.get('kpi_type') || 'delivery'
    const key = `trend_${kpiType}` as keyof typeof kpiData
    const data = (kpiData as any)[key] || kpiData.trend_delivery
    return HttpResponse.json(data)
  }),

  http.get(`${BASE}/targets`, () => {
    return HttpResponse.json(kpiData.targets)
  }),

  http.post(`${BASE}/targets`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    return HttpResponse.json({ id: Date.now(), ...body }, { status: 201 })
  }),

  http.put(`${BASE}/targets/:id`, async ({ request, params }) => {
    const body = await request.json() as Record<string, unknown>
    return HttpResponse.json({ id: Number(params.id), ...body })
  }),
]
```

---

## Step 9: lib/api/endpoints/kpi.ts

**파일**: `frontend/lib/api/endpoints/kpi.ts`

```typescript
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'

const BASE = '/api/v1/kpi'

// ── Types ──────────────────────────────────────────────────────────────────

export interface KPICategory {
  type: string
  label: string
  value: number
  target: number
  unit: string
  achievement_pct: number | null
}

export interface KPISummary {
  period: string
  categories: KPICategory[]
}

export interface ProductivityRow {
  month: string
  process_type: string
  avg_lead_time_hours: number
  completion_rate_pct: number
  total_records: number
}

export interface QualityRow {
  month: string
  process_type: string
  total_lots: number
  defect_count: number
  defect_rate_pct: number
  pass_rate_pct: number
}

export interface DeliveryRow {
  month: string
  customer_name: string
  total_orders: number
  on_time_count: number
  delivery_rate_pct: number
}

export interface OEERow {
  equipment_id: number
  equipment_name: string
  month: string
  availability_pct: number
  performance_pct: number
  quality_pct: number
  oee_pct: number
}

export interface TrendPoint { month: string; value: number }

export interface KPITrend {
  kpi_type: string
  label: string
  months: number
  target: number | null
  series: TrendPoint[]
}

export interface KPITarget {
  id: number
  kpi_type: string
  kpi_metric: string
  period_type: string
  target_value: number
  unit: string | null
  effective_from: string
  effective_to: string | null
  description: string | null
}

// ── API Calls ──────────────────────────────────────────────────────────────

export const kpiApi = {
  summary:       (period?: string) =>
    axios.get<KPISummary>(`${BASE}/summary`, { params: { period } }).then(r => r.data),
  productivity:  (p: { period_from?: string; period_to?: string; process_type?: string }) =>
    axios.get<{ rows: ProductivityRow[] }>(`${BASE}/productivity`, { params: p }).then(r => r.data),
  quality:       (p: { period_from?: string; period_to?: string; process_type?: string }) =>
    axios.get<{ rows: QualityRow[] }>(`${BASE}/quality`, { params: p }).then(r => r.data),
  delivery:      (p: { period_from?: string; period_to?: string; customer_name?: string }) =>
    axios.get<{ rows: DeliveryRow[] }>(`${BASE}/delivery`, { params: p }).then(r => r.data),
  equipmentOee:  (p: { period_from?: string; period_to?: string }) =>
    axios.get<{ rows: OEERow[] }>(`${BASE}/equipment-oee`, { params: p }).then(r => r.data),
  trend:         (kpi_type: string, months = 12) =>
    axios.get<KPITrend>(`${BASE}/trend`, { params: { kpi_type, months } }).then(r => r.data),
  targets:       () =>
    axios.get<KPITarget[]>(`${BASE}/targets`).then(r => r.data),
  createTarget:  (payload: Omit<KPITarget, 'id'>) =>
    axios.post<KPITarget>(`${BASE}/targets`, payload).then(r => r.data),
  updateTarget:  (id: number, payload: Omit<KPITarget, 'id'>) =>
    axios.put<KPITarget>(`${BASE}/targets/${id}`, payload).then(r => r.data),
}

// ── React Query Hooks ──────────────────────────────────────────────────────

export function useKPISummary(period?: string) {
  return useQuery({
    queryKey: ['kpi', 'summary', period],
    queryFn: () => kpiApi.summary(period),
    staleTime: 5 * 60 * 1000,
  })
}

export function useKPIProductivity(params: Parameters<typeof kpiApi.productivity>[0]) {
  return useQuery({
    queryKey: ['kpi', 'productivity', params],
    queryFn: () => kpiApi.productivity(params),
    staleTime: 5 * 60 * 1000,
  })
}

export function useKPIQuality(params: Parameters<typeof kpiApi.quality>[0]) {
  return useQuery({
    queryKey: ['kpi', 'quality', params],
    queryFn: () => kpiApi.quality(params),
    staleTime: 5 * 60 * 1000,
  })
}

export function useKPIDelivery(params: Parameters<typeof kpiApi.delivery>[0]) {
  return useQuery({
    queryKey: ['kpi', 'delivery', params],
    queryFn: () => kpiApi.delivery(params),
    staleTime: 5 * 60 * 1000,
  })
}

export function useKPIEquipmentOEE(params: Parameters<typeof kpiApi.equipmentOee>[0]) {
  return useQuery({
    queryKey: ['kpi', 'oee', params],
    queryFn: () => kpiApi.equipmentOee(params),
    staleTime: 5 * 60 * 1000,
  })
}

export function useKPITrend(kpiType: string, months = 12) {
  return useQuery({
    queryKey: ['kpi', 'trend', kpiType, months],
    queryFn: () => kpiApi.trend(kpiType, months),
    staleTime: 5 * 60 * 1000,
  })
}

export function useKPITargets() {
  return useQuery({
    queryKey: ['kpi', 'targets'],
    queryFn: kpiApi.targets,
    staleTime: 10 * 60 * 1000,
  })
}

export function useUpsertKPITarget() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: KPITarget) => {
      const { id, ...rest } = payload
      return id ? kpiApi.updateTarget(id, rest) : kpiApi.createTarget(rest)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['kpi'] }),
  })
}
```

---

## Step 10: KPIGauge 컴포넌트

**파일**: `frontend/components/mes/kpi/KPIGauge.tsx`

```tsx
'use client'
import { RadialBarChart, RadialBar, PolarAngleAxis, ResponsiveContainer } from 'recharts'
import { cn } from '@/lib/utils'

interface KPIGaugeProps {
  label: string
  value: number
  target: number
  unit?: string
  inverse?: boolean  // true = 낮을수록 좋음 (불량률, 리드타임)
  className?: string
}

export function KPIGauge({ label, value, target, unit = '%', inverse = false, className }: KPIGaugeProps) {
  const pct = inverse
    ? Math.min(100, target > 0 ? (target / Math.max(value, 0.01)) * 100 : 0)
    : Math.min(100, target > 0 ? (value / target) * 100 : 0)

  const color =
    pct >= 90 ? '#22c55e'  // green-500
    : pct >= 70 ? '#f59e0b'  // amber-500
    : '#ef4444'              // red-500

  const data = [{ value: pct, fill: color }]

  return (
    <div className={cn('flex flex-col items-center gap-1', className)}>
      <div className="relative w-32 h-32">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            cx="50%" cy="50%"
            innerRadius="65%" outerRadius="90%"
            startAngle={220} endAngle={-40}
            data={data}
          >
            <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
            <RadialBar dataKey="value" cornerRadius={4} background={{ fill: '#e5e7eb' }} />
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-bold" style={{ color }}>
            {value.toLocaleString()}
          </span>
          <span className="text-xs text-gray-500">{unit}</span>
        </div>
      </div>
      <div className="text-center">
        <p className="text-sm font-medium text-gray-700">{label}</p>
        <p className="text-xs text-gray-400">목표: {target.toLocaleString()}{unit}</p>
      </div>
    </div>
  )
}
```

---

## Step 11: TrendLineChart 컴포넌트

**파일**: `frontend/components/mes/kpi/TrendLineChart.tsx`

```tsx
'use client'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ReferenceLine, ResponsiveContainer,
} from 'recharts'
import type { TrendPoint } from '@/lib/api/endpoints/kpi'

interface TrendLineChartProps {
  series: TrendPoint[]
  target?: number | null
  label?: string
  unit?: string
  color?: string
  height?: number
}

export function TrendLineChart({
  series, target, label = 'KPI', unit = '%', color = '#3b82f6', height = 280,
}: TrendLineChartProps) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={series} margin={{ top: 8, right: 24, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
        <YAxis unit={unit} tick={{ fontSize: 11 }} />
        <Tooltip formatter={(v: number) => [`${v}${unit}`, label]} />
        <Legend />
        {target != null && (
          <ReferenceLine
            y={target}
            stroke="#ef4444"
            strokeDasharray="6 3"
            label={{ value: `목표 ${target}${unit}`, position: 'insideTopRight', fontSize: 11, fill: '#ef4444' }}
          />
        )}
        <Line
          type="monotone" dataKey="value" name={label}
          stroke={color} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}
```

---

## Step 12: TargetActualBar 컴포넌트

**파일**: `frontend/components/mes/kpi/TargetActualBar.tsx`

```tsx
'use client'
import { cn } from '@/lib/utils'

interface TargetActualBarProps {
  label: string
  actual: number
  target: number
  unit?: string
  inverse?: boolean
  className?: string
}

export function TargetActualBar({
  label, actual, target, unit = '%', inverse = false, className,
}: TargetActualBarProps) {
  const achievement = inverse
    ? target > 0 ? Math.min(100, (target / Math.max(actual, 0.01)) * 100) : 0
    : target > 0 ? Math.min(100, (actual / target) * 100) : 0

  const barColor =
    achievement >= 90 ? 'bg-green-500'
    : achievement >= 70 ? 'bg-amber-500'
    : 'bg-red-500'

  const badge =
    achievement >= 90 ? 'bg-green-100 text-green-700'
    : achievement >= 70 ? 'bg-amber-100 text-amber-700'
    : 'bg-red-100 text-red-700'

  return (
    <div className={cn('space-y-1', className)}>
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-gray-700">{label}</span>
        <span className={cn('px-2 py-0.5 rounded-full text-xs font-semibold', badge)}>
          {achievement.toFixed(1)}% 달성
        </span>
      </div>
      <div className="relative h-4 bg-gray-200 rounded-full overflow-hidden">
        {/* target marker */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-gray-500 z-10"
          style={{ left: `${Math.min(100, (target / (target * 1.3)) * 100)}%` }}
        />
        {/* actual bar */}
        <div
          className={cn('h-full rounded-full transition-all duration-500', barColor)}
          style={{ width: `${Math.min(100, (actual / (target * 1.3)) * 100)}%` }}
        />
      </div>
      <div className="flex justify-between text-xs text-gray-500">
        <span>실적: {actual.toLocaleString()}{unit}</span>
        <span>목표: {target.toLocaleString()}{unit}</span>
      </div>
    </div>
  )
}
```

---

## Step 13: KPITable 컴포넌트

**파일**: `frontend/components/mes/kpi/KPITable.tsx`

```tsx
'use client'
import {
  Table, TableBody, TableCell, TableHead,
  TableHeader, TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

export interface KPITableColumn<T> {
  key: keyof T
  header: string
  render?: (value: T[keyof T], row: T) => React.ReactNode
  align?: 'left' | 'center' | 'right'
}

interface KPITableProps<T extends Record<string, unknown>> {
  data: T[]
  columns: KPITableColumn<T>[]
  rowClassName?: (row: T) => string
  onRowClick?: (row: T) => void
  emptyText?: string
}

export function KPITable<T extends Record<string, unknown>>({
  data, columns, rowClassName, onRowClick, emptyText = '데이터 없음',
}: KPITableProps<T>) {
  return (
    <div className="rounded-md border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-gray-50">
            {columns.map(col => (
              <TableHead
                key={String(col.key)}
                className={cn('text-xs font-semibold text-gray-600',
                  col.align === 'right' && 'text-right',
                  col.align === 'center' && 'text-center')}
              >
                {col.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="text-center py-8 text-gray-400">
                {emptyText}
              </TableCell>
            </TableRow>
          ) : (
            data.map((row, i) => (
              <TableRow
                key={i}
                className={cn(
                  onRowClick && 'cursor-pointer hover:bg-gray-50',
                  rowClassName?.(row),
                )}
                onClick={() => onRowClick?.(row)}
              >
                {columns.map(col => (
                  <TableCell
                    key={String(col.key)}
                    className={cn('text-sm',
                      col.align === 'right' && 'text-right',
                      col.align === 'center' && 'text-center')}
                  >
                    {col.render
                      ? col.render(row[col.key], row)
                      : String(row[col.key] ?? '')}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  )
}

// 조건부 색상 헬퍼
export function kpiRowColor(value: number, threshold: number, inverse = false): string {
  const isGood = inverse ? value <= threshold : value >= threshold
  if (isGood) return ''
  const ratio = inverse ? value / threshold : value / threshold
  if (ratio < 0.7) return 'bg-red-50 text-red-700'
  return 'bg-amber-50 text-amber-700'
}
```

---

## Step 14: /kpi/productivity 페이지

**파일**: `frontend/app/(mes)/kpi/productivity/page.tsx`

```tsx
'use client'
import { useState } from 'react'
import { PageHeader } from '@/components/mes/PageHeader'
import { FilterBar } from '@/components/mes/FilterBar'
import { KPIGauge } from '@/components/mes/kpi/KPIGauge'
import { KPITable, kpiRowColor } from '@/components/mes/kpi/KPITable'
import { SummaryCard } from '@/components/mes/SummaryCard'
import { useKPIProductivity, useKPISummary } from '@/lib/api/endpoints/kpi'
import type { ProductivityRow } from '@/lib/api/endpoints/kpi'

const PROCESS_OPTIONS = [
  { label: '전체 공정', value: '' },
  { label: '용접',     value: '용접' },
  { label: '가공',     value: '가공' },
  { label: '조립',     value: '조립' },
  { label: '도장',     value: '도장' },
]

export default function ProductivityKPIPage() {
  const [processType, setProcessType] = useState('')
  const { data: summary } = useKPISummary()
  const { data, isLoading } = useKPIProductivity({ process_type: processType || undefined })

  const leadTimeCat  = summary?.categories.find(c => c.type === 'lead_time')

  const columns = [
    { key: 'month'               as const, header: '기간',          align: 'center' as const },
    { key: 'process_type'        as const, header: '공정',          align: 'center' as const },
    { key: 'total_records'       as const, header: '총 LOT',        align: 'right'  as const },
    {
      key: 'avg_lead_time_hours' as const,
      header: '평균 리드타임(h)',
      align: 'right' as const,
      render: (v: ProductivityRow['avg_lead_time_hours'], row: ProductivityRow) => (
        <span className={Number(v) > 1100 ? 'text-amber-600 font-medium' : 'text-green-600'}>
          {Number(v).toLocaleString()}h
        </span>
      ),
    },
    {
      key: 'completion_rate_pct' as const,
      header: '완료율',
      align: 'right' as const,
      render: (v: ProductivityRow['completion_rate_pct']) => `${Number(v).toFixed(1)}%`,
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="생산성 KPI" subtitle="리드타임 · 완료율 · 가동률 현황" />

      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-3 md:col-span-1 flex justify-center">
          <KPIGauge
            label="평균 제조 리드타임"
            value={leadTimeCat?.value ?? 0}
            target={leadTimeCat?.target ?? 1100}
            unit="h"
            inverse
          />
        </div>
        <SummaryCard
          title="이번달 완료율"
          value={`${data?.rows?.[data.rows.length - 1]?.completion_rate_pct ?? 0}%`}
          className="col-span-3 md:col-span-1"
        />
        <SummaryCard
          title="집계 LOT 수"
          value={String(data?.rows?.reduce((s, r) => s + r.total_records, 0) ?? 0)}
          className="col-span-3 md:col-span-1"
        />
      </div>

      <FilterBar
        filters={[{ key: 'process_type', label: '공정', options: PROCESS_OPTIONS }]}
        values={{ process_type: processType }}
        onChange={v => setProcessType(v.process_type ?? '')}
      />

      <KPITable
        data={(data?.rows ?? []) as unknown as Record<string, unknown>[]}
        columns={columns as any}
        rowClassName={(row: any) => kpiRowColor(row.avg_lead_time_hours, 1100, true)}
      />
    </div>
  )
}
```

---

## Step 15: /kpi/quality 페이지

**파일**: `frontend/app/(mes)/kpi/quality/page.tsx`

```tsx
'use client'
import { useState } from 'react'
import { PageHeader } from '@/components/mes/PageHeader'
import { FilterBar } from '@/components/mes/FilterBar'
import { KPITable, kpiRowColor } from '@/components/mes/kpi/KPITable'
import { SummaryCard } from '@/components/mes/SummaryCard'
import { useKPIQuality } from '@/lib/api/endpoints/kpi'
import type { QualityRow } from '@/lib/api/endpoints/kpi'

export default function QualityKPIPage() {
  const [processType, setProcessType] = useState('')
  const { data, isLoading } = useKPIQuality({ process_type: processType || undefined })

  const avgDefect = data?.rows?.length
    ? (data.rows.reduce((s, r) => s + r.defect_rate_pct, 0) / data.rows.length).toFixed(2)
    : '0.00'
  const avgPass = data?.rows?.length
    ? (data.rows.reduce((s, r) => s + r.pass_rate_pct, 0) / data.rows.length).toFixed(1)
    : '0.0'

  const columns = [
    { key: 'month'         as const, header: '기간',    align: 'center' as const },
    { key: 'process_type'  as const, header: '공정',    align: 'center' as const },
    { key: 'total_lots'    as const, header: '총 LOT',  align: 'right'  as const },
    { key: 'defect_count'  as const, header: '불량 수', align: 'right'  as const },
    {
      key: 'defect_rate_pct' as const,
      header: '불량률(%)',
      align: 'right' as const,
      render: (v: QualityRow['defect_rate_pct']) => `${Number(v).toFixed(2)}%`,
    },
    {
      key: 'pass_rate_pct' as const,
      header: '합격률(%)',
      align: 'right' as const,
      render: (v: QualityRow['pass_rate_pct']) => (
        <span className={Number(v) >= 98 ? 'text-green-600' : Number(v) >= 95 ? 'text-amber-600' : 'text-red-600'}>
          {Number(v).toFixed(2)}%
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="품질 KPI" subtitle="공정별 불량률 · 합격률 현황" />
      <div className="grid grid-cols-2 gap-4">
        <SummaryCard title="평균 불량률" value={`${avgDefect}%`} highlight={Number(avgDefect) > 2} />
        <SummaryCard title="평균 합격률" value={`${avgPass}%`} />
      </div>
      <FilterBar
        filters={[{ key: 'process_type', label: '공정',
          options: [
            { label: '전체', value: '' },
            { label: '용접', value: '용접' },
            { label: '가공', value: '가공' },
          ]}
        ]}
        values={{ process_type: processType }}
        onChange={v => setProcessType(v.process_type ?? '')}
      />
      <KPITable
        data={(data?.rows ?? []) as unknown as Record<string, unknown>[]}
        columns={columns as any}
        rowClassName={(row: any) => kpiRowColor(row.defect_rate_pct, 2, true)}
      />
    </div>
  )
}
```

---

## Step 16: /kpi/delivery 페이지

**파일**: `frontend/app/(mes)/kpi/delivery/page.tsx`

```tsx
'use client'
import { PageHeader } from '@/components/mes/PageHeader'
import { TargetActualBar } from '@/components/mes/kpi/TargetActualBar'
import { KPITable } from '@/components/mes/kpi/KPITable'
import { useKPIDelivery } from '@/lib/api/endpoints/kpi'
import type { DeliveryRow } from '@/lib/api/endpoints/kpi'

export default function DeliveryKPIPage() {
  const { data } = useKPIDelivery({})
  const rows = data?.rows ?? []

  const latest = rows[rows.length - 1]
  const prevMonth = rows[rows.length - 2]
  const delta = latest && prevMonth
    ? (latest.delivery_rate_pct - prevMonth.delivery_rate_pct).toFixed(1)
    : null

  const columns = [
    { key: 'month'             as const, header: '기간',    align: 'center' as const },
    { key: 'customer_name'     as const, header: '고객사',  align: 'left'   as const },
    { key: 'total_orders'      as const, header: '총 수주', align: 'right'  as const },
    { key: 'on_time_count'     as const, header: '납기 준수', align: 'right' as const },
    {
      key: 'delivery_rate_pct' as const,
      header: '납기준수율',
      align: 'right' as const,
      render: (v: DeliveryRow['delivery_rate_pct']) => (
        <span className={Number(v) >= 80 ? 'text-green-600 font-semibold' : Number(v) >= 70 ? 'text-amber-600' : 'text-red-600'}>
          {Number(v).toFixed(1)}%
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="납기준수율 KPI"
        subtitle={delta ? `전월 대비 ${Number(delta) >= 0 ? '+' : ''}${delta}%p` : ''}
      />

      {latest && (
        <div className="p-4 bg-white rounded-lg border">
          <TargetActualBar
            label={`${latest.month} 납기준수율`}
            actual={latest.delivery_rate_pct}
            target={80}
          />
        </div>
      )}

      <KPITable
        data={rows as unknown as Record<string, unknown>[]}
        columns={columns as any}
      />
    </div>
  )
}
```

---

## Step 17: /kpi/equipment-oee 페이지

**파일**: `frontend/app/(mes)/kpi/equipment-oee/page.tsx`

```tsx
'use client'
import { useRouter } from 'next/navigation'
import { PageHeader } from '@/components/mes/PageHeader'
import { KPITable, kpiRowColor } from '@/components/mes/kpi/KPITable'
import { useKPIEquipmentOEE } from '@/lib/api/endpoints/kpi'
import type { OEERow } from '@/lib/api/endpoints/kpi'

export default function EquipmentOEEPage() {
  const router = useRouter()
  const { data } = useKPIEquipmentOEE({})

  const columns = [
    { key: 'equipment_name'  as const, header: '설비명',    align: 'left'   as const },
    { key: 'month'           as const, header: '기간',      align: 'center' as const },
    { key: 'availability_pct' as const, header: '가용률(%)', align: 'right' as const,
      render: (v: OEERow['availability_pct']) => `${Number(v).toFixed(1)}%` },
    { key: 'performance_pct' as const, header: '성능률(%)', align: 'right'  as const,
      render: (v: OEERow['performance_pct']) => `${Number(v).toFixed(1)}%` },
    { key: 'quality_pct'     as const, header: '품질률(%)', align: 'right'  as const,
      render: (v: OEERow['quality_pct']) => `${Number(v).toFixed(1)}%` },
    {
      key: 'oee_pct' as const,
      header: 'OEE(%)',
      align: 'right' as const,
      render: (v: OEERow['oee_pct']) => (
        <span className={`font-bold ${Number(v) >= 85 ? 'text-green-600' : Number(v) >= 70 ? 'text-amber-600' : 'text-red-600'}`}>
          {Number(v).toFixed(1)}%
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="설비 OEE" subtitle="가용률 × 성능률 × 품질률 (목표: 85%)" />
      <KPITable
        data={(data?.rows ?? []) as unknown as Record<string, unknown>[]}
        columns={columns as any}
        rowClassName={(row: any) => kpiRowColor(row.oee_pct, 70)}
        onRowClick={(row: any) => router.push(`/process/equipment/${row.equipment_id}`)}
      />
    </div>
  )
}
```

---

## Step 18: /kpi/trends 페이지

**파일**: `frontend/app/(mes)/kpi/trends/page.tsx`

```tsx
'use client'
import { useState } from 'react'
import { PageHeader } from '@/components/mes/PageHeader'
import { SegmentControl } from '@/components/mes/SegmentControl'
import { TrendLineChart } from '@/components/mes/kpi/TrendLineChart'
import { useKPITrend } from '@/lib/api/endpoints/kpi'

const KPI_TYPES = [
  { label: '납기준수율', value: 'delivery' },
  { label: '불량률',    value: 'defect' },
  { label: '합격률',    value: 'pass_rate' },
  { label: '생산성',    value: 'productivity' },
]

const MONTH_OPTIONS = [
  { label: '6개월',  value: 6 },
  { label: '12개월', value: 12 },
  { label: '24개월', value: 24 },
]

export default function KPITrendsPage() {
  const [kpiType, setKpiType] = useState('delivery')
  const [months, setMonths]   = useState(12)
  const { data, isLoading }   = useKPITrend(kpiType, months)

  return (
    <div className="space-y-6">
      <PageHeader title="KPI 추이 분석" subtitle="월별 KPI 추이 및 목표 대비 현황" />

      <div className="flex flex-wrap gap-4 items-center">
        <SegmentControl
          options={KPI_TYPES}
          value={kpiType}
          onChange={setKpiType}
        />
        <SegmentControl
          options={MONTH_OPTIONS.map(o => ({ ...o, value: String(o.value) }))}
          value={String(months)}
          onChange={v => setMonths(Number(v))}
        />
      </div>

      <div className="bg-white rounded-lg border p-4">
        {isLoading ? (
          <div className="h-72 flex items-center justify-center text-gray-400">
            로딩 중...
          </div>
        ) : data ? (
          <TrendLineChart
            series={data.series}
            target={data.target}
            label={data.label}
            unit={kpiType === 'lead_time' ? 'h' : '%'}
            height={320}
          />
        ) : null}
      </div>
    </div>
  )
}
```

---

## Step 19: /kpi/management 페이지

**파일**: `frontend/app/(mes)/kpi/management/page.tsx`

```tsx
'use client'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { PageHeader } from '@/components/mes/PageHeader'
import { KPITable } from '@/components/mes/kpi/KPITable'
import {
  useKPITargets, useUpsertKPITarget, type KPITarget,
} from '@/lib/api/endpoints/kpi'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const schema = z.object({
  kpi_type:     z.string().min(1),
  kpi_metric:   z.string().min(1),
  period_type:  z.string().min(1),
  target_value: z.coerce.number().positive(),
  unit:         z.string().optional(),
  effective_from: z.string().min(1),
  effective_to:   z.string().optional(),
  description:    z.string().optional(),
})
type FormData = z.infer<typeof schema>

export default function KPIManagementPage() {
  const { data: targets } = useKPITargets()
  const { mutate, isPending } = useUpsertKPITarget()
  const [editTarget, setEditTarget] = useState<KPITarget | null>(null)

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: editTarget ?? {},
  })

  const onSubmit = (data: FormData) => {
    mutate(
      { id: editTarget?.id ?? 0, ...data } as KPITarget,
      { onSuccess: () => { reset(); setEditTarget(null) } }
    )
  }

  const columns = [
    { key: 'kpi_type'     as const, header: 'KPI 유형',   align: 'center' as const },
    { key: 'kpi_metric'   as const, header: '지표',        align: 'left'   as const },
    { key: 'target_value' as const, header: '목표값',      align: 'right'  as const },
    { key: 'unit'         as const, header: '단위',        align: 'center' as const },
    { key: 'effective_from' as const, header: '적용 시작', align: 'center' as const },
    { key: 'description'  as const, header: '설명',        align: 'left'   as const },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="KPI 목표값 관리" subtitle="system_admin 전용" />

      <form onSubmit={handleSubmit(onSubmit)} className="bg-white rounded-lg border p-4 grid grid-cols-3 gap-4">
        <Input placeholder="KPI 유형 (delivery, quality, ...)" {...register('kpi_type')} />
        <Input placeholder="지표 (delivery_rate, defect_rate, ...)" {...register('kpi_metric')} />
        <Input placeholder="기간 유형 (monthly, quarterly)" {...register('period_type')} />
        <Input type="number" step="0.01" placeholder="목표값" {...register('target_value')} />
        <Input placeholder="단위 (%, hours, ...)" {...register('unit')} />
        <Input type="date" {...register('effective_from')} />
        <Input placeholder="설명" className="col-span-2" {...register('description')} />
        <Button type="submit" disabled={isPending} className="col-span-1">
          {editTarget ? '수정' : '등록'}
        </Button>
      </form>

      <KPITable
        data={(targets ?? []) as unknown as Record<string, unknown>[]}
        columns={columns as any}
        onRowClick={(row: any) => setEditTarget(row as KPITarget)}
      />
    </div>
  )
}
```

---

## Step 20: MSW handlers index 업데이트

**파일**: `frontend/mocks/handlers/index.ts` — 기존 파일에 추가

```typescript
import { kpiHandlers } from './kpiHandlers'

export const handlers = [
  ...inventoryHandlers,
  ...m3Handlers,
  ...shipmentHandlers,
  ...m5Handlers,
  // M6, M7, M8, M9 handlers ...
  ...kpiHandlers,   // M10 추가
]
```

---

## 성능 요구사항 요약

| 지표 | 기준 |
|------|------|
| 집계 쿼리 응답 (캐시 miss) | < 2초 |
| Redis 캐시 hit 응답 | < 200ms |
| KPI 목표값 캐시 TTL | 10분 |
| KPI 집계 캐시 TTL | 5분 |
| 목표값 수정 후 캐시 무효화 | 즉시 (invalidate_kpi_cache) |

---

## RBAC 매핑

| 역할 | 조회 | 목표값 수정 |
|------|------|------------|
| executive | ✅ | ❌ |
| manager | ✅ | ❌ |
| quality_mgr | ✅ | ❌ |
| operator | ✅ (담당 라인) | ❌ |
| viewer | ✅ | ❌ |
| system_admin | ✅ | ✅ |

---

## Version History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0 | 2026-06-08 | 초안 — 20단계 구현 설계, 4개 신규 컴포넌트, 9개 API 엔드포인트, kpi_targets 마이그레이션 | Design |
