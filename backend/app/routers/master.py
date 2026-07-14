"""M7 기준정보관리 — FastAPI 라우터"""
import json
from typing import Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.redis import get_redis
from app.models.master import (
    Customer, EquipmentMaster, Process, Product,
    QualityStandard, WorkStandard,
)
from app.schemas.master_schema import (
    CustomerCreate, CustomerListResponse, CustomerResponse, CustomerUpdate,
    EquipmentMasterCreate, EquipmentMasterListResponse,
    EquipmentMasterResponse, EquipmentMasterUpdate,
    LookupResponse,
    ProcessCreate, ProcessListResponse, ProcessResponse, ProcessUpdate,
    ProductCreate, ProductListResponse, ProductResponse, ProductUpdate,
    QualityStandardCreate, QualityStandardListResponse,
    QualityStandardResponse, QualityStandardUpdate,
    WorkStandardCreate, WorkStandardListResponse,
    WorkStandardResponse, WorkStandardUpdate,
)

router = APIRouter()


# ─── Audit helper ─────────────────────────────────────────────────────────────

async def _log_audit(
    db: AsyncSession,
    action: str,
    resource: str,
    resource_id: str,
    user_id: str,
    diff: Optional[dict] = None,
) -> None:
    """audit_log 테이블이 있으면 기록, 없으면 silently pass"""
    try:
        from app.models.m4 import AuditLog  # type: ignore
        log = AuditLog(
            action=action,
            resource=resource,
            resource_id=resource_id,
            user_id=user_id,
            diff=diff or {},
        )
        db.add(log)
        # commit은 라우터 종료 시 get_db에서 처리
    except Exception:
        pass


# ─── Lookup API (공통) ────────────────────────────────────────────────────────

@router.get("/lookup", response_model=LookupResponse, summary="마스터 Lookup (공통)")
async def lookup(
    type: Literal["customers", "products", "processes", "equipment", "suppliers"] = Query(...),
    q: Optional[str] = Query(None),
    redis=Depends(get_redis),
    db: AsyncSession = Depends(get_db),
):
    cache_key = f"master:lookup:{type}:{q or ''}"
    cached = await redis.get(cache_key)
    if cached:
        return json.loads(cached)

    table_map = {
        "customers": Customer,
        "suppliers": Customer,
        "products": Product,
        "processes": Process,
        "equipment": EquipmentMaster,
    }
    model = table_map[type]
    stmt = select(model).where(model.is_active == True)  # noqa: E712
    if type == "suppliers":
        stmt = stmt.where(Customer.type == "supplier")
    elif type == "customers":
        stmt = stmt.where(Customer.type == "client")
    if q:
        stmt = stmt.where(model.name.ilike(f"%{q}%"))
    stmt = stmt.limit(100)

    result = await db.execute(stmt)
    items = [
        {"id": str(r.id), "code": r.code, "name": r.name}
        for r in result.scalars().all()
    ]
    response = {"type": type, "items": items}
    await redis.setex(cache_key, 60, json.dumps(response))
    return response


# ─── Customers ────────────────────────────────────────────────────────────────

@router.get("/customers", response_model=CustomerListResponse, summary="거래처 목록")
async def list_customers(
    q: Optional[str] = Query(None),
    type: Optional[str] = Query(None),
    is_active: bool = Query(True),
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Customer).where(Customer.is_active == is_active)
    if q:
        stmt = stmt.where(Customer.name.ilike(f"%{q}%"))
    if type:
        stmt = stmt.where(Customer.type == type)

    total = await db.scalar(select(func.count()).select_from(stmt.subquery()))
    result = await db.execute(stmt.order_by(Customer.code).offset((page - 1) * size).limit(size))
    return CustomerListResponse(
        items=result.scalars().all(),
        total=total or 0,
        page=page,
        size=size,
    )


@router.post("/customers", response_model=CustomerResponse, status_code=201, summary="거래처 등록")
async def create_customer(
    data: CustomerCreate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles(["manager", "system_admin"])),
):
    existing = await db.scalar(select(Customer).where(Customer.code == data.code))
    if existing:
        raise HTTPException(400, detail="이미 등록된 코드입니다")
    customer = Customer(**data.model_dump())
    db.add(customer)
    await db.flush()
    await _log_audit(db, "MASTER_CREATE", "customers", str(customer.id), current_user["sub"])
    await db.commit()
    await db.refresh(customer)
    return customer


@router.get("/customers/{id}", response_model=CustomerResponse, summary="거래처 단건 조회")
async def get_customer(id: UUID, db: AsyncSession = Depends(get_db)):
    customer = await db.get(Customer, id)
    if not customer:
        raise HTTPException(404, detail="거래처를 찾을 수 없습니다")
    return customer


