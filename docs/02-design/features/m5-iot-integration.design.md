# Design: m5-iot-integration
> KD Global Tec MES — M5 IoT 통합 백엔드 설계
> 작성일: 2026-05-29 | 참조: m5-iot-integration.plan.md, m5-m6.md

---

## 1. 프로젝트 구조 (변경분)

기존 `backend/` 디렉토리에서 **추가/수정되는 파일만** 표시한다. 신규는 `[NEW]`, 수정은 `[MOD]`.

```
backend/
├── app/
│   ├── routers/
│   │   ├── stub.py                       [MOD] M5 스텁 3개 제거
│   │   │                                       (GET/POST /process-records, GET /equipment)
│   │   ├── process_records.py            [NEW] 공정실적 라우터 (FR-05~FR-07)
│   │   ├── equipment.py                  [NEW] 설비 모니터링 라우터 (FR-08~FR-09, FR-13)
│   │   ├── alarms.py                     [NEW] 알람 라우터 (FR-11)
│   │   └── iot_internal.py               [NEW] POST /internal/iot/metrics (FR-03~FR-04)
│   │
│   ├── services/
│   │   └── iot/
│   │       ├── __init__.py               [NEW]
│   │       ├── adapter_base.py           [NEW] PLCAdapterBase ABC
│   │       ├── mock_adapter.py           [NEW] MockPLCAdapter (8대 설비 시뮬레이션)
│   │       ├── ingest_service.py         [NEW] IoT Ingest 비즈니스 로직
│   │       └── poller.py                 [NEW] 1초 폴링 asyncio 루프
│   │   ├── equipment_service.py          [NEW] OEE 계산, 설비 상태 집계
│   │   └── alarm_service.py              [NEW] 알람 생성·ack·임계값 비교
│   │
│   ├── models/
│   │   ├── process_record.py             [NEW] SQLAlchemy ORM 모델
│   │   ├── equipment.py                  [NEW] 설비 + 메트릭 + 임계값 모델
│   │   └── alarm.py                      [NEW] 알람·이벤트 모델
│   │
│   ├── schemas/
│   │   ├── process_record.py             [NEW] Pydantic 요청/응답 스키마
│   │   ├── equipment.py                  [NEW] 설비 스키마 (OEE 포함)
│   │   └── alarm.py                      [NEW] 알람 스키마
│   │
│   ├── ws/
│   │   └── manager.py                    [MOD] EquipmentManager 추가 (기존 ConnectionManager 유지)
│   │
│   └── main.py                           [MOD] lifespan에 IoT 폴링 태스크 등록
│
├── alembic/versions/
│   └── 002_m5_iot_tables.py              [NEW] M5 테이블 마이그레이션
│
└── scripts/
    └── iot_simulator/
        ├── __init__.py                   [NEW]
        └── run_simulator.py              [NEW] Simulator 독립 실행
```

### stub.py 수정 내용

아래 3개 핸들러를 `stub.py`에서 **삭제**하고 각 전용 라우터로 교체한다.

```python
# 삭제 대상
@router.get("/process-records")    # → app/routers/process_records.py
@router.post("/process-records")   # → app/routers/process_records.py
@router.get("/equipment")          # → app/routers/equipment.py
```

`main.py` 라우터 등록:
```python
from app.routers import process_records, equipment, alarms, iot_internal

app.include_router(process_records.router, prefix="/api/v1", tags=["Process Records"])
app.include_router(equipment.router,       prefix="/api/v1", tags=["Equipment"])
app.include_router(alarms.router,          prefix="/api/v1", tags=["Alarms"])
app.include_router(iot_internal.router,    prefix="/internal", tags=["IoT Internal"])
```

---

## 2. Docker Compose 변경 없음 확인

`docker-compose.dev.yml` 기존 인프라를 그대로 재사용한다. 신규 컨테이너나 포트 변경 없음.

| 서비스 | 포트 | 재사용 여부 | M5 사용 목적 |
|--------|------|------------|-------------|
| PostgreSQL 16 | 5433 | 재사용 | process_records, equipment, alarms, iot_thresholds 테이블 |
| Redis 7 | 6381 | 재사용 | equipment:latest:{id} 캐시, Pub/Sub equipment:{id}, alarm:* 채널 |
| MongoDB | 27018 | 재사용 | equipment_events 이력 컬렉션 |
| FastAPI | 8001 | 재사용 | 신규 라우터 추가 (포트 불변) |

**pymodbus 추가 필요**: `pyproject.toml`에 의존성 추가

```toml
# pyproject.toml dependencies에 추가
"pymodbus>=3.6.0",
```

---

## 3. DB 스키마 — Alembic 002_m5_iot_tables

기존 `001_initial_schema.py` 다음 번호인 **002**를 사용한다.

### 3-1. PostgreSQL 테이블 정의

