import uuid as _uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Header
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.m5 import Equipment, EquipmentThreshold, EquipmentLog, ProcessRecord, ProcessAlarm
from app.models.user import User
from app.schemas.m5 import (
    EquipmentOut, EquipmentDetailOut, ThresholdOut, ThresholdUpdate,
    MetricSeriesOut, MetricPointOut,
    ProcessRecordCreate, ProcessRecordUpdate, ProcessRecordOut,
    ProcessRecordListOut, ProcessSummaryOut,
    AlarmOut, AlarmAckOut,
    IoTIngestRequest, IoTIngestResponse,
    AIOptimizeRequest, AIOptimizeResponse, AIOptimizeSuggestion,
)

router = APIRouter()
internal_router = APIRouter()

_NOW = lambda: datetime.now(timezone.utc)


# ─── helpers ──────────────────────────────────────────────────────────────────

def _ts(dt: Optional[datetime]) -> Optional[str]:
    return dt.isoformat() if dt else None


def _is_online(last_seen_at: Optional[datetime]) -> bool:
    if not last_seen_at:
        return False
    return (_NOW() - last_seen_at).total_seconds() < 60


def _equipment_to_out(eq: Equipment, latest_metrics: dict | None = None) -> dict:
    return {
        "id": str(eq.id),
        "code": eq.code,
        "name": eq.name,
        "line_id": eq.line_id,
        "type": eq.type,
        "status": eq.status,
        "last_seen_at": _ts(eq.last_seen_at),
        "is_online": _is_online(eq.last_seen_at),
        "latest_metrics": latest_metrics or {},
        "oee": None,
    }


def _alarm_to_out(alarm: ProcessAlarm, equipment_name: str = "", acked_by_name: str | None = None) -> dict:
    return {
        "id": str(alarm.id),
        "equipment_id": str(alarm.equipment_id),
        "equipment_name": equipment_name,
        "alarm_type": alarm.alarm_type,
        "severity": alarm.severity,
        "message": alarm.message,
        "metric_type": alarm.metric_type,
        "metric_value": alarm.metric_value,
        "triggered_at": _ts(alarm.triggered_at) or "",
        "acked_at": _ts(alarm.acked_at),
        "acked_by_name": acked_by_name,
        "is_active": alarm.acked_at is None,
    }


# ─── Equipment endpoints ──────────────────────────────────────────────────────

@router.get("/equipment")
async def list_equipment(
    line_id: Optional[str] = None,
    status: Optional[str] = None,
    type: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = select(Equipment)
    if line_id:
        q = q.where(Equipment.line_id == line_id)
    if status:
        q = q.where(Equipment.status == status)
    if type:
        q = q.where(Equipment.type == type)
    rows = (await db.execute(q.order_by(Equipment.code))).scalars().all()
    return [_equipment_to_out(eq) for eq in rows]


@router.get("/equipment/{equipment_id}")
async def get_equipment(
    equipment_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Equipment)
        .options(selectinload(Equipment.thresholds))
        .where(Equipment.id == _uuid.UUID(equipment_id))
    )
    eq = result.scalar_one_or_none()
    if not eq:
        raise HTTPException(404, "설비를 찾을 수 없습니다.")

    out = _equipment_to_out(eq)
    out["thresholds"] = [
        {
            "metric_type": t.metric_type,
            "warn_min": t.warn_min,
            "warn_max": t.warn_max,
            "crit_min": t.crit_min,
            "crit_max": t.crit_max,
        }
        for t in eq.thresholds
    ]
    return out