@router.put("/customers/{id}", response_model=CustomerResponse, summary="거래처 수정")
async def update_customer(
    id: UUID,
    data: CustomerUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles(["manager", "system_admin"])),
):
    customer = await db.get(Customer, id)
    if not customer:
        raise HTTPException(404, detail="거래처를 찾을 수 없습니다")
    old_data = {k: getattr(customer, k) for k in data.model_fields_set}
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(customer, k, v)
    await _log_audit(db, "MASTER_UPDATE", "customers", str(id), current_user["sub"],
                     {"before": old_data, "after": data.model_dump(exclude_unset=True)})
    await db.commit()
    await db.refresh(customer)
    return customer


# ─── Products ─────────────────────────────────────────────────────────────────

@router.get("/products", response_model=ProductListResponse, summary="제품 목록")
async def list_products(
    q: Optional[str] = Query(None),
    is_active: bool = Query(True),
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Product).where(Product.is_active == is_active)
    if q:
        stmt = stmt.where(Product.name.ilike(f"%{q}%"))
    total = await db.scalar(select(func.count()).select_from(stmt.subquery()))
    result = await db.execute(stmt.order_by(Product.code).offset((page - 1) * size).limit(size))
    return ProductListResponse(items=result.scalars().all(), total=total or 0, page=page, size=size)


@router.post("/products", response_model=ProductResponse, status_code=201, summary="제품 등록")
async def create_product(
    data: ProductCreate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles(["manager", "system_admin"])),
):
    existing = await db.scalar(select(Product).where(Product.code == data.code))
    if existing:
        raise HTTPException(400, detail="이미 등록된 코드입니다")
    product = Product(**data.model_dump())
    db.add(product)
    await db.flush()
    await _log_audit(db, "MASTER_CREATE", "products", str(product.id), current_user["sub"])
    await db.commit()
    await db.refresh(product)
    return product


@router.get("/products/{id}", response_model=ProductResponse, summary="제품 단건 조회")
async def get_product(id: UUID, db: AsyncSession = Depends(get_db)):
    product = await db.get(Product, id)
    if not product:
        raise HTTPException(404, detail="제품을 찾을 수 없습니다")
    return product


@router.put("/products/{id}", response_model=ProductResponse, summary="제품 수정")
async def update_product(
    id: UUID,
    data: ProductUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles(["manager", "system_admin"])),
):
    product = await db.get(Product, id)
    if not product:
        raise HTTPException(404, detail="제품을 찾을 수 없습니다")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(product, k, v)
    await db.commit()
    await db.refresh(product)
    return product


# ─── Processes ────────────────────────────────────────────────────────────────

@router.get("/processes", response_model=ProcessListResponse, summary="공정 목록")
async def list_processes(
    q: Optional[str] = Query(None),
    is_active: bool = Query(True),
    page: int = Query(1, ge=1),
    size: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Process).where(Process.is_active == is_active)
    if q:
        stmt = stmt.where(Process.name.ilike(f"%{q}%"))
    total = await db.scalar(select(func.count()).select_from(stmt.subquery()))
    result = await db.execute(stmt.order_by(Process.sequence).offset((page - 1) * size).limit(size))
    return ProcessListResponse(items=result.scalars().all(), total=total or 0, page=page, size=size)


@router.post("/processes", response_model=ProcessResponse, status_code=201, summary="공정 등록")
async def create_process(
    data: ProcessCreate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles(["manager", "system_admin"])),
):
    existing = await db.scalar(select(Process).where(Process.code == data.code))
    if existing:
        raise HTTPException(400, detail="이미 등록된 코드입니다")
    process = Process(**data.model_dump())
    db.add(process)
    await db.flush()
    await _log_audit(db, "MASTER_CREATE", "processes", str(process.id), current_user["sub"])
    await db.commit()
    await db.refresh(process)
    return process


@router.get("/processes/{id}", response_model=ProcessResponse, summary="공정 단건 조회")
async def get_process(id: UUID, db: AsyncSession = Depends(get_db)):
    process = await db.get(Process, id)
    if not process:
        raise HTTPException(404, detail="공정을 찾을 수 없습니다")
    return process


@router.put("/processes/{id}", response_model=ProcessResponse, summary="공정 수정")
async def update_process(
    id: UUID,
    data: ProcessUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles(["manager", "system_admin"])),
):
    process = await db.get(Process, id)
    if not process:
        raise HTTPException(404, detail="공정을 찾을 수 없습니다")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(process, k, v)
    await db.commit()
    await db.refresh(process)
    return process


# ─── Equipment Master ─────────────────────────────────────────────────────────

