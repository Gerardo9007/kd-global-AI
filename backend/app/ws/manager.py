import logging
from fastapi import WebSocket

logger = logging.getLogger(__name__)


class ConnectionManager:
    """기존 알람 WebSocket 매니저 (변경 없음)"""

    def __init__(self):
        self.active: list[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket):
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, message: dict):
        dead: list[WebSocket] = []
        for ws in self.active:
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


class EquipmentManager:
    """설비별 실시간 스트리밍 WebSocket 매니저

    equipment_id → [WebSocket, ...] 매핑으로 설비별 구독 관리.
    Redis Pub/Sub 구독 루프는 각 WS 연결 핸들러에서 asyncio.create_task()로 실행.
    """

    def __init__(self):
        # { equipment_id: [WebSocket, ...] }
        self._connections: dict[str, list[WebSocket]] = {}

    async def connect(self, equipment_id: str, ws: WebSocket):
        await ws.accept()
        if equipment_id not in self._connections:
            self._connections[equipment_id] = []
        self._connections[equipment_id].append(ws)
        logger.info(
            "WS connected: equipment=%s, total=%d",
            equipment_id, len(self._connections[equipment_id]),
        )

    def disconnect(self, equipment_id: str, ws: WebSocket):
        conns = self._connections.get(equipment_id, [])
        if ws in conns:
            conns.remove(ws)
        if not conns:
            self._connections.pop(equipment_id, None)

    async def send_to_equipment(self, equipment_id: str, message: dict):
        """특정 설비 구독자 전체에게 메시지 전송"""
        dead: list[WebSocket] = []
        for ws in self._connections.get(equipment_id, []):
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(equipment_id, ws)

    def connection_count(self, equipment_id: str) -> int:
        return len(self._connections.get(equipment_id, []))


alarm_manager = ConnectionManager()
equipment_manager = EquipmentManager()