@router.get("/equipment/{equipment_id}/metrics")
async def get_equipment_metrics(
    equipment_id: str,
    metric_type: str = Query("temperature"),
    from_ts: Optional[str] = None,
    to_ts: Optional[str] = None,
    max_points: int = Query(1440, le=1440),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = (
        select(EquipmentLog)
        .where(EquipmentLog.equipment_id == _uuid.UUID(equipment_id))
        .where(EquipmentLog.metric_type == metric_type)
        .order_by(EquipmentLog.recorded_at.desc())
        .limit(max_points)
    )
    if from_ts:
        q = q.where(EquipmentLog.recorded_at >= from_ts)
    if to_ts:
        q = q.where(EquipmentLog.recorded_at <= to_ts)

    rows = (await db.execute(q)).scalars().all()
    points = [
        {"recorded_at": _ts(r.recorded_at) or "", "value": r.value, "unit": r.unit}
        for r in reversed(rows)
    ]
    return {"equipment_id": equipment_id, "metric_type": metric_type, "points": points}


@router.get("/equipment/{equipment_id}/events")
async def get_equipment_events(
    equipment_id: str,
    limit: int = Query(50, le=200),
    cursor: Optional[str] = None,
    _: User = Depends(get_current_user),
):
    # MongoDB 연동 전 stub
    return []


@router.patch("/equipment/{equipment_id}/thresholds")
async def update_thresholds(
    equipment_id: str,
    body: ThresholdUpdate,
    metric_type: str = Query(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(EquipmentThreshold)
        .where(EquipmentThreshold.equipment_id == _uuid.UUID(equipment_id))
        .where(EquipmentThreshold.metric_type == metric_type)
    )
    threshold = result.scalar_one_or_none()
    if not threshold:
        raise HTTPException(404, "임계값 설정을 찾을 수 없습니다.")

    if body.warn_min is not None:
        threshold.warn_min = body.warn_min
    if body.warn_max is not None:
        threshold.warn_max = body.warn_max
    if body.crit_min is not None:
        threshold.crit_min = body.crit_min
    if body.crit_max is not None:
        threshold.crit_max = body.crit_max

    await db.commit()
    return {
        "metric_type": threshold.metric_type,
        "warn_min": threshold.warn_min,
        "warn_max": threshold.warn_max,
        "crit_min": threshold.crit_min,
        "crit_max": threshold.crit_max,
    }


# ─── ProcessRecord endpoints ──────────────────────────────────────────────────

@router.get("/process-records")
async def list_process_records(
    cursor: Optional[str] = None,
    limit: int = Query(20, ge=1, le=100),
    process_code: Optional[str] = None,
    operator_id: Optional[str] = None,
    lot_id: Optional[str] = None,
    status: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = select(ProcessRecord)
    if process_code:
        q = q.where(ProcessRecord.process_code == process_code)
    if operator_id:
        q = q.where(ProcessRecord.operator_id == _uuid.UUID(operator_id))
    if lot_id:
        q = q.where(ProcessRecord.lot_id == lot_id)
    if status:
        q = q.where(ProcessRecord.status == status)
    if date_from:
        q = q.where(ProcessRecord.started_at >= date_from)
    if date_to:
        q = q.where(ProcessRecord.started_at <= date_to)
    if cursor:
        q = q.where(ProcessRecord.started_at < cursor)

    total_q = select(func.count()).select_from(q.subquery())
    total = (await db.execute(total_q)).scalar() or 0

    q = q.order_by(ProcessRecord.started_at.desc()).limit(limit)
    rows = (await db.execute(q)).scalars().all()

    items = []
    for r in rows:
        eq_code = None
        if r.equipment_id:
            eq = await db.get(Equipment, r.equipment_id)
            eq_code = eq.code if eq else None
        op = await db.get(User, r.operator_id)
        op_name = op.name if op and hasattr(op, "name") else str(r.operator_id)
        defect_rate = None
        if r.qty_total > 0:
            defect_rate = round(r.qty_defect / r.qty_total * 100, 2)
        items.append({
            "id": str(r.id),
            "lot_id": r.lot_id,
            "process_code": r.process_code,
            "line_id": r.line_id,
            "equipment_code": eq_code,
            "operator_name": op_name,
            "qty_total": r.qty_total,
            "qty_defect": r.qty_defect,
            "defect_rate": defect_rate,
            "status": r.status,
            "started_at": _ts(r.started_at) or "",
            "ended_at": _ts(r.ended_at),
            "note": r.note,
            "defect_warning": (defect_rate or 0) > 5.0,
        })

    next_cursor = _ts(rows[-1].started_at) if rows else None
    return {"items": items, "next_cursor": next_cursor, "total": total}


@router.post("/process-records", status_code=201)
async def create_process_record(
    body: ProcessRecordCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    defect_rate = None
    if body.qty_total > 0:
        defect_rate = round(body.qty_defect / body.qty_total * 100, 2)

    record = ProcessRecord(
        lot_id=body.lot_id,
        process_code=body.process_code,
        line_id=body.line_id,
        equipment_id=_uuid.UUID(body.equipment_id) if body.equipment_id else None,
        operator_id=current_user.id,
        qty_total=body.qty_total,
        qty_defect=body.qty_defect,
        defect_rate=defect_rate,
        status="in_progress",
        client_request_id=body.client_request_id,
        note=body.note,
    )
    db.add(record)
    await db.commit()
    await db.refresh(record)

    eq_code = None
    if record.equipment_id:
        eq = await db.get(Equipment, record.equipment_id)
        eq_code = eq.code if eq else None

    op_name = current_user.name if hasattr(current_user, "name") else str(current_user.id)

    return {
        "id": str(record.id),
        "lot_id": record.lot_id,
        "process_code": record.process_code,
        "line_id": record.line_id,
        "equipment_code": eq_code,
        "operator_name": op_name,
        "qty_total": record.qty_total,
        "qty_defect": record.qty_defect,
        "defect_rate": defect_rate,
        "status": record.status,
        "started_at": _ts(record.started_at) or "",
        "ended_at": None,
        "note": record.note,
        "defect_warning": (defect_rate or 0) > 5.0,
    }


@router.get("/process-records/summary")
async def get_process_records_summary(
    period: str = Query("today", regex="^(today|week|month)$"),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    rows = (await db.execute(select(ProcessRecord))).scalars().all()
    by_code: dict[str, dict] = {}
    for r in rows:
        entry = by_code.setdefault(r.process_code, {"qty_actual": 0.0, "qty_defect": 0.0, "count": 0})
        entry["qty_actual"] += r.qty_total
        entry["qty_defect"] += r.qty_defect
        entry["count"] += 1

    result = []
    for code, data in by_code.items():
        actual = data["qty_actual"]
        defect = data["qty_defect"]
        defect_rate = round(defect / actual * 100, 1) if actual > 0 else 0.0
        result.append({
            "process_code": code,
            "qty_target": actual * 1.1,
            "qty_actual": actual,
            "achievement_rate": round(actual / (actual * 1.1) * 100, 1),
            "defect_rate": defect_rate,
            "period": period,
        })
    return result


# ─── Alarm endpoints ──────────────────────────────────────────────────────────

@router.get("/alarms")
async def list_alarms(
    severity: Optional[str] = None,
    is_active: Optional[bool] = None,
    equipment_id: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    limit: int = Query(50, le=200),
    cursor: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = select(ProcessAlarm).options(selectinload(ProcessAlarm.equipment))
    if severity:
        q = q.where(ProcessAlarm.severity == severity)
    if is_active is True:
        q = q.where(ProcessAlarm.acked_at.is_(None))
    elif is_active is False:
        q = q.where(ProcessAlarm.acked_at.isnot(None))
    if equipment_id:
        q = q.where(ProcessAlarm.equipment_id == _uuid.UUID(equipment_id))
    if date_from:
        q = q.where(ProcessAlarm.triggered_at >= date_from)
    if date_to:
        q = q.where(ProcessAlarm.triggered_at <= date_to)

    q = q.order_by(ProcessAlarm.triggered_at.desc()).limit(limit)
    rows = (await db.execute(q)).scalars().all()

    return [
        _alarm_to_out(
            alarm,
            equipment_name=alarm.equipment.name if alarm.equipment else "",
        )
        for alarm in rows
    ]


@router.patch("/alarms/{alarm_id}/ack")
async def ack_alarm(
    alarm_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    alarm = await db.get(ProcessAlarm, _uuid.UUID(alarm_id))
    if not alarm:
        raise HTTPException(404, "알람을 찾을 수 없습니다.")

    if alarm.acked_at is not None:
        op_name = current_user.name if hasattr(current_user, "name") else str(current_user.id)
        return {"id": str(alarm.id), "acked_at": _ts(alarm.acked_at), "acked_by_name": op_name}

    alarm.acked_at = _NOW()
    alarm.acked_by = current_user.id
    await db.commit()

    op_name = current_user.name if hasattr(current_user, "name") else str(current_user.id)
    return {"id": str(alarm.id), "acked_at": _ts(alarm.acked_at), "acked_by_name": op_name}


# ─── Dashboard ────────────────────────────────────────────────────────────────

@router.get("/process/dashboard")
async def get_process_dashboard(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    equipment_rows = (await db.execute(select(Equipment))).scalars().all()
    total = len(equipment_rows)
    running = sum(1 for e in equipment_rows if e.status == "running")
    uptime = round(running / total * 100, 2) if total > 0 else 0.0

    records = (await db.execute(
        select(ProcessRecord).where(ProcessRecord.status == "in_progress")
    )).scalars().all()
    progress = round(len(records) / max(total, 1) * 100, 1)

    active_alarms = (await db.execute(
        select(func.count(ProcessAlarm.id)).where(ProcessAlarm.acked_at.is_(None))
    )).scalar() or 0

    return {
        "processing_progress": progress,
        "equipment_uptime": uptime,
        "active_alarms": active_alarms,
    }


# ─── AI Optimize ──────────────────────────────────────────────────────────────

@router.post("/process/ai-optimize")
async def ai_optimize(
    body: AIOptimizeRequest,
    _: User = Depends(get_current_user),
):
    session_id = body.session_id or str(_uuid.uuid4())
    answer = (
        f"'{body.message}'에 대한 공정 최적화 분석 결과입니다. "
        "현재 RAG 연결 전 Mock 응답입니다. "
        "실제 운영 시 LangChain + 공정 데이터 기반 분석 결과가 반환됩니다."
    )
    suggestions = [
        AIOptimizeSuggestion(
            parameter="냉각수_유량",
            current_value="100%",
            suggested_value="115%",
            reason="온도 상승 억제",
        ),
        AIOptimizeSuggestion(
            parameter="교반_속도_RPM",
            current_value="120",
            suggested_value="100",
            reason="과부하 방지",
        ),
    ]
    return AIOptimizeResponse(answer=answer, suggestions=suggestions, session_id=session_id)


# ─── IoT Ingest (internal) ────────────────────────────────────────────────────

@internal_router.post("/iot/metrics")
async def iot_ingest(
    body: IoTIngestRequest,
    x_gateway_token: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    import os
    expected_token = os.getenv("IOT_GATEWAY_TOKEN", "")
    if expected_token and x_gateway_token != expected_token:
        raise HTTPException(403, "Invalid gateway token")

    accepted = 0
    rejected = 0
    alarms_triggered = 0
    now = _NOW()

    for metric in body.metrics:
        if metric.value is None or not (-999 <= metric.value <= 9999):
            rejected += 1
            continue

        try:
            eq_id = _uuid.UUID(metric.equipment_id)
        except ValueError:
            rejected += 1
            continue

        eq = await db.get(Equipment, eq_id)
        if not eq:
            rejected += 1
            continue

        recorded_at = now
        if metric.recorded_at:
            try:
                from datetime import datetime
                recorded_at = datetime.fromisoformat(metric.recorded_at.replace("Z", "+00:00"))
            except Exception:
                pass

        log = EquipmentLog(
            equipment_id=eq_id,
            metric_type=metric.metric_type,
            value=metric.value,
            unit=metric.unit,
            recorded_at=recorded_at,
        )
        db.add(log)
        eq.last_seen_at = now
        eq.status = "running"

        threshold_result = await db.execute(
            select(EquipmentThreshold)
            .where(EquipmentThreshold.equipment_id == eq_id)
            .where(EquipmentThreshold.metric_type == metric.metric_type)
        )
        threshold = threshold_result.scalar_one_or_none()
        if threshold:
            severity = None
            if (threshold.crit_max is not None and metric.value > threshold.crit_max) or \
               (threshold.crit_min is not None and metric.value < threshold.crit_min):
                severity = "critical"
            elif (threshold.warn_max is not None and metric.value > threshold.warn_max) or \
                 (threshold.warn_min is not None and metric.value < threshold.warn_min):
                severity = "warning"
            if severity:
                alarm = ProcessAlarm(
                    equipment_id=eq_id,
                    alarm_type="threshold_exceed",
                    severity=severity,
                    message=f"{eq.name} {metric.metric_type} {metric.value} — 임계값 초과",
                    metric_type=metric.metric_type,
                    metric_value=metric.value,
                    triggered_at=now,
                )
                db.add(alarm)
                alarms_triggered += 1

        accepted += 1

    await db.commit()
    return IoTIngestResponse(accepted=accepted, rejected=rejected, alarms_triggered=alarms_triggered)