```sql
-- ──────────────────────────────────────────────────
-- 1. 설비 마스터
-- ──────────────────────────────────────────────────
CREATE TABLE equipment (
    id              VARCHAR(20)  PRIMARY KEY,        -- "LASER-01", "WELD-02"
    code            VARCHAR(20)  NOT NULL UNIQUE,
    name            VARCHAR(100) NOT NULL,            -- "레이저커팅1"
    line            VARCHAR(50)  NOT NULL,            -- "LINE-A", "LINE-B"
    type            VARCHAR(20)  NOT NULL,            -- LASER/WELD/CNC/BEND/PICK
    status          VARCHAR(20)  NOT NULL DEFAULT 'idle',
                                                      -- running/idle/alarm/offline/maintenance
    ip_address      VARCHAR(45),                      -- PLC Ethernet IP
    modbus_unit_id  SMALLINT,                         -- Modbus Unit ID (1~247)
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 설비 8대 초기 데이터 (Alembic data migration)
-- LASER-01, LASER-02, BEND-01, WELD-01, WELD-02, CNC-01, CNC-02, PICK-01

-- ──────────────────────────────────────────────────
-- 2. 공정실적
-- ──────────────────────────────────────────────────
CREATE TABLE process_records (
    id                  UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    lot_no              VARCHAR(30)  NOT NULL,
    order_no            VARCHAR(30),
    equipment_id        VARCHAR(20)  NOT NULL REFERENCES equipment(id),
    process_step        VARCHAR(50)  NOT NULL,        -- 절단/용접/가공/조립/검사/피클링/벤딩/도장
    operator_id         VARCHAR(50)  NOT NULL,
    started_at          TIMESTAMPTZ  NOT NULL,
    ended_at            TIMESTAMPTZ,
    actual_qty          INTEGER      NOT NULL CHECK (actual_qty >= 0),
    defect_qty          INTEGER      NOT NULL DEFAULT 0 CHECK (defect_qty >= 0),
    defect_rate         NUMERIC(5,2) GENERATED ALWAYS AS (
                            CASE WHEN actual_qty + defect_qty = 0 THEN 0
                                 ELSE defect_qty::numeric / (actual_qty + defect_qty) * 100
                            END
                        ) STORED,
    defect_reason       VARCHAR(200),
    status              VARCHAR(20)  NOT NULL DEFAULT 'normal',  -- normal/warning/critical
    notes               TEXT,
    client_request_id   VARCHAR(100) UNIQUE,          -- 멱등성 키 (24h 중복 차단)
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_process_records_lot_no       ON process_records(lot_no);
CREATE INDEX idx_process_records_equipment_id ON process_records(equipment_id);
CREATE INDEX idx_process_records_operator_id  ON process_records(operator_id);
CREATE INDEX idx_process_records_started_at   ON process_records(started_at DESC);
CREATE INDEX idx_process_records_status       ON process_records(status);

-- ──────────────────────────────────────────────────
-- 3. 설비 알람
-- ──────────────────────────────────────────────────
CREATE TABLE equipment_alarms (
    id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    equipment_id    VARCHAR(20)  NOT NULL REFERENCES equipment(id),
    alarm_code      VARCHAR(50)  NOT NULL,
    level           VARCHAR(20)  NOT NULL,            -- warning/critical
    message         VARCHAR(500) NOT NULL,
    occurred_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    resolved_at     TIMESTAMPTZ,
    resolved_by     VARCHAR(50),
    ack             BOOLEAN      NOT NULL DEFAULT FALSE,
    ack_by          VARCHAR(50),
    ack_at          TIMESTAMPTZ,
    ack_note        TEXT
);

CREATE INDEX idx_equipment_alarms_equipment_id ON equipment_alarms(equipment_id);
CREATE INDEX idx_equipment_alarms_occurred_at  ON equipment_alarms(occurred_at DESC);
CREATE INDEX idx_equipment_alarms_ack          ON equipment_alarms(ack) WHERE ack = FALSE;

-- ──────────────────────────────────────────────────
-- 4. IoT 임계값 설정
-- ──────────────────────────────────────────────────
CREATE TABLE iot_thresholds (
    equipment_id    VARCHAR(20)  NOT NULL REFERENCES equipment(id),
    metric          VARCHAR(50)  NOT NULL,            -- temperature/pressure/current/speed
    warning_value   NUMERIC(10,3),
    critical_value  NUMERIC(10,3),
    unit            VARCHAR(20)  NOT NULL,            -- ℃ / kPa / A / rpm
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_by      VARCHAR(50),
    PRIMARY KEY (equipment_id, metric)
);

-- ──────────────────────────────────────────────────
-- 5. IoT 메트릭 시계열 (PostgreSQL 파티셔닝)
--    TimescaleDB 없이 PostgreSQL 월별 RANGE 파티셔닝
-- ──────────────────────────────────────────────────
CREATE TABLE equipment_metrics (
    id              BIGSERIAL,
    equipment_id    VARCHAR(20)  NOT NULL,
    recorded_at     TIMESTAMPTZ  NOT NULL,
    temperature     NUMERIC(6,2),
    pressure        NUMERIC(7,3),
    current         NUMERIC(7,2),
    speed           NUMERIC(7,2),
    is_running      BOOLEAN,
    raw_status      VARCHAR(20),
    is_anomaly      BOOLEAN      NOT NULL DEFAULT FALSE  -- 이상값 플래그
) PARTITION BY RANGE (recorded_at);

-- 파티션 생성 (월별, Alembic에서 초기 3개월 생성)
CREATE TABLE equipment_metrics_2026_05
    PARTITION OF equipment_metrics
    FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');

CREATE TABLE equipment_metrics_2026_06
    PARTITION OF equipment_metrics
    FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');

CREATE TABLE equipment_metrics_2026_07
    PARTITION OF equipment_metrics
    FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');

CREATE INDEX idx_metrics_equipment_recorded
    ON equipment_metrics(equipment_id, recorded_at DESC);
```

### 3-2. MongoDB 컬렉션 (equipment_events)

PostgreSQL 중심의 Source of Truth와 별개로 **이력 이벤트**만 MongoDB에 저장한다.

```js
// 컬렉션: iot_readings  (고빈도 센서 원시 데이터 — 선택적 사용)
{
  _id:          ObjectId,
  equipment_id: "WELD-01",
  timestamp:    ISODate("2026-05-29T09:00:01Z"),
  metrics: {
    temperature: 72.3,
    pressure:    2.15,
    current:     245.8,
    speed:       null,
    is_running:  true
  }
}

// 컬렉션: equipment_events  (가동/정지/고장/보전 이벤트 이력)
{
  _id:          ObjectId,
  equipment_id: "WELD-01",
  event_type:   "alarm_triggered",  // started/stopped/alarm_triggered/maintenance_start/maintenance_end
  severity:     "critical",
  message:      "전류 임계 초과 (280A, 임계 250A)",
  alarm_id:     "uuid-from-pg",    // PostgreSQL equipment_alarms.id 참조
  occurred_at:  ISODate("2026-05-29T09:00:01Z"),
  resolved_at:  null,
  metadata: {}
}

// 인덱스
db.equipment_events.createIndex({ equipment_id: 1, occurred_at: -1 })
db.equipment_events.createIndex({ event_type: 1 })
```

### 3-3. Alembic 파일 구조 (002_m5_iot_tables.py)

