"""M5 공정실적 라우터 (FR-05~FR-07)

POST /api/v1/process-records        등록 (멱등성 키)
GET  /api/v1/process-records        목록 (필터+페이징+RBAC)
GET  /api/v1/process-records/summary 공정별 집계
GET  /api/v1/process-records/{id}   상세
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, text

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.equipment import ProcessRecord, Equipment
from app.schemas.common import single_response, list_response
from app.schemas.equipment import ProcessRecordCreate, ProcessRecordResponse

router = APIRouter()

DEFECT_RATE_WARNING_THRESHOLD = 5.0  # 불량률 5% 초과 시 warning


def _calc_defect_rate(actual_qty: int, defect_qty: int) -> float:
    total = actual_qty + defect_qty
    if total == 0:
        return 0.0
    return round(defect_qty / total * 100, 2)


def _determine_status(defect_rate: float) -> str:
    if defect_rate >= DEFECT_RATE_WARNING_THRESHOLD:
        return "warning"
    return "normal"


@router.post("/process-records", status_code=201)
async def create_process_record(
    body: ProcessRecordCreate,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """공정실적 등록 — client_request_id로 24h 멱등성 보장"""
    # 멱등성 키 중복 확인
    existing = await db.execute(
        select(ProcessRecord).where(
            ProcessRecord.client_request_id == body.client_request_id
        )
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=409,
            detail={"code": "DUPLICATE_REQUEST", "message": "이미 처리된 요청입니다 (client_request_id 중복)."},
        )

    # 설비 존재 확인
    eq_result = await db.execute(select(Equipment).where(Equipment.id == body.equipment_id))
    if eq_result.scalar_one_or_none() is None:
        raise HTTPException(
            status_code=422,
            detail={"code": "INVALID_EQUIPMENT", "message": "존재하지 않는 설비입니다."},
        )

    defect_rate = _calc_defect_rate(body.actual_qty, body.defect_qty)
    status = _determine_status(defect_rate)
    operator_id = user.get("sub", "unknown")
    started_at = body.started_at or datetime.now(timezone.utc)

    record = ProcessRecord(
        id=uuid.uuid4(),
        lot_no=body.lot_no,
        order_no=body.order_no,
        equipment_id=body.equipment_id,
        process_step=body.process_step,
        operator_id=operator_id,
        started_at=started_at,
        ended_at=body.ended_at,
        actual_qty=body.actual_qty,
        defect_qty=body.defect_qty,
        defect_reason=body.defect_reason,
        status=status,
        notes=body.notes,
        client_request_id=body.client_request_id,
        updated_at=datetime.now(timezone.utc),
    )
    db.add(record)
    await db.flush()
    await db.refresh(record)

    resp = _record_to_dict(record, defect_rate)
    return single_response(resp)


@router.get("/process-records/summary")
async def get_process_records_summary(
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """공정별 목표 대비 실적 집계"""
    where_clauses = ["1=1"]
    params: dict = {}
    if from_date:
        where_clauses.append("DATE(started_at) >= :from_date")
        params["from_date"] = from_date
    if to_date:
        where_clauses.append("DATE(started_at) <= :to_date")
        params["to_date"] = to_date

    where_sql = " AND ".join(where_clauses)
    result = await db.execute(
        text(f"""
        SELECT
            process_step,
            COUNT(*)                         AS record_count,
            COALESCE(SUM(actual_qty), 0)     AS total_qty,
            COALESCE(SUM(defect_qty), 0)     AS defect_qty
        FROM process_records
        WHERE {where_sql}
        GROUP BY process_step
        ORDER BY process_step
        """),
        params,
    )
    rows = result.fetchall()
    items = []
    for r in rows:
        total = int(r.total_qty)
        defect = int(r.defect_qty)
        defect_rate = round(defect / (total + defect) * 100, 2) if (total + defect) > 0 else 0.0
        items.append({
            "process_step": r.process_step,
            "record_count": int(r.record_count),
            "total_qty": total,
            "defect_qty": defect,
            "defect_rate": defect_rate,
        })
    return list_response(items, total=len(items))


@router.get("/process-records")
async def list_process_records(
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    process_step: Optional[str] = Query(None),
    equipment_id: Optional[str] = Query(None),
    lot_no: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    size: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """공정실적 목록 (필터 + 페이징 + RBAC)"""
    stmt = select(ProcessRecord).order_by(ProcessRecord.started_at.desc())

    if from_date:
        stmt = stmt.where(text("DATE(started_at) >= :from_date").bindparams(from_date=from_date))
    if to_date:
        stmt = stmt.where(text("DATE(started_at) <= :to_date").bindparams(to_date=to_date))
    if process_step:
        stmt = stmt.where(ProcessRecord.process_step == process_step)
    if equipment_id:
        stmt = stmt.where(ProcessRecord.equipment_id == equipment_id)
    if lot_no:
        stmt = stmt.where(ProcessRecord.lot_no == lot_no)
    if status:
        stmt = stmt.where(ProcessRecord.status == status)

    # shop_floor 역할: 본인 실적만 조회
    user_roles = user.get("roles", [])
    if "shop_floor" in user_roles and "production_manager" not in user_roles and "admin" not in user_roles:
        stmt = stmt.where(ProcessRecord.operator_id == user.get("sub"))

    # 전체 카운트
    count_result = await db.execute(
        select(func.count()).select_from(stmt.subquery())
    )
    total = count_result.scalar() or 0

    # 페이징
    offset = (page - 1) * size
    stmt = stmt.offset(offset).limit(size)
    result = await db.execute(stmt)
    records = result.scalars().all()

    items = [_record_to_dict(r) for r in records]
    return list_response(items, total=total, page=page, limit=size)


@router.get("/process-records/{record_id}")
async def get_process_record(
    record_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """공정실적 상세"""
    result = await db.execute(
        select(ProcessRecord).where(ProcessRecord.id == record_id)
    )
    record = result.scalar_one_or_none()
    if record is None:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "공정실적을 찾을 수 없습니다."})

    # shop_floor 역할: 본인 실적만
    user_roles = user.get("roles", [])
    if (
        "shop_floor" in user_roles
        and "production_manager" not in user_roles
        and "admin" not in user_roles
        and record.operator_id != user.get("sub")
    ):
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "접근 권한이 없습니다."},
        )

    return single_response(_record_to_dict(record))


# ── 헬퍼 ──────────────────────────────────────────────────────────

def _record_to_dict(record: ProcessRecord, defect_rate: float | None = None) -> dict:
    if defect_rate is None:
        defect_rate = _calc_defect_rate(record.actual_qty, record.defect_qty)
    return {
        "id": str(record.id),
        "lot_no": record.lot_no,
        "order_no": record.order_no,
        "equipment_id": record.equipment_id,
        "process_step": record.process_step,
        "operator_id": record.operator_id,
        "started_at": record.started_at,
        "ended_at": record.ended_at,
        "actual_qty": record.actual_qty,
        "defect_qty": record.defect_qty,
        "defect_rate": defect_rate,
        "defect_reason": record.defect_reason,
        "status": record.status,
        "notes": record.notes,
        "client_request_id": record.client_request_id,
        "created_at": record.created_at,
        "updated_at": record.updated_at,
    }