@router.get("/equipment", response_model=EquipmentMasterListResponse, summary="설비 마스터 목록")
async def list_equipment(
    q: Optional[str] = Query(None),
    process_code: Optional[str] = Query(None),
    is_active: bool = Query(True),
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(EquipmentMaster).where(EquipmentMaster.is_active == is_active)
    if q:
        stmt = stmt.where(EquipmentMaster.name.ilike(f"%{q}%"))
    if process_code:
        stmt = stmt.where(EquipmentMaster.process_code == process_code)
    total = await db.scalar(select(func.count()).select_from(stmt.subquery()))
    result = await db.execute(stmt.order_by(EquipmentMaster.code).offset((page - 1) * size).limit(size))
    return EquipmentMasterListResponse(items=result.scalars().all(), total=total or 0, page=page, size=size)


@router.post("/equipment", response_model=EquipmentMasterResponse, status_code=201, summary="설비 등록")
async def create_equipment(
    data: EquipmentMasterCreate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles(["manager", "system_admin"])),
):
    existing = await db.scalar(select(EquipmentMaster).where(EquipmentMaster.code == data.code))
    if existing:
        raise HTTPException(400, detail="이미 등록된 코드입니다")
    eq = EquipmentMaster(**data.model_dump())
    db.add(eq)
    await db.flush()
    await _log_audit(db, "MASTER_CREATE", "equipment_master", str(eq.id), current_user["sub"])
    await db.commit()
    await db.refresh(eq)
    return eq


@router.get("/equipment/{id}", response_model=EquipmentMasterResponse, summary="설비 단건 조회")
async def get_equipment(id: UUID, db: AsyncSession = Depends(get_db)):
    eq = await db.get(EquipmentMaster, id)
    if not eq:
        raise HTTPException(404, detail="설비를 찾을 수 없습니다")
    return eq


@router.put("/equipment/{id}", response_model=EquipmentMasterResponse, summary="설비 수정")
async def update_equipment(
    id: UUID,
    data: EquipmentMasterUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles(["manager", "system_admin"])),
):
    eq = await db.get(EquipmentMaster, id)
    if not eq:
        raise HTTPException(404, detail="설비를 찾을 수 없습니다")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(eq, k, v)
    await db.commit()
    await db.refresh(eq)
    return eq


# ─── Work Standards ───────────────────────────────────────────────────────────

@router.get("/work-standards", response_model=WorkStandardListResponse, summary="작업표준서 목록")
async def list_work_standards(
    process_code: Optional[str] = Query(None),
    is_current: Optional[bool] = Query(None),
    is_active: bool = Query(True),
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(WorkStandard).where(WorkStandard.is_active == is_active)
    if process_code:
        stmt = stmt.where(WorkStandard.process_code == process_code)
    if is_current is not None:
        stmt = stmt.where(WorkStandard.is_current == is_current)
    total = await db.scalar(select(func.count()).select_from(stmt.subquery()))
    result = await db.execute(
        stmt.order_by(WorkStandard.process_code, WorkStandard.version.desc())
            .offset((page - 1) * size).limit(size)
    )
    return WorkStandardListResponse(items=result.scalars().all(), total=total or 0, page=page, size=size)


@router.post("/work-standards", response_model=WorkStandardResponse, status_code=201, summary="작업표준서 등록")
async def create_work_standard(
    data: WorkStandardCreate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles(["manager", "system_admin"])),
):
    existing = await db.scalar(
        select(WorkStandard).where(
            WorkStandard.process_code == data.process_code,
            WorkStandard.version == data.version,
        )
    )
    if existing:
        raise HTTPException(400, detail="동일한 공정코드·버전이 이미 존재합니다")
    steps_data = [s.model_dump() for s in data.steps]
    std = WorkStandard(
        process_code=data.process_code,
        version=data.version,
        title=data.title,
        steps=steps_data,
        created_by=UUID(current_user["sub"]) if current_user.get("sub") else None,
    )
    db.add(std)
    await db.flush()
    await _log_audit(db, "MASTER_CREATE", "work_standards", str(std.id), current_user["sub"])
    await db.commit()
    await db.refresh(std)
    return std


@router.get("/work-standards/{id}", response_model=WorkStandardResponse, summary="작업표준서 단건 조회")
async def get_work_standard(id: UUID, db: AsyncSession = Depends(get_db)):
    std = await db.get(WorkStandard, id)
    if not std:
        raise HTTPException(404, detail="작업표준서를 찾을 수 없습니다")
    return std


