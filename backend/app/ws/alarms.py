import asyncio
from datetime import datetime, timezone
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
from jose import JWTError

from app.core.security import decode_token
from app.ws.manager import alarm_manager

router = APIRouter()


@router.websocket("/ws/alarms")
async def ws_alarms(websocket: WebSocket, token: str = Query(...)):
    # JWT 검증
    try:
        payload = decode_token(token)
        if payload.get("type") != "access":
            await websocket.close(code=4401)
            return
    except JWTError:
        await websocket.close(code=4401)
        return

    await alarm_manager.connect(websocket)
    try:
        # 연결 확인 메시지
        await websocket.send_json({
            "type": "connected",
            "payload": {"user": payload.get("sub")},
            "server_time": datetime.now(timezone.utc).isoformat(),
        })

        while True:
            # 30초 하트비트
            await asyncio.sleep(30)
            await websocket.send_json({
                "type": "ping",
                "server_time": datetime.now(timezone.utc).isoformat(),
            })
    except WebSocketDisconnect:
        alarm_manager.disconnect(websocket)
    except Exception:
        alarm_manager.disconnect(websocket)