```python
"""M5 IoT Tables — equipment, process_records, equipment_alarms, iot_thresholds, equipment_metrics

Revision ID: 002
Revises: 001
Create Date: 2026-05-29
"""
from alembic import op
import sqlalchemy as sa

revision = "002"
down_revision = "001"
branch_labels = None
depends_on = None

def upgrade() -> None:
    # 위 CREATE TABLE 문 실행
    # + 설비 8대 초기 데이터 INSERT
    # + 기본 임계값 INSERT (온도 80℃, 전류 250A, 압력 6.0 kPa)
    ...

def downgrade() -> None:
    op.drop_table("equipment_metrics")
    op.drop_table("iot_thresholds")
    op.drop_table("equipment_alarms")
    op.drop_table("process_records")
    op.drop_table("equipment")
```

---

## 4. PLCAdapterBase + MockPLCAdapter 상세 코드

### 4-1. app/services/iot/adapter_base.py

```python
# app/services/iot/adapter_base.py
"""PLCAdapterBase — Strategy 패턴 인터페이스
실 PLC(ModbusTCPAdapter) 연결 시 이 파일만 추가하고
비즈니스 로직(ingest_service.py)은 수정 없음.
"""
from abc import ABC, abstractmethod
from datetime import datetime
from typing import Optional
from pydantic import BaseModel


class PLCReading(BaseModel):
    """PLC 에서 읽어온 단일 설비 메트릭 스냅샷"""
    equipment_id: str
    recorded_at:  datetime
    temperature:  Optional[float] = None   # ℃
    pressure:     Optional[float] = None   # kPa
    current:      Optional[float] = None   # A
    speed:        Optional[float] = None   # rpm
    is_running:   bool = False
    raw_status:   str = "idle"             # running / idle / alarm / maintenance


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
```

### 4-2. app/services/iot/mock_adapter.py

```python
# app/services/iot/mock_adapter.py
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
    "LASER-01": {"temp": (20, 65),  "pressure": (0.5, 3.0), "current": (5, 30),  "speed": (100, 500)},
    "LASER-02": {"temp": (20, 65),  "pressure": (0.5, 3.0), "current": (5, 30),  "speed": (100, 500)},
    "BEND-01":  {"temp": (15, 50),  "pressure": (1.0, 6.0), "current": (10, 60), "speed": None},
    "WELD-01":  {"temp": (30, 85),  "pressure": (0.5, 2.0), "current": (80, 300), "speed": None},
    "WELD-02":  {"temp": (30, 85),  "pressure": (0.5, 2.0), "current": (80, 300), "speed": None},
    "CNC-01":   {"temp": (20, 70),  "pressure": (1.0, 4.0), "current": (15, 80), "speed": (200, 3000)},
    "CNC-02":   {"temp": (20, 70),  "pressure": (1.0, 4.0), "current": (15, 80), "speed": (200, 3000)},
    "PICK-01":  {"temp": (15, 45),  "pressure": (0.0, 1.0), "current": (5, 20),  "speed": None},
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
        temp_range    = reg["temp"]
        current_range = reg["current"]

        temperature = round(random.uniform(*temp_range), 1)
        pressure    = round(random.uniform(*reg["pressure"]), 2)
        current     = round(random.uniform(*current_range), 1)
        speed       = round(random.uniform(*reg["speed"]), 0) if reg["speed"] else None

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
```

### 4-3. app/services/iot/poller.py (폴링 루프)

```python
# app/services/iot/poller.py
"""IoT 폴링 루프 — FastAPI lifespan에서 asyncio.create_task()로 실행

설비 8대를 1초 주기로 폴링하고 ingest_service를 통해
Redis Pub/Sub 발행 + PostgreSQL 적재를 수행한다.
"""
import asyncio
import logging
from app.services.iot.mock_adapter import MockPLCAdapter, EQUIPMENT_REGISTER_MAP
from app.services.iot.ingest_service import IoTIngestService

logger = logging.getLogger(__name__)
POLL_INTERVAL = 1.0  # 초


async def iot_polling_loop(ingest_service: IoTIngestService) -> None:
    """FastAPI lifespan에서 create_task()로 실행되는 무한 루프"""
    adapter = MockPLCAdapter()
    await adapter.connect()
    logger.info("IoT MockPLCAdapter connected — polling %d equipment", len(EQUIPMENT_REGISTER_MAP))

    while True:
        try:
            readings = []
            for equip_id in EQUIPMENT_REGISTER_MAP:
                try:
                    reading = await adapter.read_registers(equip_id)
                    readings.append(reading)
                except Exception as e:
                    logger.warning("read_registers failed for %s: %s", equip_id, e)

            if readings:
                await ingest_service.process_batch(readings)

        except asyncio.CancelledError:
            logger.info("IoT polling loop cancelled — shutting down")
            await adapter.disconnect()
            break
        except Exception as e:
            logger.error("IoT polling loop error: %s", e, exc_info=True)

        await asyncio.sleep(POLL_INTERVAL)
```

---

## 5. IoT Ingest 서비스 상세 코드

