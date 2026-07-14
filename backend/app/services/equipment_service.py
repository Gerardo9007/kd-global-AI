"""OEE 계산 서비스

데이터 소스:
  - process_records 테이블 → 생산량, 불량, 가동시간
  - production_targets 테이블 → 계획가동시간, 이론사이클타임
  - iot_thresholds / equipment_metrics → 보조 데이터

production_targets 미등록 시 → OEE = None, reason = "TARGET_NOT_SET"
"""
from dataclasses import dataclass
from typing import Optional
from datetime import date

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text


@dataclass
class OEEResult:
    equipment_id: str
    date: date
    availability: Optional[float]   # 가용률 (0.0~1.0)
    performance: Optional[float]    # 성능률
    quality: Optional[float]        # 품질률
    oee: Optional[float]            # OEE = A × P × Q (0.0~1.0)
    planned_time: float             # 계획가동시간 (분)
    actual_time: float              # 실제가동시간 (분)
    total_qty: int                  # 총 생산량
    defect_qty: int                 # 불량 수량
    reason: Optional[str] = None   # "TARGET_NOT_SET" 등


async def calculate_oee(
    equipment_id: str,
    target_date: date,
    db: AsyncSession,
) -> OEEResult:
    # 1. 계획가동시간 + 이론사이클타임 조회
    target_result = await db.execute(
        text("""
        SELECT planned_minutes, theoretical_cycle_sec
        FROM production_targets
        WHERE equipment_id = :eid AND target_date = :dt
        """),
        {"eid": equipment_id, "dt": target_date},
    )
    target_row = target_result.fetchone()

    if target_row is None:
        return OEEResult(
            equipment_id=equipment_id, date=target_date,
            availability=None, performance=None, quality=None, oee=None,
            planned_time=0, actual_time=0, total_qty=0, defect_qty=0,
            reason="TARGET_NOT_SET",
        )

    planned_minutes = float(target_row.planned_minutes)
    theoretical_cycle = float(target_row.theoretical_cycle_sec)  # 초/개

    # 2. 실적 집계 (process_records)
    stats_result = await db.execute(
        text("""
        SELECT
            COALESCE(SUM(actual_qty), 0)  AS total_qty,
            COALESCE(SUM(defect_qty), 0)  AS defect_qty,
            COALESCE(
                SUM(EXTRACT(EPOCH FROM (ended_at - started_at)) / 60), 0
            ) AS actual_minutes
        FROM process_records
        WHERE equipment_id = :eid
          AND DATE(started_at) = :dt
          AND ended_at IS NOT NULL
        """),
        {"eid": equipment_id, "dt": target_date},
    )
    row = stats_result.fetchone()
    total_qty = int(row.total_qty)
    defect_qty = int(row.defect_qty)
    actual_minutes = float(row.actual_minutes)
    good_qty = total_qty - defect_qty

    # 3. OEE 계산
    if planned_minutes <= 0:
        availability = 0.0
    else:
        availability = min(actual_minutes / planned_minutes, 1.0)

    if actual_minutes <= 0 or total_qty <= 0:
        performance = 0.0
    else:
        # 이론사이클타임(초) × 생산량 / 실제가동시간(초)
        performance = min(
            (theoretical_cycle * total_qty) / (actual_minutes * 60), 1.0
        )

    if total_qty <= 0:
        quality = 0.0
    else:
        quality = good_qty / total_qty

    oee = availability * performance * quality

    return OEEResult(
        equipment_id=equipment_id,
        date=target_date,
        availability=round(availability, 4),
        performance=round(performance, 4),
        quality=round(quality, 4),
        oee=round(oee, 4),
        planned_time=planned_minutes,
        actual_time=actual_minutes,
        total_qty=total_qty,
        defect_qty=defect_qty,
    )
