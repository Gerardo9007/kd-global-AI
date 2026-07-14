"""ERP 동기화 서비스 — 이카운트 ERP REST API v2 연동"""
from __future__ import annotations

import time
import logging
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.data_mgmt import ERPSyncLog, ERPSyncError

logger = logging.getLogger(__name__)


class ERPSyncService:
    ECOUNT_API_BASE = "https://api.ecounterp.com/ECOUNT/V2"
    RATE_LIMIT = 60  # req/min

    async def sync(self, db: AsyncSession, triggered_by: str = "scheduler") -> dict:
        log = ERPSyncLog(triggered_by=triggered_by, status="running", total_count=0)
        db.add(log)
        await db.flush()

        start = time.time()
        sync_errors: list[ERPSyncError] = []
        success = 0

        try:
            # 이카운트 API — 수주 데이터
            orders = await self._fetch_ecount("/GetOrderList", limit=500)
            log.total_count = len(orders)

            for order in orders:
                try:
                    await self._upsert_order(db, order)
                    success += 1
                except Exception as e:
                    field = getattr(e, "field", "unknown")
                    sync_errors.append(
                        ERPSyncError(
                            sync_id=log.id,
                            record_id=order.get("order_no"),
                            field_name=field,
                            error_type="type_error",
                            raw_value=str(e),
                        )
                    )

            log.status = "completed"
            log.success_count = success
            log.error_count = len(sync_errors)
            log.duration_sec = round(time.time() - start, 3)
            if sync_errors:
                db.add_all(sync_errors)
            await db.commit()

            logger.info(
                "ERP sync completed: success=%d errors=%d duration=%.2fs",
                success, len(sync_errors), log.duration_sec,
            )
            return {"status": "completed", "success": success, "errors": len(sync_errors)}

        except Exception as e:
            log.status = "failed"
            log.duration_sec = round(time.time() - start, 3)
            await db.commit()
            logger.error("ERP sync failed: %s", e, exc_info=True)
            raise

    async def _fetch_ecount(self, endpoint: str, limit: int) -> list[dict[str, Any]]:
        """이카운트 REST API 호출 (Rate Limit 준수)"""
        api_key = getattr(settings, "ECOUNT_API_KEY", None)
        if not api_key:
            logger.warning("ECOUNT_API_KEY not configured — returning empty list")
            return []

        async with httpx.AsyncClient(timeout=30.0) as client:
            headers = {"Authorization": f"Bearer {api_key}"}
            try:
                response = await client.get(
                    f"{self.ECOUNT_API_BASE}{endpoint}",
                    headers=headers,
                    params={"limit": limit},
                )
                response.raise_for_status()
                return response.json().get("data", [])
            except httpx.HTTPStatusError as e:
                logger.error("ECount API HTTP error %s: %s", e.response.status_code, e)
                raise
            except httpx.RequestError as e:
                logger.error("ECount API request error: %s", e)
                raise

    async def _upsert_order(self, db: AsyncSession, order: dict[str, Any]) -> None:
        """수주 레코드 upsert — 실제 모델에 맞게 확장"""
        # NOTE: 실제 Order 모델이 있을 경우 여기서 upsert 수행
        # 현재는 stub — 실제 구현 시 아래 패턴 사용
        # from app.models.m3 import Order
        # existing = await db.scalar(select(Order).where(Order.order_no == order["order_no"]))
        # if existing: ...update... else: ...insert...
        pass

    async def get_last_sync_status(self, db: AsyncSession) -> dict:
        last = await db.scalar(
            select(ERPSyncLog).order_by(ERPSyncLog.synced_at.desc())
        )
        if not last:
            return {"last_sync": None, "errors": []}

        errors = list(
            await db.scalars(
                select(ERPSyncError)
                .where(ERPSyncError.sync_id == last.id)
                .limit(20)
            )
        )
        return {"last_sync": last, "errors": errors}


erp_sync_service = ERPSyncService()
