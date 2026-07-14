"""MockPLCAdapter — 개발/테스트 단계 Simulator

8대 설비 레지스터 맵을 인메모리로 관리하며 랜덤 센서값을 생성한다.
실 PLC 연결 시 ModbusTCPAdapter로 교체 — 비즈니스 로직 수정 없음.
"""
import random
import asyncio
from datetime import datetime, timezone
from typing import ClassVar

from app.services.iot.adapter_base import PLCAdapterBase, PLCReading


# 설비별 센서 범위 정의 (실 PLC 레지스터 맵 기반)
EQUIPMENT_REGISTER_MAP: dict[str, dict] = {
    "LASER-01": {"temp": (20, 65),  "pressure": (0.5, 3.0), "current": (5, 30),   "speed": (100, 500)},
    "LASER-02": {"temp": (20, 65),  "pressure": (0.5, 3.0), "current": (5, 30),   "speed": (100, 500)},
    "BEND-01":  {"temp": (15, 50),  "pressure": (1.0, 6.0), "current": (10, 60),  "speed": None},
    "WELD-01":  {"temp": (30, 85),  "pressure": (0.5, 2.0), "current": (80, 300), "speed": None},
    "WELD-02":  {"temp": (30, 85),  "pressure": (0.5, 2.0), "current": (80, 300), "speed": None},
    "CNC-01":   {"temp": (20, 70),  "pressure": (1.0, 4.0), "current": (15, 80),  "speed": (200, 3000)},
    "CNC-02":   {"temp": (20, 70),  "pressure": (1.0, 4.0), "current": (15, 80),  "speed": (200, 3000)},
    "PICK-01":  {"temp": (15, 45),  "pressure": (0.0, 1.0), "current": (5, 20),   "speed": None},
}

STATUS_WEIGHTS = ["running"] * 8 + ["idle"] * 2 + ["alarm"] * 1  # 73% running


class MockPLCAdapter(PLCAdapterBase):
    """랜덤 센서값 기반 Mock PLC Adapter.

    - 임계값 초과 시나리오를 1% 확률로 주입 (알람 파이프라인 테스트용)
    - is_running 상태가 변하면 poller가 MongoDB equipment_events에 기록
    """
    _connected: bool = False
    _prev_status: ClassVar[dict[str, str]] = {}

    async def connect(self) -> None:
        await asyncio.sleep(0.01)  # TCP 연결 시뮬레이션
        self._connected = True

    async def disconnect(self) -> None:
        self._connected = False

    async def read_registers(self, equipment_id: str) -> PLCReading:
        if not self._connected:
            raise RuntimeError(f"Adapter not connected for {equipment_id}")

        reg = EQUIPMENT_REGISTER_MAP.get(equipment_id)
        if reg is None:
            raise ValueError(f"Unknown equipment_id: {equipment_id}")

        # 1% 확률로 임계값 초과 주입 (알람 테스트)
        inject_alarm = random.random() < 0.01
        temp_range = reg["temp"]
        current_range = reg["current"]

        temperature = round(random.uniform(*temp_range), 1)
        pressure = round(random.uniform(*reg["pressure"]), 2)
        current = round(random.uniform(*current_range), 1)
        speed = round(random.uniform(*reg["speed"]), 0) if reg["speed"] else None

        if inject_alarm:
            # 임계값 + 20% 초과값 주입
            current = round(current_range[1] * 1.2, 1)

        raw_status = random.choice(STATUS_WEIGHTS)

        return PLCReading(
            equipment_id=equipment_id,
            recorded_at=datetime.now(timezone.utc),
            temperature=temperature,
            pressure=pressure,
            current=current,
            speed=speed,
            is_running=(raw_status == "running"),
            raw_status=raw_status,
        )

    async def health_check(self) -> bool:
        return self._connected
