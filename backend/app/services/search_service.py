"""통합 검색 서비스 — FTS + LOT 기반 Digital Thread"""
from __future__ import annotations

import hashlib
import json
import logging
from datetime import date
from typing import Optional

from fastapi import HTTPException
from redis.asyncio import Redis
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)


class SearchService:
    async def search(
        self,
        db: AsyncSession,
        redis: Redis,
        q: Optional[str],
        lot: Optional[str],
        module: Optional[str],
        date_from: Optional[date],
        date_to: Optional[date],
        page: int = 1,
        size: int = 20,
    ) -> dict:
        cache_key = (
            f"search:{hashlib.md5(f'{q}{lot}{module}{date_from}{date_to}{page}'.encode()).hexdigest()}"
        )
        cached = await redis.get(cache_key)
        if cached:
            return json.loads(cached)

        results: list[dict] = []

        # PostgreSQL FTS 검색
        if q:
            try:
                stmt = text("""
                    SELECT 'receipt' as source, id::text, lot_id as code,
                           spec as description, received_at as created_at
                    FROM receipts
                    WHERE to_tsvector('simple', lot_id || ' ' || COALESCE(note,''))
                          @@ plainto_tsquery('simple', :q)
                    LIMIT 50
                """)
                result = await db.execute(stmt, {"q": q})
                rows = result.mappings().all()
                for row in rows:
                    results.append(dict(row))
            except Exception as e:
                logger.warning("FTS search failed: %s", e)

        if lot:
            # LOT 정확 매칭 — receipts 테이블
            try:
                stmt = text("""
                    SELECT 'receipt' as source, id::text, lot_id as code,
                           spec as description, lot_id, received_at as created_at
                    FROM receipts
                    WHERE lot_id = :lot
                    LIMIT 1
                """)
                result = await db.execute(stmt, {"lot": lot})
                row = result.mappings().first()
                if row:
                    results.insert(0, dict(row))
            except Exception as e:
                logger.warning("LOT exact match failed: %s", e)

        # 모듈 필터 및 날짜 필터는 실제 모델 연동 시 확장
        offset = (page - 1) * size
        paginated = results[offset: offset + size]

        response: dict = {"items": paginated, "total": len(results), "page": page}
        try:
            await redis.setex(cache_key, 60, json.dumps(response, default=str))
        except Exception as e:
            logger.warning("Redis cache set failed: %s", e)

        return response

    async def get_digital_thread(self, db: AsyncSession, lot_id: str) -> dict:
        """LOT 기준 전 모듈 이력 타임라인"""
        timeline: list[dict] = []

        # M2 입고 이력
        try:
            stmt = text("""
                SELECT id::text, lot_id, spec, received_at, note
                FROM receipts WHERE lot_id = :lot_id LIMIT 1
            """)
            result = await db.execute(stmt, {"lot_id": lot_id})
            row = result.mappings().first()
            if row:
                data = dict(row)
                timeline.append({
                    "step": "입고",
                    "source": "m2",
                    "data": data,
                    "timestamp": str(data.get("received_at", "")),
                })
            else:
                raise HTTPException(status_code=404, detail="LOT을 찾을 수 없습니다")
        except HTTPException:
            raise
        except Exception as e:
            logger.warning("Digital thread receipt lookup failed: %s", e)
            raise HTTPException(status_code=404, detail="LOT을 찾을 수 없습니다")

        # M5 공정 이력
        try:
            stmt = text("""
                SELECT id::text, lot_id, process_code, started_at, finished_at, status
                FROM process_records
                WHERE lot_id = :lot_id
                ORDER BY started_at ASC
            """)
            result = await db.execute(stmt, {"lot_id": lot_id})
            rows = result.mappings().all()
            for pr in rows:
                data = dict(pr)
                timeline.append({
                    "step": f"공정: {data.get('process_code', '')}",
                    "source": "m5",
                    "data": data,
                    "timestamp": str(data.get("started_at", "")),
                })
        except Exception as e:
            logger.warning("Digital thread process records failed: %s", e)

        # M4 출하 이력
        try:
            stmt = text("""
                SELECT si.id::text, si.lot_id, si.qty, s.shipment_no, s.actual_date as created_at
                FROM shipment_items si
                JOIN shipments s ON s.id = si.shipment_id
                WHERE si.lot_id = :lot_id
                LIMIT 1
            """)
            result = await db.execute(stmt, {"lot_id": lot_id})
            row = result.mappings().first()
            if row:
                data = dict(row)
                timeline.append({
                    "step": "출하",
                    "source": "m4",
                    "data": data,
                    "timestamp": str(data.get("created_at", "")),
                })
        except Exception as e:
            logger.warning("Digital thread shipment lookup failed: %s", e)

        # 타임라인 정렬
        timeline.sort(key=lambda x: x["timestamp"])
        return {"lot_id": lot_id, "timeline": timeline}

    async def aggregate_for_chart(
        self,
        db: AsyncSession,
        redis: Redis,
        metric: str,
        period: str,
        aggregation: str = "daily",
    ) -> dict:
        """시각화용 집계 데이터"""
        cache_key = f"viz:{metric}:{period}:{aggregation}"
        cached = await redis.get(cache_key)
        if cached:
            return json.loads(cached)

        # 메트릭별 쿼리 매핑
        metric_queries: dict[str, str] = {
            "inventory": """
                SELECT date_trunc('day', received_at)::date::text as label,
                       COUNT(*)::float as value
                FROM receipts
                GROUP BY 1 ORDER BY 1 DESC LIMIT 30
            """,
            "shipment": """
                SELECT date_trunc('day', actual_date)::date::text as label,
                       COUNT(*)::float as value
                FROM shipments
                WHERE actual_date IS NOT NULL
                GROUP BY 1 ORDER BY 1 DESC LIMIT 30
            """,
            "process": """
                SELECT date_trunc('day', started_at)::date::text as label,
                       COUNT(*)::float as value
                FROM process_records
                GROUP BY 1 ORDER BY 1 DESC LIMIT 30
            """,
        }

        sql = metric_queries.get(metric)
        data: list[dict] = []
        if sql:
            try:
                result = await db.execute(text(sql))
                data = [{"label": r["label"], "value": r["value"]} for r in result.mappings().all()]
            except Exception as e:
                logger.warning("Chart aggregation failed for metric=%s: %s", metric, e)

        response = {"metric": metric, "period": period, "aggregation": aggregation, "data": data}
        try:
            await redis.setex(cache_key, 300, json.dumps(response, default=str))
        except Exception as e:
            logger.warning("Redis viz cache set failed: %s", e)

        return response


search_service = SearchService()
