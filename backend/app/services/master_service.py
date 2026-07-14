"""M7 기준정보관리 — Repository + Service (Step 11)"""
from __future__ import annotations

import json
import logging
from typing import Any
from uuid import UUID

from redis.asyncio import Redis
from sqlalchemy import select, update, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.master import (
    Customer,
    EquipmentMaster,
    Process,
    Product,
    QualityStandard,
    WorkStandard,
)

logger = logging.getLogger(__name__)

LOOKUP_TTL = 60  # seconds


class MasterRepository:
    """Redis-backed repository for master data lookups and CRUD."""

    # ── Lookup (공통) ──────────────────────────────────────────────────────────
    async def get_lookup(
        self,
        db: AsyncSession,
        redis: Redis,
        lookup_type: str,
        q: str | None = None,
    ) -> dict[str, Any]:
        cache_key = f"master:lookup:{lookup_type}:{q or ''}"
        cached = await redis.get(cache_key)
        if cached:
            return json.loads(cached)

        table_map: dict[str, Any] = {
            "customers":  Customer,
            "suppliers":  Customer,
            "products":   Product,
            "processes":  Process,
            "equipment":  EquipmentMaster,
        }
        model = table_map.get(lookup_type)
        if model is None:
            return {"type": lookup_type, "items": []}

        stmt = select(model).where(model.is_active == True)  # noqa: E712
        if lookup_type == "suppliers":
            stmt = stmt.where(Customer.type == "supplier")
        elif lookup_type == "customers":
            stmt = stmt.where(Customer.type == "client")
        if q:
            stmt = stmt.where(model.name.ilike(f"%{q}%"))
        stmt = stmt.limit(100)

        try:
            result = await db.execute(stmt)
            items = [
                {"id": str(r.id), "code": r.code, "name": r.name}
                for r in result.scalars().all()
            ]
        except Exception as e:
            logger.warning("master lookup 조회 실패 (type=%s): %s", lookup_type, e)
            items = []

        response: dict[str, Any] = {"type": lookup_type, "items": items}
        await redis.setex(cache_key, LOOKUP_TTL, json.dumps(response))
        return response

    async def invalidate_lookup_cache(self, redis: Redis, lookup_type: str) -> None:
        keys = await redis.keys(f"master:lookup:{lookup_type}:*")
        if keys:
            await redis.delete(*keys)

    # ── Customers ──────────────────────────────────────────────────────────────
    async def list_customers(
        self,
        db: AsyncSession,
        q: str | None = None,
        customer_type: str | None = None,
        is_active: bool = True,
        page: int = 1,
        size: int = 20,
    ) -> dict[str, Any]:
        stmt = select(Customer).where(Customer.is_active == is_active)
        if q:
            stmt = stmt.where(Customer.name.ilike(f"%{q}%"))
        if customer_type:
            stmt = stmt.where(Customer.type == customer_type)
        total = await db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        result = await db.execute(stmt.offset((page - 1) * size).limit(size))
        return {
            "items": result.scalars().all(),
            "total": total,
            "page": page,
            "size": size,
        }

    async def get_customer(self, db: AsyncSession, customer_id: UUID) -> Customer | None:
        return await db.get(Customer, customer_id)

    async def create_customer(self, db: AsyncSession, data: dict[str, Any]) -> Customer:
        customer = Customer(**data)
        db.add(customer)
        await db.commit()
        await db.refresh(customer)
        return customer

    async def update_customer(
        self, db: AsyncSession, customer_id: UUID, data: dict[str, Any]
    ) -> Customer | None:
        customer = await db.get(Customer, customer_id)
        if not customer:
            return None
        for k, v in data.items():
            setattr(customer, k, v)
        await db.commit()
        await db.refresh(customer)
        return customer

    async def toggle_customer_active(
        self, db: AsyncSession, customer_id: UUID
    ) -> Customer | None:
        customer = await db.get(Customer, customer_id)
        if not customer:
            return None
        customer.is_active = not customer.is_active
        await db.commit()
        await db.refresh(customer)
        return customer

    # ── Work Standards ─────────────────────────────────────────────────────────
    async def list_work_standards(
        self,
        db: AsyncSession,
        process_code: str | None = None,
        is_current: bool | None = None,
        page: int = 1,
        size: int = 20,
    ) -> dict[str, Any]:
        stmt = select(WorkStandard).where(WorkStandard.is_active == True)  # noqa: E712
        if process_code:
            stmt = stmt.where(WorkStandard.process_code == process_code)
        if is_current is not None:
            stmt = stmt.where(WorkStandard.is_current == is_current)
        total = await db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        result = await db.execute(stmt.offset((page - 1) * size).limit(size))
        return {
            "items": result.scalars().all(),
            "total": total,
            "page": page,
            "size": size,
        }

    async def set_current_work_standard(
        self, db: AsyncSession, standard_id: UUID
    ) -> dict[str, Any] | None:
        std = await db.get(WorkStandard, standard_id)
        if not std:
            return None
        await db.execute(
            update(WorkStandard)
            .where(WorkStandard.process_code == std.process_code)
            .values(is_current=False)
        )
        std.is_current = True
        await db.commit()
        return {"status": "ok", "current_version": std.version}


master_repo = MasterRepository()


class MasterService:
    """Service layer for M7 기준정보관리 — delegates to MasterRepository."""

    async def get_lookup(
        self,
        db: AsyncSession,
        redis: Redis,
        lookup_type: str,
        q: str | None = None,
    ) -> dict[str, Any]:
        return await master_repo.get_lookup(db, redis, lookup_type, q)

    async def list_customers(
        self,
        db: AsyncSession,
        q: str | None = None,
        customer_type: str | None = None,
        is_active: bool = True,
        page: int = 1,
        size: int = 20,
    ) -> dict[str, Any]:
        return await master_repo.list_customers(db, q, customer_type, is_active, page, size)

    async def get_customer(self, db: AsyncSession, customer_id: UUID) -> Customer | None:
        return await master_repo.get_customer(db, customer_id)

    async def create_customer(
        self,
        db: AsyncSession,
        redis: Redis,
        data: dict[str, Any],
    ) -> Customer:
        customer = await master_repo.create_customer(db, data)
        await master_repo.invalidate_lookup_cache(redis, "customers")
        await master_repo.invalidate_lookup_cache(redis, "suppliers")
        return customer

    async def update_customer(
        self,
        db: AsyncSession,
        redis: Redis,
        customer_id: UUID,
        data: dict[str, Any],
    ) -> Customer | None:
        customer = await master_repo.update_customer(db, customer_id, data)
        if customer:
            await master_repo.invalidate_lookup_cache(redis, "customers")
            await master_repo.invalidate_lookup_cache(redis, "suppliers")
        return customer

    async def toggle_customer_active(
        self,
        db: AsyncSession,
        redis: Redis,
        customer_id: UUID,
    ) -> Customer | None:
        customer = await master_repo.toggle_customer_active(db, customer_id)
        if customer:
            await master_repo.invalidate_lookup_cache(redis, "customers")
            await master_repo.invalidate_lookup_cache(redis, "suppliers")
        return customer

    async def list_work_standards(
        self,
        db: AsyncSession,
        process_code: str | None = None,
        is_current: bool | None = None,
        page: int = 1,
        size: int = 20,
    ) -> dict[str, Any]:
        return await master_repo.list_work_standards(db, process_code, is_current, page, size)

    async def set_current_work_standard(
        self,
        db: AsyncSession,
        standard_id: UUID,
    ) -> dict[str, Any] | None:
        return await master_repo.set_current_work_standard(db, standard_id)


master_service = MasterService()