```python
# app/services/iot/ingest_service.py
"""IoTIngestService — Ingest 파이프라인 핵심 비즈니스 로직

처리 순서 (FR-03, FR-04):
  1. 이상값 필터 (음수, 물리 범위 초과)
  2. Redis에서 임계값 조회 (equipment_thresholds:{id})
  3. 임계값 초과 시 → equipment_alarms INSERT + Redis Pub/Sub 발행
  4. Redis equipment:latest:{id} 캐시 갱신 (TTL 60s)
  5. PostgreSQL equipment_metrics 배치 INSERT
  6. MongoDB equipment_events 이벤트 기록 (선택)
"""
import json
import logging
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession
from redis.asyncio import Redis as AsyncRedis

from app.services.iot.adapter_base import PLCReading

logger = logging.getLogger(__name__)

# 물리적 유효 범위 (이상값 필터 기준)
PHYSICAL_LIMITS = {
    "temperature": (-10.0, 200.0),    # ℃
    "pressure":    (-0.1,  20.0),     # kPa
    "current":     (-1.0,  1000.0),   # A
    "speed":       (0.0,   10000.0),  # rpm
}


class IoTIngestService:
    def __init__(self, db: AsyncSession, redis: AsyncRedis, mongo_db=None):
        self.db      = db
        self.redis   = redis
        self.mongo   = mongo_db

    # ── 1. 배치 처리 진입점 ─────────────────────────────────────
    async def process_batch(self, readings: list[PLCReading]) -> dict:
        accepted = 0
        rejected = 0

        for reading in readings:
            cleaned, anomalies = self._filter_anomalies(reading)
            if anomalies:
                rejected += len(anomalies)
                logger.debug("Anomaly filtered for %s: %s", reading.equipment_id, anomalies)

            await self._check_thresholds_and_alarm(cleaned)
            await self._update_redis_cache(cleaned)
            accepted += 1

        # PostgreSQL 배치 INSERT (bulk)
        await self._bulk_insert_metrics(readings)

        return {"accepted": accepted, "rejected": rejected}

    # ── 2. 이상값 필터 ─────────────────────────────────────────
    def _filter_anomalies(self, reading: PLCReading) -> tuple[PLCReading, list[str]]:
        anomalies = []
        data = reading.model_dump()

        for field, (lo, hi) in PHYSICAL_LIMITS.items():
            val = data.get(field)
            if val is None:
                continue
            if not (lo <= val <= hi):
                anomalies.append(f"{field}={val} out of range [{lo}, {hi}]")
                data[field] = None  # 이상값은 None으로 대체

        return PLCReading(**data), anomalies

    # ── 3. 임계값 비교 + 알람 생성 ─────────────────────────────
    async def _check_thresholds_and_alarm(self, reading: PLCReading) -> None:
        cache_key = f"equipment_thresholds:{reading.equipment_id}"
        raw = await self.redis.get(cache_key)

        if raw is None:
            # Redis 캐시 미스 → DB에서 로드 후 캐시 (TTL 300s)
            thresholds = await self._load_thresholds_from_db(reading.equipment_id)
            await self.redis.setex(cache_key, 300, json.dumps(thresholds))
        else:
            thresholds = json.loads(raw)

        metrics_to_check = {
            "temperature": reading.temperature,
            "pressure":    reading.pressure,
            "current":     reading.current,
            "speed":       reading.speed,
        }

        for metric, value in metrics_to_check.items():
            if value is None:
                continue
            threshold = thresholds.get(metric, {})
            critical_val = threshold.get("critical_value")
            warning_val  = threshold.get("warning_value")

            level: Optional[str] = None
            if critical_val is not None and value >= critical_val:
                level = "critical"
            elif warning_val is not None and value >= warning_val:
                level = "warning"

            if level:
                await self._create_alarm(
                    equipment_id=reading.equipment_id,
                    metric=metric,
                    value=value,
                    threshold_value=critical_val if level == "critical" else warning_val,
                    level=level,
                    occurred_at=reading.recorded_at,
                )

    async def _create_alarm(
        self,
        equipment_id: str,
        metric: str,
        value: float,
        threshold_value: float,
        level: str,
        occurred_at: datetime,
    ) -> None:
        unit_map = {"temperature": "℃", "pressure": "kPa", "current": "A", "speed": "rpm"}
        unit    = unit_map.get(metric, "")
        message = f"{metric} {level} 초과 ({value}{unit}, 임계 {threshold_value}{unit})"

        # PostgreSQL INSERT
        await self.db.execute(
            """
            INSERT INTO equipment_alarms
                (equipment_id, alarm_code, level, message, occurred_at)
            VALUES (:eid, :code, :level, :msg, :ts)
            """,
            {
                "eid":   equipment_id,
                "code":  f"{metric.upper()}_THRESHOLD_EXCEEDED",
                "level": level,
                "msg":   message,
                "ts":    occurred_at,
            },
        )
        await self.db.commit()

        # Redis Pub/Sub 발행 (WebSocket → 클라이언트)
        alarm_payload = json.dumps({
            "type":         "alarm",
            "equipment_id": equipment_id,
            "level":        level,
            "metric":       metric,
            "value":        value,
            "threshold":    threshold_value,
            "message":      message,
            "timestamp":    occurred_at.isoformat(),
        })
        await self.redis.publish(f"equipment:{equipment_id}", alarm_payload)
        await self.redis.publish("alarm:all", alarm_payload)

    # ── 4. Redis 캐시 갱신 ────────────────────────────────────
    async def _update_redis_cache(self, reading: PLCReading) -> None:
        cache_key = f"equipment:latest:{reading.equipment_id}"
        payload = {
            "equipment_id": reading.equipment_id,
            "recorded_at":  reading.recorded_at.isoformat(),
            "temperature":  reading.temperature,
            "pressure":     reading.pressure,
            "current":      reading.current,
            "speed":        reading.speed,
            "is_running":   reading.is_running,
            "raw_status":   reading.raw_status,
        }
        # TTL 60s → 60s 이상 미수신 시 offline 처리
        await self.redis.setex(cache_key, 60, json.dumps(payload))

        # Pub/Sub 발행 (WebSocket 실시간 갱신)
        metric_payload = json.dumps({
            "type":    "metric",
            **payload,
        })
        await self.redis.publish(f"equipment:{reading.equipment_id}", metric_payload)

    # ── 5. PostgreSQL 배치 INSERT ─────────────────────────────
    async def _bulk_insert_metrics(self, readings: list[PLCReading]) -> None:
        if not readings:
            return
        rows = [
            {
                "equipment_id": r.equipment_id,
                "recorded_at":  r.recorded_at,
                "temperature":  r.temperature,
                "pressure":     r.pressure,
                "current":      r.current,
                "speed":        r.speed,
                "is_running":   r.is_running,
                "raw_status":   r.raw_status,
            }
            for r in readings
        ]
        await self.db.execute(
            """
            INSERT INTO equipment_metrics
                (equipment_id, recorded_at, temperature, pressure, current, speed,
                 is_running, raw_status)
            VALUES
                (:equipment_id, :recorded_at, :temperature, :pressure, :current, :speed,
                 :is_running, :raw_status)
            """,
            rows,
        )
        await self.db.commit()

    # ── 헬퍼: DB에서 임계값 로드 ──────────────────────────────
    async def _load_thresholds_from_db(self, equipment_id: str) -> dict:
        result = await self.db.execute(
            "SELECT metric, warning_value, critical_value, unit "
            "FROM iot_thresholds WHERE equipment_id = :eid",
            {"eid": equipment_id},
        )
        rows = result.fetchall()
        return {
            row.metric: {
                "warning_value":  float(row.warning_value)  if row.warning_value  else None,
                "critical_value": float(row.critical_value) if row.critical_value else None,
                "unit":           row.unit,
            }
            for row in rows
        }
```

