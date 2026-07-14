from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel
from datetime import date

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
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
