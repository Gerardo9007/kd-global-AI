"""PLCAdapterBase — Strategy 패턴 인터페이스

실 PLC(ModbusTCPAdapter) 연결 시 이 파일만 추가하고
비즈니스 로직(ingest_service.py)은 수정 없음.
"""
from abc import ABC, abstractmethod
from datetime import datetime
from typing import Optional
from pydantic import BaseModel


class PLCReading(BaseModel):
    """PLC에서 읽어온 단일 설비 메트릭 스냅샷"""
    equipment_id: str
    recorded_at: datetime
    temperature: Optional[float] = None   # ℃
    pressure: Optional[float] = None      # kPa
    current: Optional[float] = None       # A
    speed: Optional[float] = None         # rpm
    is_running: bool = False
    raw_status: str = "idle"              # running / idle / alarm / maintenance


class PLCAdapterBase(ABC):
    """모든 PLC Adapter가 구현해야 하는 인터페이스.

    교체 방법:
      1. 이 클래스를 상속하여 신규 Adapter 구현
      2. app/services/iot/poller.py의 adapter 인스턴스만 교체
      3. ingest_service.py 코드 수정 불필요
    """

    @abstractmethod
    async def connect(self) -> None:
        """PLC 또는 Simulator와 TCP 연결 수립"""
        ...

    @abstractmethod
    async def disconnect(self) -> None:
        """연결 해제 및 리소스 정리"""
        ...

    @abstractmethod
    async def read_registers(self, equipment_id: str) -> PLCReading:
        """설비 ID로 현재 레지스터 값을 읽어 PLCReading으로 반환"""
        ...

    @abstractmethod
    async def health_check(self) -> bool:
        """어댑터 연결 상태 확인 (True=정상)"""
        ...