---

## 6. WebSocket /ws/equipment/{id} 명세

### 6-1. ws/manager.py 수정

기존 `ConnectionManager`(alarm_manager용)를 유지하고 **EquipmentManager**를 신규 추가한다.

```python
# app/ws/manager.py
import asyncio
import json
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
        logger.info("WS connected: equipment=%s, total=%d",
                    equipment_id, len(self._connections[equipment_id]))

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


alarm_manager     = ConnectionManager()
equipment_manager = EquipmentManager()
```

### 6-2. WS 엔드포인트 라우터

```python
# app/routers/equipment.py (WebSocket 핸들러 포함)

@router.websocket("/ws/equipment/{equipment_id}")
async def ws_equipment_stream(
    equipment_id: str,
    websocket: WebSocket,
    token: str = Query(...),            # ?token=<access_token>
    redis: AsyncRedis = Depends(get_redis),
    db: AsyncSession = Depends(get_db),
):
    """
    WS /ws/equipment/{equipment_id}

    메시지 타입:
      metric        — 1초 센서 스냅샷 (temperature, pressure, current, speed, is_running)
      alarm         — 임계값 초과 알람 (level, message)
      status_change — 설비 상태 변경 (online→offline 등)
      heartbeat     — 30초 주기 핑
    """
    # 1. JWT 검증
    try:
        user = verify_token(token)
    except Exception:
        await websocket.close(code=4001, reason="Unauthorized")
        return

    # 2. RBAC: shop_floor는 본인 라인 설비만 허용
    if not await check_equipment_access(user, equipment_id, db):
        await websocket.close(code=4003, reason="Forbidden")
        return

    # 3. WS 연결 수락 및 매니저 등록
    await equipment_manager.connect(equipment_id, websocket)

    try:
        # 4. 연결 즉시 최신 스냅샷 1회 전송
        snapshot_raw = await redis.get(f"equipment:latest:{equipment_id}")
        if snapshot_raw:
            snapshot = json.loads(snapshot_raw)
            await websocket.send_json({"type": "snapshot", **snapshot})

        # 5. Redis Pub/Sub 구독 루프 (asyncio.create_task)
        async def redis_subscriber():
            pubsub = redis.pubsub()
            await pubsub.subscribe(f"equipment:{equipment_id}")
            async for message in pubsub.listen():
                if message["type"] == "message":
                    data = json.loads(message["data"])
                    await websocket.send_json(data)

        sub_task = asyncio.create_task(redis_subscriber())

        # 6. Heartbeat 30초 주기
        async def heartbeat():
            while True:
                await asyncio.sleep(30)
                await websocket.send_json({"type": "heartbeat", "equipment_id": equipment_id})

        hb_task = asyncio.create_task(heartbeat())

        # 7. 클라이언트 메시지 수신 (연결 유지 목적)
        while True:
            try:
                await websocket.receive_text()
            except Exception:
                break

    finally:
        sub_task.cancel()
        hb_task.cancel()
        equipment_manager.disconnect(equipment_id, websocket)
```

### 6-3. WS 메시지 스키마

| 타입 | 필드 | 설명 |
|------|------|------|
| `snapshot` | equipment_id, recorded_at, temperature, pressure, current, speed, is_running, raw_status | 연결 즉시 1회 전송 |
| `metric` | type, equipment_id, recorded_at, temperature, pressure, current, speed, is_running | 1초 주기 센서 갱신 |
| `alarm` | type, equipment_id, level(warning/critical), metric, value, threshold, message, timestamp | 임계값 초과 즉시 |
| `status_change` | type, equipment_id, old_status, new_status, timestamp | 가동/정지 전환 |
| `heartbeat` | type, equipment_id | 30초 주기 |

**연결 끊김 시 클라이언트 폴백**: `GET /api/v1/equipment/{id}` 5초 주기 폴링 + stale 표시.

---

## 7. REST API 엔드포인트 전체 명세

모든 엔드포인트는 공통 헤더 `Authorization: Bearer <access_token>` 필수.
공통 응답은 기존 `schemas/common.py`의 `SingleResponse[T]` / `ListResponse[T]` 사용.

### 7-1. 공정실적 (process_records.py)

| Method | Path | 권한 | 설명 |
|--------|------|------|------|
| POST | `/api/v1/process-records` | shop_floor+ | 공정실적 등록 (멱등성 키 포함) |
| GET | `/api/v1/process-records` | production_manager+, shop_floor(본인 라인) | 목록 조회 (필터+페이징) |
| GET | `/api/v1/process-records/summary` | production_manager+, shop_floor(라인) | 공정별 목표 대비 실적 집계 |
| GET | `/api/v1/process-records/{record_id}` | production_manager+, shop_floor(본인) | 실적 상세 |

**POST /api/v1/process-records 요청**
```python
class ProcessRecordCreate(BaseModel):
    lot_no:             str                  # "LOT-2026-0512"
    equipment_id:       str                  # "WELD-02"
    process_step:       str                  # 절단/용접/가공/조립/검사/피클링/벤딩/도장
    operator_id:        str                  # 보통 JWT 자동 주입
    actual_qty:         int = Field(ge=0)
    defect_qty:         int = Field(ge=0, default=0)
    defect_reason:      Optional[str] = None
    started_at:         Optional[datetime] = None
    ended_at:           Optional[datetime] = None
    notes:              Optional[str] = None
    client_request_id:  str                  # UUID, 24h 멱등성 키
```

