from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.alarm import Alarm
from app.schemas.common import single_response, SingleResponse
from app.schemas.dashboard import AlarmListResponse, AckResponse
from app.ws.manager import alarm_manager

router = APIRouter()


@router.get("/dashboard/alarms", response_model=SingleResponse[AlarmListResponse])
async def get_alarms(
    user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Alarm).where(Alarm.acked == False).order_by(Alarm.occurred_at.desc()).limit(50)
    )
    alarms = result.scalars().all()
    data = [
        {
            "id":            a.id,
            "type":          a.level,
            "equipment":     a.equipment_name or "",
            "lot":           a.lot_no,
            "message":       a.message,
            "time":          a.occurred_at.strftime("%H:%M") if a.occurred_at else "",
            "acked":         a.acked,
        }
        for a in alarms
    ]
    return single_response({"alarms": data})


@router.patch("/dashboard/alarms/{alarm_id}/ack", response_model=SingleResponse[AckResponse])
async def ack_alarm(
    alarm_id: int,
    user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Alarm).where(Alarm.id == alarm_id))
    alarm = result.scalar_one_or_none()
    if not alarm:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "알람을 찾을 수 없습니다."})

    alarm.acked = True
    alarm.acked_at = datetime.now(timezone.utc)
    alarm.acked_by = user.get("sub")
    await db.commit()
    await alarm_manager.broadcast({
        "type": "alarm.acked",
        "payload": {"id": alarm_id},
        "server_time": datetime.now(timezone.utc).isoformat(),
    })
    return single_response({"success": True})