@router.put("/work-standards/{id}", response_model=WorkStandardResponse, summary="작업표준서 수정")
async def update_work_standard(
    id: UUID,
    data: WorkStandardUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles(["manager", "system_admin"])),
):
    std = await db.get(WorkStandard, id)
    if not std:
        raise HTTPException(404, detail="작업표준서를 찾을 수 없습니다")
    update_data = data.model_dump(exclude_unset=True)
    if "steps" in update_data and update_data["steps"] is not None:
        update_data["steps"] = [s if isinstance(s, dict) else s for s in update_data["steps"]]
    for k, v in update_data.items():
        setattr(std, k, v)
    await db.commit()
    await db.refresh(std)
    return std


@router.post("/work-standards/{id}/set-current", summary="작업표준서 현행 버전 지정")
async def set_current_work_standard(
    id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles(["manager", "system_admin"])),
):
    std = await db.get(WorkStandard, id)
    if not std:
        raise HTTPException(404, detail="작업표준서를 찾을 수 없습니다")
    # 같은 process_code의 기존 current 해제
    await db.execute(
        update(WorkStandard)
        .where(WorkStandard.process_code == std.process_code)
        .values(is_current=False)
    )
    std.is_current = True
    await db.commit()
    return {"status": "ok", "current_version": std.version, "id": str(id)}


# ─── Quality Standards ────────────────────────────────────────────────────────

@router.get("/quality-standards", response_model=QualityStandardListResponse, summary="품질기준서 목록")
async def list_quality_standards(
    target_code: Optional[str] = Query(None),
    target_type: Optional[str] = Query(None),
    is_current: Optional[bool] = Query(None),
    is_active: bool = Query(True),
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(QualityStandard).where(QualityStandard.is_active == is_active)
    if target_code:
        stmt = stmt.where(QualityStandard.target_code == target_code)
    if target_type:
        stmt = stmt.where(QualityStandard.target_type == target_type)
    if is_current is not None:
        stmt = stmt.where(QualityStandard.is_current == is_current)
    total = await db.scalar(select(func.count()).select_from(stmt.subquery()))
    result = await db.execute(
        stmt.order_by(QualityStandard.target_code, QualityStandard.version.desc())
            .offset((page - 1) * size).limit(size)
    )
    return QualityStandardListResponse(items=result.scalars().all(), total=total or 0, page=page, size=size)


@router.post("/quality-standards", response_model=QualityStandardResponse, status_code=201, summary="품질기준서 등록")
async def create_quality_standard(
    data: QualityStandardCreate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles(["manager", "system_admin"])),
):
    existing = await db.scalar(
        select(QualityStandard).where(
            QualityStandard.target_code == data.target_code,
            QualityStandard.version == data.version,
        )
    )
    if existing:
        raise HTTPException(400, detail="동일한 대상코드·버전이 이미 존재합니다")
    criteria_data = [c.model_dump() for c in data.criteria] if data.criteria else None
    qs = QualityStandard(
        target_type=data.target_type,
        target_code=data.target_code,
        version=data.version,
        criteria=criteria_data,
        created_by=UUID(current_user["sub"]) if current_user.get("sub") else None,
    )
    db.add(qs)
    await db.flush()
    await _log_audit(db, "MASTER_CREATE", "quality_standards", str(qs.id), current_user["sub"])
    await db.commit()
    await db.refresh(qs)
    return qs


@router.get("/quality-standards/{id}", response_model=QualityStandardResponse, summary="품질기준서 단건 조회")
async def get_quality_standard(id: UUID, db: AsyncSession = Depends(get_db)):
    qs = await db.get(QualityStandard, id)
    if not qs:
        raise HTTPException(404, detail="품질기준서를 찾을 수 없습니다")
    return qs


@router.put("/quality-standards/{id}", response_model=QualityStandardResponse, summary="품질기준서 수정")
async def update_quality_standard(
    id: UUID,
    data: QualityStandardUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles(["manager", "system_admin"])),
):
    qs = await db.get(QualityStandard, id)
    if not qs:
        raise HTTPException(404, detail="품질기준서를 찾을 수 없습니다")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(qs, k, v)
    await db.commit()
    await db.refresh(qs)
    return qs


@router.post("/quality-standards/{id}/set-current", summary="품질기준서 현행 버전 지정")
async def set_current_quality_standard(
    id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles(["manager", "system_admin"])),
):
    qs = await db.get(QualityStandard, id)
    if not qs:
        raise HTTPException(404, detail="품질기준서를 찾을 수 없습니다")
    await db.execute(
        update(QualityStandard)
        .where(QualityStandard.target_code == qs.target_code)
        .values(is_current=False)
    )
    qs.is_current = True
    await db.commit()
    return {"status": "ok", "current_version": qs.version, "id": str(id)}