**GET /api/v1/process-records 쿼리 파라미터**
```
from_date, to_date, process_step, line, operator_id, lot_no,
status(normal/warning/critical), page(기본 1), size(기본 50, 최대 200), sort(-started_at)
```

### 7-2. 설비 모니터링 (equipment.py)

| Method | Path | 권한 | 설명 |
|--------|------|------|------|
| GET | `/api/v1/equipment` | 전 역할 (shop_floor 라인 제한) | 설비 목록 (Redis 캐시, <100ms) |
| GET | `/api/v1/equipment/{equipment_id}` | 전 역할 | 설비 상세 + OEE + 임계값 |
| GET | `/api/v1/equipment/{equipment_id}/readings` | 전 역할 | 최근 센서 데이터 (Redis 캐시) |
| GET | `/api/v1/equipment/{equipment_id}/oee` | production_manager+ | OEE 계산 결과 |

**GET /api/v1/equipment 응답 항목**
```python
class EquipmentSummary(BaseModel):
    id:              str
    name:            str
    type:            str
    line:            str
    status:          Literal["running", "idle", "alarm", "offline", "maintenance"]
    utilization:     float         # 가동률 % (당일 기준)
    latest_metrics:  dict          # {temperature, pressure, current, speed} — None 가능
    alarm_count:     int           # 미확인 알람 건수
    last_seen:       datetime      # 마지막 IoT 데이터 수신 시각
```

**GET /api/v1/equipment/{id}/readings 응답**
```python
class EquipmentReadings(BaseModel):
    equipment_id:  str
    latest:        dict            # Redis equipment:latest:{id}
    from_time:     Optional[datetime] = None
    to_time:       Optional[datetime] = None
    bucket:        str = "1m"
    data:          list[dict]      # [{bucket_time, temperature, pressure, current, speed}]
```

**GET /api/v1/equipment/{id}/oee 쿼리 파라미터**
```
date(기본 오늘), shift(기본 all — 주간/야간)
```

### 7-3. 알람 (alarms.py)

| Method | Path | 권한 | 설명 |
|--------|------|------|------|
| GET | `/api/v1/alarms` | 전 역할 (shop_floor 라인 제한) | 알람 목록 조회 |
| PATCH | `/api/v1/alarms/{alarm_id}/ack` | production_manager+, shop_floor(라인) | 알람 확인 처리 (멱등) |

**GET /api/v1/alarms 쿼리 파라미터**
```
severity(warning/critical), ack(bool, false=미확인만), equipment_id,
from_time, to_time, page(기본 1), size(기본 50)
```

### 7-4. IoT 내부 (iot_internal.py)

| Method | Path | 인증 | 설명 |
|--------|------|------|------|
| POST | `/internal/iot/metrics` | X-Gateway-Token 헤더 | Gateway → Backend 배치 수신 |
| GET | `/internal/iot/status` | X-Gateway-Token 헤더 | 전체 IoT 연결 상태 |
| POST | `/internal/iot/simulate/{equipment_id}` | X-Gateway-Token 헤더 | 수동 Mock 데이터 발생 (개발용) |

**POST /internal/iot/metrics 요청**
```python
class IoTMetricBatchRequest(BaseModel):
    gateway_id: str                  # "GW-MOCK-01"
    batch:      list[PLCReading]     # 최대 100건

# 응답 200
{"accepted": 8, "rejected": 0, "request_id": "uuid"}
```

**GET /internal/iot/status 응답**
```python
class IoTStatusResponse(BaseModel):
    equipment: list[dict]  # [{id, last_seen, status, latency_ms}]
    total:     int
    online:    int
    offline:   int
    adapter:   str         # "MockPLCAdapter" or "ModbusTCPAdapter"
```

---

## 8. OEE 계산 로직

### 8-1. OEE 공식

```
OEE = 가용률(Availability) × 성능률(Performance) × 품질률(Quality)

가용률 = 실제가동시간 / 계획가동시간
성능률 = (이론사이클타임 × 생산량) / 실제가동시간
품질률 = (생산량 - 불량) / 생산량
```

### 8-2. equipment_service.py OEE 계산기

```python
# app/services/equipment_service.py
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


@dataclass
class OEEResult:
    equipment_id:  str
    date:          date
    availability:  Optional[float]   # 가용률 (0.0~1.0)
    performance:   Optional[float]   # 성능률
    quality:       Optional[float]   # 품질률
    oee:           Optional[float]   # OEE = A × P × Q (0.0~1.0)
    planned_time:  float             # 계획가동시간 (분)
    actual_time:   float             # 실제가동시간 (분)
    total_qty:     int               # 총 생산량
    defect_qty:    int               # 불량 수량
    reason:        Optional[str] = None  # "TARGET_NOT_SET" 등


async def calculate_oee(
    equipment_id: str,
    target_date:  date,
    db,                              # AsyncSession
) -> OEEResult:
    # 1. 계획가동시간 + 이론사이클타임 조회
    target = await db.execute(
        """
        SELECT planned_minutes, theoretical_cycle_sec
        FROM production_targets
        WHERE equipment_id = :eid AND target_date = :dt
        """,
        {"eid": equipment_id, "dt": target_date},
    )
    target_row = target.fetchone()

    if target_row is None:
        return OEEResult(
            equipment_id=equipment_id, date=target_date,
            availability=None, performance=None, quality=None, oee=None,
            planned_time=0, actual_time=0, total_qty=0, defect_qty=0,
            reason="TARGET_NOT_SET",
        )

    planned_minutes   = float(target_row.planned_minutes)
    theoretical_cycle = float(target_row.theoretical_cycle_sec)  # 초/개

    # 2. 실적 집계 (process_records)
    stats = await db.execute(
        """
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
        """,
        {"eid": equipment_id, "dt": target_date},
    )
    row = stats.fetchone()
    total_qty     = int(row.total_qty)
    defect_qty    = int(row.defect_qty)
    actual_minutes = float(row.actual_minutes)
    good_qty      = total_qty - defect_qty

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
```

### 8-3. OEE 응답 포함 위치

`GET /api/v1/equipment/{id}` 응답의 `oee` 필드:
```json
{
  "id": "WELD-01",
  "name": "용접로봇1",
  "oee": {
    "availability": 0.912,
    "performance":  0.887,
    "quality":      0.971,
    "oee":          0.785,
    "reason": null
  }
}
```

---

## 9. 프론트엔드 훅

### 9-1. hooks/use-equipment.ts

```typescript
// hooks/use-equipment.ts
import { useQuery } from "@tanstack/react-query";

export interface EquipmentSummary {
  id: string;
  name: string;
  type: string;
  line: string;
  status: "running" | "idle" | "alarm" | "offline" | "maintenance";
  utilization: number;
  latest_metrics: {
    temperature: number | null;
    pressure: number | null;
    current: number | null;
    speed: number | null;
  };
  alarm_count: number;
  last_seen: string;
}

export function useEquipmentList(params?: { status?: string; line?: string }) {
  return useQuery<EquipmentSummary[]>({
    queryKey: ["equipment", params],
    queryFn: async () => {
      const qs = new URLSearchParams(params as Record<string, string>).toString();
      const res = await fetch(`/api/v1/equipment${qs ? "?" + qs : ""}`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error("Failed to fetch equipment");
      const { data } = await res.json();
      return data;
    },
    refetchInterval: 5000,  // WS 연결 끊김 폴백: 5초 갱신
    staleTime: 3000,
  });
}

export function useEquipmentDetail(equipmentId: string) {
  return useQuery({
    queryKey: ["equipment", equipmentId],
    queryFn: async () => {
      const res = await fetch(`/api/v1/equipment/${equipmentId}`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error("Equipment not found");
      const { data } = await res.json();
      return data;
    },
    enabled: !!equipmentId,
  });
}

function getToken(): string {
  return localStorage.getItem("access_token") ?? "";
}
```

### 9-2. hooks/use-iot-stream.ts

```typescript
// hooks/use-iot-stream.ts
import { useEffect, useRef, useState, useCallback } from "react";

export type WSMessageType = "metric" | "alarm" | "status_change" | "heartbeat" | "snapshot";

export interface WSMessage {
  type:         WSMessageType;
  equipment_id: string;
  timestamp?:   string;
  temperature?: number | null;
  pressure?:    number | null;
  current?:     number | null;
  speed?:       number | null;
  is_running?:  boolean;
  level?:       "warning" | "critical";
  message?:     string;
}

interface UseIoTStreamOptions {
  onMetric?:       (msg: WSMessage) => void;
  onAlarm?:        (msg: WSMessage) => void;
  onStatusChange?: (msg: WSMessage) => void;
}

export function useIoTStream(
  equipmentId: string,
  options: UseIoTStreamOptions = {}
) {
  const ws        = useRef<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<WSMessage | null>(null);
  const [isStale, setIsStale] = useState(false);
  const heartbeatTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resetHeartbeat = useCallback(() => {
    if (heartbeatTimer.current) clearTimeout(heartbeatTimer.current);
    // 35초 이상 메시지 없으면 stale 상태
    heartbeatTimer.current = setTimeout(() => setIsStale(true), 35_000);
    setIsStale(false);
  }, []);

  useEffect(() => {
    if (!equipmentId) return;
    const token = localStorage.getItem("access_token");
    const url   = `${location.origin.replace("http", "ws")}/ws/equipment/${equipmentId}?token=${token}`;

    const connect = () => {
      ws.current = new WebSocket(url);

      ws.current.onopen = () => {
        setIsConnected(true);
        resetHeartbeat();
      };

      ws.current.onmessage = (event) => {
        resetHeartbeat();
        const msg: WSMessage = JSON.parse(event.data);
        setLastMessage(msg);

        switch (msg.type) {
          case "metric":
          case "snapshot":
            options.onMetric?.(msg);
            break;
          case "alarm":
            options.onAlarm?.(msg);
            break;
          case "status_change":
            options.onStatusChange?.(msg);
            break;
        }
      };

      ws.current.onclose = () => {
        setIsConnected(false);
        setIsStale(true);
        // 3초 후 재연결 시도
        setTimeout(connect, 3_000);
      };

      ws.current.onerror = () => {
        ws.current?.close();
      };
    };

    connect();

    return () => {
      ws.current?.close();
      if (heartbeatTimer.current) clearTimeout(heartbeatTimer.current);
    };
  }, [equipmentId]);

  return { isConnected, lastMessage, isStale };
}
```

---

## 10. 구현 순서 체크리스트 (Step 1~12)

> 각 Step은 이전 Step 완료 후 진행한다. 하루 1~2 Step 기준 총 2주 예상.

### Step 1 — DB 스키마 (Day 1)
- [ ] `alembic/versions/002_m5_iot_tables.py` 작성
  - equipment, process_records, equipment_alarms, iot_thresholds, equipment_metrics 테이블
  - equipment_metrics 월별 파티션 (2026-05 ~ 2026-07)
  - 설비 8대 초기 데이터 INSERT
  - 기본 임계값 INSERT (온도 80℃ critical, 전류 250A critical)
- [ ] `alembic upgrade head` 실행 후 psql에서 테이블 생성 확인
- [ ] `alembic downgrade base` + `upgrade head` 사이클 오류 없음 확인

### Step 2 — PLCAdapterBase + MockPLCAdapter (Day 2)
- [ ] `app/services/iot/__init__.py` 생성
- [ ] `app/services/iot/adapter_base.py` 작성 (PLCAdapterBase, PLCReading)
- [ ] `app/services/iot/mock_adapter.py` 작성 (8대 레지스터 맵, 1% 알람 주입)
- [ ] pytest 단위 테스트: MockPLCAdapter.read_registers 8대 모두 PLCReading 반환 확인

### Step 3 — IoT Ingest Service (Day 3)
- [ ] `app/services/iot/ingest_service.py` 작성 (이상값 필터, 임계값 비교, 알람 생성, Redis 캐시, bulk INSERT)
- [ ] pytest: 임계값 초과 데이터 입력 시 equipment_alarms INSERT + Redis Pub/Sub 발행 확인
- [ ] pytest: X-PHYSICAL_LIMITS 범위 초과값 None 처리 확인

### Step 4 — IoT Polling Loop (Day 3)
- [ ] `app/services/iot/poller.py` 작성
- [ ] `app/main.py` lifespan 수정:
  ```python
  @asynccontextmanager
  async def lifespan(app: FastAPI):
      task = asyncio.create_task(iot_polling_loop(ingest_service))
      yield
      task.cancel()
  ```
- [ ] FastAPI 서버 기동 후 Redis `equipment:latest:LASER-01` 키 존재 확인 (1초 내)

### Step 5 — ws/manager.py 수정 (Day 4)
- [ ] `EquipmentManager` 클래스 추가 (기존 alarm_manager 유지)
- [ ] `equipment_manager = EquipmentManager()` 인스턴스 추가

### Step 6 — WebSocket 라우터 (Day 4)
- [ ] `app/routers/equipment.py`에 `WS /ws/equipment/{id}` 핸들러 추가
  - JWT 검증 (query token)
  - shop_floor RBAC 검증
  - Redis Pub/Sub 구독 + 클라이언트 푸시
  - Heartbeat 30초 태스크
  - 연결 즉시 스냅샷 전송
- [ ] 수동 테스트: `wscat -c "ws://localhost:8001/ws/equipment/LASER-01?token=..."` 로 메시지 수신 확인

### Step 7 — 설비 REST API (Day 5)
- [ ] `app/routers/equipment.py`에 REST 핸들러 추가
  - `GET /api/v1/equipment` (Redis MGET 일괄 조회, <100ms)
  - `GET /api/v1/equipment/{id}` (스냅샷 + OEE + 임계값)
  - `GET /api/v1/equipment/{id}/readings` (시계열 집계)
  - `GET /api/v1/equipment/{id}/oee`
- [ ] stub.py에서 `GET /equipment` 제거
- [ ] pytest: `GET /equipment` 응답 시간 <100ms 검증 (Redis hit 기준)

### Step 8 — 공정실적 REST API (Day 6)
- [ ] `app/routers/process_records.py` 작성
  - `POST /api/v1/process-records` (멱등성, 불량률 계산)
  - `GET /api/v1/process-records` (필터, 페이징, RBAC)
  - `GET /api/v1/process-records/summary`
  - `GET /api/v1/process-records/{id}`
- [ ] stub.py에서 `GET /process-records`, `POST /process-records` 제거
- [ ] pytest: client_request_id 중복 → 409 확인
- [ ] pytest: shop_floor 타 라인 조회 → 403 확인

### Step 9 — 알람 REST API (Day 7)
- [ ] `app/routers/alarms.py` 작성
  - `GET /api/v1/alarms`
  - `PATCH /api/v1/alarms/{id}/ack` (멱등)
- [ ] pytest: ack 처리 후 Redis alarm:ack 채널 발행 확인
- [ ] pytest: 이미 ack된 알람 재ack → 200 멱등 반환 확인

### Step 10 — IoT 내부 API (Day 7)
- [ ] `app/routers/iot_internal.py` 작성
  - `POST /internal/iot/metrics` (X-Gateway-Token 검증)
  - `GET /internal/iot/status`
  - `POST /internal/iot/simulate/{equipment_id}`
- [ ] pytest: X-Gateway-Token 미포함 → 401 확인

### Step 11 — OEE 계산 + MongoDB 이력 연동 (Day 8~9)
- [ ] `app/services/equipment_service.py` OEE 계산 함수 작성
- [ ] `GET /api/v1/equipment/{id}` 응답에 OEE 포함
- [ ] `app/services/iot/ingest_service.py`에 MongoDB equipment_events 이력 기록 추가
- [ ] pytest: production_targets 미등록 시 OEE reason="TARGET_NOT_SET" 확인

### Step 12 — 통합 테스트 + 문서 완료 (Day 10)
- [ ] pytest 통합 테스트: IoT 폴링 → Redis 캐시 → WS 수신 end-to-end 확인
- [ ] pytest 커버리지 80% 이상 확인
- [ ] CLAUDE.md에 IoT Simulator 실행 명령 추가
  ```bash
  # IoT Simulator 단독 실행 (FastAPI와 별도)
  python -m scripts.iot_simulator.run_simulator
  ```
- [ ] API 명세 `m5-m6.md`와 실 구현 불일치 항목 반영

---

## 11. 완료 기준

### 기능 완료

| 항목 | 확인 방법 |
|------|----------|
| MockPLCAdapter 8대 설비 1초 폴링 | 서버 기동 후 Redis `equipment:latest:*` 키 8개 존재 |
| WS 연결 후 1초 내 metric 수신 | wscat 수동 테스트 |
| 임계값 초과 시 알람 + WS 발행 | Mock 1% 알람 주입 → equipment_alarms INSERT + WS 수신 확인 |
| stub.py M5 스텁 3개 제거 | 코드 리뷰 |
| shop_floor 타 라인 → 403 | pytest |
| client_request_id 중복 → 409 | pytest |
| Alembic upgrade/downgrade 성공 | CI 파이프라인 |

### 성능 기준

| 항목 | 목표 | 측정 방법 |
|------|------|----------|
| `GET /api/v1/equipment` 응답 시간 | < 100ms | pytest + httpx 측정 (Redis hit) |
| IoT Ingest 100건 처리 | < 50ms | 로그 타임스탬프 분석 |
| WS 메트릭 지연 | < 2초 | Simulator → WS 수신 시각 차이 |

### 코드 품질

| 항목 | 기준 |
|------|------|
| pytest 단위 테스트 커버리지 | 80% 이상 |
| PLCAdapterBase 인터페이스 준수 | MockPLCAdapter 교체 시 비즈니스 로직 0건 수정 |
| X-Gateway-Token 미포함 | 401 반환 |

---

## 참조 문서

- Plan: `docs/01-plan/features/m5-iot-integration.plan.md`
- API 명세: `docs/02-design/api/m5-m6.md`
- 기존 WS 매니저: `backend/app/ws/manager.py`
- 기존 stub: `backend/app/routers/stub.py`
