# Design: m5-main (공정관리)
> KD Global Tec MES — M5 공정관리 구현 설계 (IoT/PLC 실시간 데이터 수집 · 이상감지 · AI 최적화)
> 작성일: 2026-06-07 | Plan 기반 | WARN 58점 → PASS 90점 목표

---

## 구현 체크리스트 (15 Steps)

- [ ] Step 1: DB 마이그레이션 — alembic/versions/008_m5_process.py
- [ ] Step 2: ORM 모델 — backend/app/models/process_record.py + equipment.py + alarm.py
- [ ] Step 3: Pydantic 스키마 — backend/app/schemas/process_record.py + equipment.py + alarm.py
- [ ] Step 4: 백엔드 라우터 — routers/process_records.py + equipment.py + alarms.py (13 EP + WebSocket)
- [ ] Step 5: main.py에 process_records / equipment / alarms 라우터 등록 + IoT 폴러 시작
- [ ] Step 6: MSW Mock 데이터 — mocks/data/process.json
- [ ] Step 7: MSW 핸들러 — mocks/handlers/process.ts (13 핸들러)
- [ ] Step 8: 서비스 레이어 — lib/api/endpoints/process.ts
- [ ] Step 9: EquipmentCard 컴포넌트
- [ ] Step 10: SensorGauge 컴포넌트
- [ ] Step 11: AlarmList 컴포넌트
- [ ] Step 12: OEECard 컴포넌트
- [ ] Step 13: ProcessRecordForm 컴포넌트
- [ ] Step 14: 3개 페이지 구현 (data-monitoring, data-analysis, ai-agent)
- [ ] Step 15: MSW browser.ts에 processHandlers 등록

---

## 파일 구조

```
backend/
  alembic/versions/008_m5_process.py            # Step 1
  app/
    models/
      process_record.py                         # Step 2
      equipment.py                              # Step 2
      alarm.py                                  # Step 2
    schemas/
      process_record.py                         # Step 3
      equipment.py                              # Step 3
      alarm.py                                  # Step 3
    routers/
      process_records.py                        # Step 4 (3 EP)
      equipment.py                              # Step 4 (6 EP + WebSocket)
      alarms.py                                 # Step 4 (2 EP)
      process_dashboard.py                      # Step 4 (1 EP)
      process_ai.py                             # Step 4 (1 EP)
    services/
      iot/
        adapter_base.py                         # PLCAdapterBase ABC
        mock_adapter.py                         # MockPLCAdapter (pymodbus)
        ingest_service.py                       # 이상값 필터 + Pub/Sub + 배치 적재
        poller.py                               # 1초 asyncio 폴링 루프
      equipment_service.py                      # OEE 계산 서비스
      alarm_service.py                          # 알람 생성 + ack
    main.py                                     # Step 5 (수정)

frontend/src/
  mocks/
    data/process.json                           # Step 6
    handlers/process.ts                         # Step 7 (신규)
    browser.ts                                  # Step 15 (수정)
  lib/api/endpoints/process.ts                 # Step 8
  components/mes/process/
    EquipmentCard.tsx                           # Step 9
    SensorGauge.tsx                             # Step 10
    AlarmList.tsx                               # Step 11
    OEECard.tsx                                 # Step 12
    ProcessRecordForm.tsx                       # Step 13
  app/(dashboard)/process/
    data-monitoring/page.tsx                    # Step 14
    data-analysis/page.tsx                      # Step 14
    ai-agent/page.tsx                           # Step 14
```

---

## Step 1: DB 마이그레이션 (008_m5_process.py)

```python
# equipment 테이블
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("code",          String(20),  unique=True, nullable=False)   # EQ-001 ~ EQ-008
Column("name",          String(100), nullable=False)                # 설비명
Column("line_id",       String(20),  nullable=False)                # LINE-A / LINE-B
Column("type",          String(50),  nullable=False)                # reactor / agitator / dryer / lathe / welder
Column("status",        String(20),  default="stopped")             # running / stopped / fault / maintenance
Column("last_seen_at",  TIMESTAMP(timezone=True), nullable=True)    # 최근 IoT 수신 시각

# equipment_thresholds 테이블
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("equipment_id",  UUID, ForeignKey("equipment.id"), nullable=False)
Column("metric_type",   String(30), nullable=False)                 # temperature / pressure / current
Column("warn_min",      Float, nullable=True)
Column("warn_max",      Float, nullable=True)
Column("crit_min",      Float, nullable=True)
Column("crit_max",      Float, nullable=True)

# equipment_logs 테이블 (recorded_at 기준 월 파티셔닝)
Column("id",            BigInteger, primary_key=True, autoincrement=True)
Column("equipment_id",  UUID, ForeignKey("equipment.id"), nullable=False)
Column("metric_type",   String(30), nullable=False)
Column("value",         Float,   nullable=False)
Column("unit",          String(20), default="")
Column("recorded_at",   TIMESTAMP(timezone=True), nullable=False)   # 파티션 키
# 인덱스: (equipment_id, metric_type, recorded_at DESC)

# process_records 테이블
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("lot_id",        String(30), nullable=False)                 # M2 LOT 연계
Column("process_code",  String(50), nullable=False)                 # PROC-CUT / PROC-WELD 등
Column("line_id",       String(20), nullable=True)
Column("equipment_id",  UUID, ForeignKey("equipment.id"), nullable=True)
Column("operator_id",   UUID, ForeignKey("users.id"), nullable=True)
Column("qty_total",     Integer, nullable=False)
Column("qty_defect",    Integer, default=0)
Column("defect_rate",   Float,   default=0.0)                       # qty_defect / qty_total × 100
Column("status",        String(20), default="in_progress")          # in_progress / completed / cancelled
Column("client_request_id", String(64), unique=True, nullable=True) # 24h 멱등성 키
Column("started_at",    TIMESTAMP(timezone=True), server_default="NOW()")
Column("ended_at",      TIMESTAMP(timezone=True), nullable=True)

# process_alarms 테이블
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("equipment_id",  UUID, ForeignKey("equipment.id"), nullable=False)
Column("alarm_type",    String(50), nullable=False)                 # over_temp / over_pressure / over_current / fault
Column("severity",      String(20), default="warning")              # warning / critical
Column("message",       Text,    nullable=False)
Column("triggered_at",  TIMESTAMP(timezone=True), server_default="NOW()")
Column("acked_at",      TIMESTAMP(timezone=True), nullable=True)
Column("acked_by",      UUID, ForeignKey("users.id"), nullable=True)
```

**MongoDB 컬렉션: equipment_events**
```json
{
  "equipment_id": "eq-001",
  "event_type": "status_change",
  "payload": {
    "from": "stopped",
    "to": "running",
    "operator": "operator-001"
  },
  "occurred_at": "2026-06-07T08:00:00Z"
}
```

**시드 데이터**:
- equipment 8대 (EQ-001~EQ-008, LINE-A 4대 / LINE-B 4대, 다양한 status 혼합)
- equipment_thresholds: 각 설비 × 3개 메트릭 (온도/압력/전류) = 24개 행
- process_records 10건 (completed 7건 / in_progress 2건 / cancelled 1건)
- process_alarms 4건 (acked 2건 / unacked 2건, severity 혼합)

---

## Step 2: ORM 모델

### models/equipment.py

```python
class Equipment(Base):
    __tablename__ = "equipment"
    id / code / name / line_id / type / status / last_seen_at
    thresholds: Mapped[list["EquipmentThreshold"]] = relationship(cascade="all, delete-orphan")
    logs:       Mapped[list["EquipmentLog"]]       = relationship(cascade="all, delete-orphan")
    alarms:     Mapped[list["ProcessAlarm"]]       = relationship(back_populates="equipment")

    @property
    def is_offline(self) -> bool:
        # last_seen_at 이 60초 이상 전이면 offline (R-M5-8)
        if self.last_seen_at is None:
            return True
        return (datetime.now(timezone.utc) - self.last_seen_at).total_seconds() > 60

class EquipmentThreshold(Base):
    __tablename__ = "equipment_thresholds"
    id / equipment_id / metric_type
    warn_min / warn_max / crit_min / crit_max

class EquipmentLog(Base):
    __tablename__ = "equipment_logs"
    id / equipment_id / metric_type / value / unit / recorded_at
    # PostgreSQL 파티션 — 상속 테이블 별도 정의 필요
```

### models/process_record.py

```python
class ProcessRecord(Base):
    __tablename__ = "process_records"
    id / lot_id / process_code / line_id / equipment_id / operator_id
    qty_total / qty_defect / defect_rate / status
    client_request_id / started_at / ended_at
    equipment: Mapped["Equipment"] = relationship()
```

### models/alarm.py

```python
class ProcessAlarm(Base):
    __tablename__ = "process_alarms"
    id / equipment_id / alarm_type / severity / message
    triggered_at / acked_at / acked_by
    equipment: Mapped["Equipment"] = relationship(back_populates="alarms")
```

---

## Step 3: Pydantic 스키마

### schemas/equipment.py

```python
class EquipmentOut(BaseModel):
    id: str
    code: str
    name: str
    line_id: str
    type: str
    status: str                          # running/stopped/fault/maintenance
    is_offline: bool                     # last_seen_at > 60s
    last_seen_at: Optional[str]
    # 최신 센서값 (Redis 캐시에서 주입)
    latest_temperature: Optional[float]
    latest_pressure:    Optional[float]
    latest_current:     Optional[float]
    # OEE (equipment_service에서 계산)
    oee: Optional[float]                 # A × P × Q (0.0~1.0)
    oee_availability:  Optional[float]
    oee_performance:   Optional[float]
    oee_quality:       Optional[float]
    oee_target_set: bool = True          # production_targets 미등록 시 False → TARGET_NOT_SET

class EquipmentThresholdUpdate(BaseModel):
    metric_type: str
    warn_min: Optional[float] = None
    warn_max: Optional[float] = None
    crit_min: Optional[float] = None
    crit_max: Optional[float] = None

class MetricPoint(BaseModel):
    recorded_at: str
    value: float

class EquipmentMetricsOut(BaseModel):
    equipment_id: str
    metric_type: str
    unit: str
    points: list[MetricPoint]            # 최대 1440 포인트 (24h × 1분 집계)

class EquipmentEventOut(BaseModel):
    event_type: str
    payload: dict
    occurred_at: str
```

### schemas/process_record.py

```python
class ProcessRecordCreate(BaseModel):
    lot_id: str
    process_code: str
    line_id: Optional[str] = None
    equipment_id: Optional[str] = None
    qty_total: int
    qty_defect: int = 0
    client_request_id: Optional[str] = None   # 24h 멱등성

class ProcessRecordUpdate(BaseModel):
    qty_total: Optional[int] = None
    qty_defect: Optional[int] = None
    status: Optional[str] = None
    ended_at: Optional[str] = None

class ProcessRecordOut(BaseModel):
    id: str
    lot_id: str
    process_code: str
    line_id: Optional[str]
    equipment_name: Optional[str]
    operator_name: Optional[str]
    qty_total: int
    qty_defect: int
    defect_rate: float                   # %
    status: str
    started_at: str
    ended_at: Optional[str]

class ProcessRecordListOut(BaseModel):
    items: list[ProcessRecordOut]
    next_cursor: Optional[str]           # keyset 페이지네이션 커서
    total: int

class ProcessSummaryOut(BaseModel):
    process_code: str
    total_qty: int
    defect_qty: int
    defect_rate: float
    completed_count: int
    in_progress_count: int
```

### schemas/alarm.py

```python
class AlarmOut(BaseModel):
    id: str
    equipment_id: str
    equipment_name: str
    alarm_type: str                      # over_temp / over_pressure / over_current / fault
    severity: str                        # warning / critical
    message: str
    triggered_at: str
    acked_at: Optional[str]
    acked_by_name: Optional[str]
    is_acked: bool

class AlarmAckResponse(BaseModel):
    id: str
    acked_at: str
    acked_by_name: str
```

---

## Step 4: 백엔드 라우터

### routers/process_records.py (3 엔드포인트)

```
GET  /api/v1/process-records
  Query: cursor, page_size(기본 20), process_code, lot_id, operator_id, status, date_from, date_to, line_id
  Response: ProcessRecordListOut
  Logic: keyset 페이지네이션 (started_at DESC + id, cursor = base64(started_at:id))
         stub.py의 GET /process-records 스텁 제거

POST /api/v1/process-records
  Body:  ProcessRecordCreate
  Response: ProcessRecordOut (HTTP 201)
  Logic:
    1. LOT 존재 검증 (cad_files 또는 lot_id 패턴 확인)
    2. client_request_id 중복 체크 → 24h 내 동일 key 존재 시 HTTP 409
    3. defect_rate = qty_defect / qty_total × 100 계산
    4. defect_rate > 5.0 → 응답에 warning: "불량률 5% 초과" 포함 (R-M5-7)
    stub.py의 POST /process-records 스텁 제거

GET  /api/v1/process-records/summary
  Query: date_from, date_to, line_id
  Response: list[ProcessSummaryOut]
  Logic: Redis 캐시 키 "process:summary:{date_from}:{date_to}:{line_id}" TTL 60s
```

### routers/equipment.py (6 엔드포인트 + WebSocket)

```
GET  /api/v1/equipment
  Query: line_id (optional)
  Response: list[EquipmentOut]
  Logic: Redis Hash "equipment:latest:{id}" 조회 → 8대 병렬 fetch
         last_seen_at > 60s 설비 → is_offline=true, status="offline"
         전체 응답 < 100ms 목표 (R-M5-8)
         stub.py의 GET /equipment 스텁 제거

GET  /api/v1/equipment/{id}
  Response: EquipmentOut (OEE 포함)
  Logic: equipment_service.calculate_oee(id) 호출
         production_targets 미등록 시 oee_target_set=False (R-M5-13)

GET  /api/v1/equipment/{id}/metrics
  Query: metric_type(temperature|pressure|current), hours(기본 1, 최대 24)
  Response: EquipmentMetricsOut
  Logic: equipment_logs 조회, 1분 집계 → 최대 1440 포인트 (R-M5-6 시계열)

GET  /api/v1/equipment/{id}/events
  Query: limit(기본 20)
  Response: list[EquipmentEventOut]
  Logic: MongoDB equipment_events 컬렉션 조회 (R-M5-14)

PATCH /api/v1/equipment/{id}/thresholds
  Body:  EquipmentThresholdUpdate
  Response: 200 OK
  Logic: equipment_thresholds 업데이트 + Redis 캐시 즉시 무효화 (R-M5-15)

GET  /api/v1/process/dashboard
  Response: { utilization_rate: float, progress_rate: float, active_equipment: int }
  Logic: M1 대시보드 연동용 집계 (R-M5-13)

WS   /ws/equipment/{equipment_id}
  Protocol: WebSocket
  Logic:
    - Redis Pub/Sub 채널 "equipment:{equipment_id}" 구독
    - 수신 메시지 → JSON 파싱 → 클라이언트 전송
    - Heartbeat: 30s 마다 {"type": "ping"} 전송
    - 연결 해제 시 구독 취소
```

### routers/alarms.py (2 엔드포인트)

```
GET  /api/v1/alarms
  Query: severity, is_acked(bool), equipment_id, date_from, date_to
  Response: list[AlarmOut]
  Logic: 기본 정렬: triggered_at DESC, acked 항목 하단 배치

PATCH /api/v1/alarms/{alarm_id}/ack
  Response: AlarmAckResponse
  Logic: acked_at=NOW(), acked_by=현재사용자 (멱등 — 이미 acked면 기존 값 반환)
         Redis Pub/Sub "/ws/alarms" 채널에 ack 이벤트 발행

POST /api/v1/process/ai-optimize
  Body:  { question: str, equipment_id: Optional[str], context: str = "process" }
  Response: { answer: str, suggestions: list[OptimizationSuggestion], session_id: str }
  Logic: Mock RAG 응답 (LangChain 실 연결은 Phase 9)
```

### IoT 파이프라인 (내부 엔드포인트)

```
POST /internal/iot/metrics
  Header: X-Gateway-Token: {GATEWAY_TOKEN env}
  Body:  { equipment_id, metric_type, value, unit, recorded_at }
  Logic:
    1. X-Gateway-Token 검증 (GATEWAY_TOKEN 환경변수와 비교) → 불일치 시 401
    2. 이상값 필터: value가 임계값의 3배 초과 → 데이터 드롭 + 경고 로그
    3. Redis Hash "equipment:latest:{equipment_id}" 업데이트 (TTL 5s)
    4. Redis Pub/Sub "equipment:{equipment_id}" 채널에 발행
    5. 임계값 비교 → 초과 시 alarm_service.create_alarm() 호출
    6. equipment_logs 배치 버퍼에 추가 (5초마다 일괄 INSERT)
    7. equipment.last_seen_at = recorded_at 업데이트
```

---

## Step 5: main.py 라우터 등록

```python
# backend/app/main.py 에 추가 (통합 단계에서 실제 수정)
from app.routers import process_records, equipment, alarms, process_dashboard, process_ai
from app.services.iot.poller import start_iot_poller

app.include_router(process_records.router, prefix="/api/v1/process-records", tags=["process-records"])
app.include_router(equipment.router,       prefix="/api/v1/equipment",       tags=["equipment"])
app.include_router(alarms.router,          prefix="/api/v1/alarms",          tags=["alarms"])
app.include_router(process_dashboard.router, prefix="/api/v1/process",       tags=["process"])
app.include_router(process_ai.router,      prefix="/api/v1/process",         tags=["process-ai"])

# WebSocket 라우터 (prefix 없이 루트 레벨)
app.include_router(equipment.ws_router)   # WS /ws/equipment/{equipment_id}

@app.on_event("startup")
async def startup_event():
    asyncio.create_task(start_iot_poller())   # 1초 IoT 폴링 루프 비블로킹 시작

# stub.py에서 제거:
# - GET  /process-records  (stub)
# - POST /process-records  (stub)
# - GET  /equipment        (stub)
```

---

## Step 6: MSW Mock 데이터 (mocks/data/process.json)

```json
{
  "equipment": [
    { "id": "eq-001", "code": "EQ-001", "name": "반응기 R-01", "line_id": "LINE-A", "type": "reactor",   "status": "running",     "is_offline": false, "last_seen_at": "2026-06-07T10:00:00Z", "latest_temperature": 85.3, "latest_pressure": 0.42, "latest_current": 32.1, "oee": 0.83, "oee_availability": 0.95, "oee_performance": 0.91, "oee_quality": 0.96, "oee_target_set": true },
    { "id": "eq-002", "code": "EQ-002", "name": "교반기 A-01", "line_id": "LINE-A", "type": "agitator",  "status": "running",     "is_offline": false, "last_seen_at": "2026-06-07T10:00:00Z", "latest_temperature": 72.1, "latest_pressure": 0.31, "latest_current": 18.5, "oee": 0.79, "oee_availability": 0.88, "oee_performance": 0.94, "oee_quality": 0.96, "oee_target_set": true },
    { "id": "eq-003", "code": "EQ-003", "name": "건조기 D-01", "line_id": "LINE-A", "type": "dryer",     "status": "fault",       "is_offline": false, "last_seen_at": "2026-06-07T09:55:00Z", "latest_temperature": 142.8,"latest_pressure": 0.08, "latest_current": 45.2, "oee": 0.0,  "oee_availability": 0.0,  "oee_performance": 0.0,  "oee_quality": 0.0,  "oee_target_set": true },
    { "id": "eq-004", "code": "EQ-004", "name": "선반 L-01",   "line_id": "LINE-A", "type": "lathe",     "status": "maintenance", "is_offline": false, "last_seen_at": "2026-06-07T09:30:00Z", "latest_temperature": 28.5, "latest_pressure": null,  "latest_current": 0.0,  "oee": null, "oee_availability": null, "oee_performance": null, "oee_quality": null, "oee_target_set": false },
    { "id": "eq-005", "code": "EQ-005", "name": "반응기 R-02", "line_id": "LINE-B", "type": "reactor",   "status": "running",     "is_offline": false, "last_seen_at": "2026-06-07T10:00:00Z", "latest_temperature": 78.6, "latest_pressure": 0.38, "latest_current": 29.4, "oee": 0.91, "oee_availability": 0.98, "oee_performance": 0.95, "oee_quality": 0.98, "oee_target_set": true },
    { "id": "eq-006", "code": "EQ-006", "name": "교반기 A-02", "line_id": "LINE-B", "type": "agitator",  "status": "stopped",     "is_offline": false, "last_seen_at": "2026-06-07T09:50:00Z", "latest_temperature": 25.0, "latest_pressure": 0.0,  "latest_current": 0.0,  "oee": 0.0,  "oee_availability": 0.72, "oee_performance": 0.0,  "oee_quality": 1.0,  "oee_target_set": true },
    { "id": "eq-007", "code": "EQ-007", "name": "용접기 W-01", "line_id": "LINE-B", "type": "welder",    "status": "running",     "is_offline": false, "last_seen_at": "2026-06-07T10:00:00Z", "latest_temperature": 55.2, "latest_pressure": null,  "latest_current": 220.5,"oee": 0.87, "oee_availability": 0.93, "oee_performance": 0.96, "oee_quality": 0.97, "oee_target_set": true },
    { "id": "eq-008", "code": "EQ-008", "name": "컴프레서 C-01","line_id": "LINE-B","type": "compressor","status": "running",     "is_offline": false, "last_seen_at": "2026-06-07T10:00:00Z", "latest_temperature": 62.4, "latest_pressure": 0.75, "latest_current": 38.9, "oee": 0.88, "oee_availability": 0.96, "oee_performance": 0.93, "oee_quality": 0.98, "oee_target_set": true }
  ],
  "metrics": {
    "eq-001": {
      "temperature": [
        { "recorded_at": "2026-06-07T09:00:00Z", "value": 82.1 },
        { "recorded_at": "2026-06-07T09:15:00Z", "value": 83.5 },
        { "recorded_at": "2026-06-07T09:30:00Z", "value": 84.2 },
        { "recorded_at": "2026-06-07T09:45:00Z", "value": 85.3 },
        { "recorded_at": "2026-06-07T10:00:00Z", "value": 85.3 }
      ],
      "pressure": [
        { "recorded_at": "2026-06-07T09:00:00Z", "value": 0.38 },
        { "recorded_at": "2026-06-07T09:15:00Z", "value": 0.40 },
        { "recorded_at": "2026-06-07T09:30:00Z", "value": 0.41 },
        { "recorded_at": "2026-06-07T09:45:00Z", "value": 0.42 },
        { "recorded_at": "2026-06-07T10:00:00Z", "value": 0.42 }
      ]
    }
  },
  "alarms": [
    { "id": "alm-001", "equipment_id": "eq-003", "equipment_name": "건조기 D-01", "alarm_type": "over_temp",     "severity": "critical", "message": "온도 임계값 초과: 142.8°C (임계값: 130°C)", "triggered_at": "2026-06-07T09:55:00Z", "acked_at": null,                   "acked_by_name": null,     "is_acked": false },
    { "id": "alm-002", "equipment_id": "eq-003", "equipment_name": "건조기 D-01", "alarm_type": "fault",         "severity": "critical", "message": "설비 고장 감지 — 즉시 점검 필요",               "triggered_at": "2026-06-07T09:55:10Z","acked_at": null,                   "acked_by_name": null,     "is_acked": false },
    { "id": "alm-003", "equipment_id": "eq-001", "equipment_name": "반응기 R-01", "alarm_type": "over_pressure",  "severity": "warning",  "message": "압력 경고 범위: 0.42MPa (경고값: 0.40MPa)",    "triggered_at": "2026-06-07T09:45:00Z","acked_at": "2026-06-07T09:48:00Z", "acked_by_name": "운전원김", "is_acked": true  },
    { "id": "alm-004", "equipment_id": "eq-002", "equipment_name": "교반기 A-01", "alarm_type": "over_current",   "severity": "warning",  "message": "전류 경고 범위: 18.5A (경고값: 18.0A)",        "triggered_at": "2026-06-07T08:30:00Z","acked_at": "2026-06-07T08:35:00Z", "acked_by_name": "운전원이", "is_acked": true  }
  ],
  "processRecords": [
    { "id": "pr-001", "lot_id": "LOT-202606-STL-001", "process_code": "PROC-CUT",  "line_id": "LINE-A", "equipment_name": "선반 L-01",   "operator_name": "작업자박", "qty_total": 50,  "qty_defect": 1,  "defect_rate": 2.0,  "status": "completed",   "started_at": "2026-06-07T08:00:00Z", "ended_at": "2026-06-07T09:30:00Z" },
    { "id": "pr-002", "lot_id": "LOT-202606-STL-001", "process_code": "PROC-WELD", "line_id": "LINE-B", "equipment_name": "용접기 W-01",  "operator_name": "작업자최", "qty_total": 48,  "qty_defect": 2,  "defect_rate": 4.2,  "status": "completed",   "started_at": "2026-06-07T09:30:00Z", "ended_at": "2026-06-07T11:00:00Z" },
    { "id": "pr-003", "lot_id": "LOT-202606-STL-002", "process_code": "PROC-CUT",  "line_id": "LINE-A", "equipment_name": "선반 L-01",   "operator_name": "작업자박", "qty_total": 30,  "qty_defect": 3,  "defect_rate": 10.0, "status": "completed",   "started_at": "2026-06-06T08:00:00Z", "ended_at": "2026-06-06T09:00:00Z" },
    { "id": "pr-004", "lot_id": "LOT-202606-STL-003", "process_code": "PROC-WELD", "line_id": "LINE-B", "equipment_name": "용접기 W-01",  "operator_name": "작업자최", "qty_total": 20,  "qty_defect": 0,  "defect_rate": 0.0,  "status": "in_progress", "started_at": "2026-06-07T10:00:00Z", "ended_at": null },
    { "id": "pr-005", "lot_id": "LOT-202606-STL-004", "process_code": "PROC-COAT", "line_id": "LINE-A", "equipment_name": null,           "operator_name": "작업자정", "qty_total": 15,  "qty_defect": 0,  "defect_rate": 0.0,  "status": "in_progress", "started_at": "2026-06-07T10:30:00Z", "ended_at": null }
  ],
  "summary": [
    { "process_code": "PROC-CUT",  "total_qty": 80,  "defect_qty": 4,  "defect_rate": 5.0,  "completed_count": 2, "in_progress_count": 0 },
    { "process_code": "PROC-WELD", "total_qty": 68,  "defect_qty": 2,  "defect_rate": 2.9,  "completed_count": 1, "in_progress_count": 1 },
    { "process_code": "PROC-COAT", "total_qty": 15,  "defect_qty": 0,  "defect_rate": 0.0,  "completed_count": 0, "in_progress_count": 1 }
  ],
  "dashboard": {
    "utilization_rate": 62.5,
    "progress_rate": 78.3,
    "active_equipment": 5
  }
}
```

---

## Step 7: MSW 핸들러 (mocks/handlers/process.ts)

```typescript
import { http, HttpResponse } from 'msw'
import data from '../data/process.json'

const BASE = 'http://localhost:8000/api/v1'

export const processHandlers = [

  // GET /process-records/summary — 고정 경로 먼저
  http.get(`${BASE}/process-records/summary`, ({ request }) => {
    return HttpResponse.json(data.summary)
  }),

  // GET /process-records
  http.get(`${BASE}/process-records`, ({ request }) => {
    const url = new URL(request.url)
    const status       = url.searchParams.get('status')
    const processCode  = url.searchParams.get('process_code')
    const lotId        = url.searchParams.get('lot_id')
    let items = [...data.processRecords]
    if (status)      items = items.filter(r => r.status === status)
    if (processCode) items = items.filter(r => r.process_code === processCode)
    if (lotId)       items = items.filter(r => r.lot_id.includes(lotId))
    return HttpResponse.json({ items, next_cursor: null, total: items.length })
  }),

  // POST /process-records
  http.post(`${BASE}/process-records`, async ({ request }) => {
    const body = await request.json() as any
    // 멱등성 체크 Mock
    if (body.client_request_id === 'duplicate-test') {
      return HttpResponse.json({ detail: '중복 요청입니다 (client_request_id 24h 내 중복)' }, { status: 409 })
    }
    const defect_rate = body.qty_total > 0 ? (body.qty_defect / body.qty_total) * 100 : 0
    const result: any = {
      id: `pr-${Date.now()}`,
      ...body,
      defect_rate,
      equipment_name: null,
      operator_name: '현재사용자',
      status: 'in_progress',
      started_at: new Date().toISOString(),
      ended_at: null,
    }
    if (defect_rate > 5.0) {
      result.warning = `불량률 ${defect_rate.toFixed(1)}% 초과 (기준: 5%)`
    }
    return HttpResponse.json(result, { status: 201 })
  }),

  // GET /equipment
  http.get(`${BASE}/equipment`, ({ request }) => {
    const url = new URL(request.url)
    const lineId = url.searchParams.get('line_id')
    let items = [...data.equipment]
    if (lineId) items = items.filter(e => e.line_id === lineId)
    return HttpResponse.json(items)
  }),

  // GET /equipment/:id
  http.get(`${BASE}/equipment/:id`, ({ params }) => {
    const eq = data.equipment.find(e => e.id === params.id)
    return eq ? HttpResponse.json(eq) : new HttpResponse(null, { status: 404 })
  }),

  // GET /equipment/:id/metrics
  http.get(`${BASE}/equipment/:id/metrics`, ({ params, request }) => {
    const url = new URL(request.url)
    const metricType = url.searchParams.get('metric_type') ?? 'temperature'
    const eqMetrics  = (data.metrics as any)[params.id as string]
    const points     = eqMetrics?.[metricType] ?? []
    return HttpResponse.json({
      equipment_id: params.id,
      metric_type: metricType,
      unit: metricType === 'temperature' ? '°C' : metricType === 'pressure' ? 'MPa' : 'A',
      points,
    })
  }),

  // GET /equipment/:id/events
  http.get(`${BASE}/equipment/:id/events`, ({ params }) => {
    // Mock 이벤트 이력 (정적 데이터)
    return HttpResponse.json([
      { event_type: 'status_change', payload: { from: 'stopped', to: 'running' }, occurred_at: '2026-06-07T08:00:00Z' },
      { event_type: 'alarm',         payload: { alarm_type: 'over_temp', value: 142.8 }, occurred_at: '2026-06-07T09:55:00Z' },
    ])
  }),

  // PATCH /equipment/:id/thresholds
  http.patch(`${BASE}/equipment/:id/thresholds`, async ({ params, request }) => {
    const body = await request.json() as any
    return HttpResponse.json({ message: '임계값 업데이트 완료', equipment_id: params.id, ...body })
  }),

  // GET /alarms
  http.get(`${BASE}/alarms`, ({ request }) => {
    const url = new URL(request.url)
    const severity   = url.searchParams.get('severity')
    const isAckedStr = url.searchParams.get('is_acked')
    let items = [...data.alarms]
    if (severity)            items = items.filter(a => a.severity === severity)
    if (isAckedStr !== null) items = items.filter(a => a.is_acked === (isAckedStr === 'true'))
    return HttpResponse.json(items)
  }),

  // PATCH /alarms/:id/ack
  http.patch(`${BASE}/alarms/:id/ack`, ({ params }) => {
    const alarm = data.alarms.find(a => a.id === params.id)
    if (!alarm) return new HttpResponse(null, { status: 404 })
    const now = new Date().toISOString()
    return HttpResponse.json({
      id: params.id,
      acked_at: alarm.acked_at ?? now,
      acked_by_name: alarm.acked_by_name ?? '현재사용자',
    })
  }),

  // GET /process/dashboard
  http.get(`${BASE}/process/dashboard`, () => {
    return HttpResponse.json(data.dashboard)
  }),

  // POST /process/ai-optimize
  http.post(`${BASE}/process/ai-optimize`, async ({ request }) => {
    const body = await request.json() as any
    const question = body.question ?? ''
    const suggestions = [
      { parameter: '반응 온도', current_value: '85°C', suggested_value: '82°C', reason: '에너지 효율 8% 개선 예상', confidence: 0.87 },
      { parameter: '교반 속도', current_value: '120rpm', suggested_value: '110rpm', reason: '마모율 감소, 유지보수 주기 연장', confidence: 0.79 },
    ]
    return HttpResponse.json({
      answer: `공정 최적화 분석 결과: ${question.includes('온도') ? '온도 2~3°C 낮추면 에너지 절감 및 제품 품질 향상이 예상됩니다.' : '현재 공정 파라미터 조정으로 전체 OEE를 약 5% 개선할 수 있습니다.'}`,
      suggestions,
      session_id: body.session_id ?? `session-${Date.now()}`,
    })
  }),
]
```

---

## Step 8: 서비스 레이어 (lib/api/endpoints/process.ts)

```typescript
import { apiClient } from '../client'

export const processApi = {
  // 공정실적
  listRecords: (params?: {
    cursor?: string; page_size?: number;
    process_code?: string; lot_id?: string; status?: string;
    date_from?: string; date_to?: string; line_id?: string
  }) => apiClient.get('/process-records', { params }),

  createRecord: (body: {
    lot_id: string; process_code: string; line_id?: string;
    equipment_id?: string; qty_total: number; qty_defect?: number;
    client_request_id?: string
  }) => apiClient.post('/process-records', body),

  getSummary: (params?: { date_from?: string; date_to?: string; line_id?: string }) =>
    apiClient.get('/process-records/summary', { params }),

  // 설비
  listEquipment:      (params?: { line_id?: string }) => apiClient.get('/equipment', { params }),
  getEquipment:       (id: string) => apiClient.get(`/equipment/${id}`),
  getMetrics:         (id: string, params: { metric_type: string; hours?: number }) =>
    apiClient.get(`/equipment/${id}/metrics`, { params }),
  getEvents:          (id: string, params?: { limit?: number }) =>
    apiClient.get(`/equipment/${id}/events`, { params }),
  updateThresholds:   (id: string, body: object) => apiClient.patch(`/equipment/${id}/thresholds`, body),

  // 알람
  listAlarms: (params?: { severity?: string; is_acked?: boolean; equipment_id?: string }) =>
    apiClient.get('/alarms', { params }),
  ackAlarm:   (alarmId: string) => apiClient.patch(`/alarms/${alarmId}/ack`),

  // 대시보드 / AI
  getDashboard: () => apiClient.get('/process/dashboard'),
  aiOptimize:   (body: { question: string; equipment_id?: string; session_id?: string }) =>
    apiClient.post('/process/ai-optimize', body),
}

// WebSocket 연결 헬퍼
export function createEquipmentWebSocket(
  equipmentId: string,
  onMessage: (data: object) => void,
  onError?: () => void
): WebSocket {
  const ws = new WebSocket(`ws://localhost:8000/ws/equipment/${equipmentId}`)
  ws.onmessage = (e) => onMessage(JSON.parse(e.data))
  ws.onerror   = () => onError?.()
  return ws
}
```

---

## Step 9: EquipmentCard 컴포넌트

```tsx
// 경로: components/mes/process/EquipmentCard.tsx

interface EquipmentCardProps {
  equipment: EquipmentOut
  onClick?: () => void       // 클릭 시 상세 모달 또는 페이지 이동
  compact?: boolean          // 그리드 컴팩트 모드
}

// 렌더링:
// <Card clickable border-color={statusBorderColor}>
//   <Header>
//     [설비코드 bold] [StatusBadge(status)]
//     {equipment.is_offline && <Badge variant="red">오프라인</Badge>}
//     설비명 / 라인 / 타입
//
//   <Body — SensorGauge × 최대 3개>
//     temperature  있으면 → SensorGauge(type=temperature)
//     pressure     있으면 → SensorGauge(type=pressure)
//     current      있으면 → SensorGauge(type=current)
//
//   <Footer>
//     OEE: {oee ? `${(oee*100).toFixed(1)}%` : '-'}
//     {!oee_target_set && <span class="text-gray-400 text-xs">목표 미등록</span>}
//
// statusBorderColor 매핑:
//   running     → border-green-400
//   stopped     → border-gray-300
//   fault       → border-red-500 (pulse animation)
//   maintenance → border-yellow-400
//   offline     → border-gray-200 opacity-60
```

---

## Step 10: SensorGauge 컴포넌트

```tsx
// 경로: components/mes/process/SensorGauge.tsx

type MetricType = 'temperature' | 'pressure' | 'current'

interface SensorGaugeProps {
  type: MetricType
  value: number | null | undefined
  thresholds?: {
    warn_max?: number
    crit_max?: number
  }
  compact?: boolean
}

// 메트릭별 설정:
const METRIC_CONFIG = {
  temperature: { label: '온도', unit: '°C', icon: ThermometerIcon, normalMax: 100 },
  pressure:    { label: '압력', unit: 'MPa', icon: GaugeIcon,       normalMax: 0.6  },
  current:     { label: '전류', unit: 'A',   icon: ZapIcon,          normalMax: 50   },
}

// 값 색상 결정:
//   value >= crit_max  → text-red-600 bg-red-50 (임계값 초과)
//   value >= warn_max  → text-yellow-600 bg-yellow-50 (경고값 초과)
//   else               → text-green-600 bg-green-50 (정상)
//   value === null     → text-gray-400 "-"
//
// 렌더링 (compact=false):
//   [아이콘] 레이블
//   큰 숫자 + 단위
//   progress bar (value / normalMax, 색상 동일)
//
// 렌더링 (compact=true):
//   [아이콘] 레이블: 값 단위 (1줄)
```

---

## Step 11: AlarmList 컴포넌트

```tsx
// 경로: components/mes/process/AlarmList.tsx

interface AlarmListProps {
  alarms: AlarmOut[]
  onAck: (alarmId: string) => void
  loading?: boolean
  maxItems?: number          // 기본 5, 초과 시 "더보기" 표시
}

// 렌더링:
// <Card title={`활성 알람 (${unackedCount}건)`}>
//   {alarms.length === 0 && <EmptyState message="활성 알람 없음" icon={CheckCircleIcon} />}
//
//   알람 목록 (unacked 먼저, triggered_at DESC):
//   각 알람 행:
//     severity=critical → bg-red-50 왼쪽 border-l-4 border-red-500
//     severity=warning  → bg-yellow-50 왼쪽 border-l-4 border-yellow-400
//
//     <Left>
//       [severity 배지: CRITICAL / WARNING]
//       [alarm_type 아이콘: ThermometerIcon / GaugeIcon / ZapIcon / AlertTriangleIcon]
//       설비명 — 알람 메시지 (1줄 truncate)
//       triggered_at (상대 시간: "3분 전")
//
//     <Right>
//       is_acked=false → [확인] 버튼 (onClick → onAck(alarm.id))
//       is_acked=true  → "확인됨 by {acked_by_name}" 텍스트 (회색)
//
//   maxItems 초과 시:
//     [+ {초과건수}건 더보기] 버튼 → 전체 알람 목록 페이지로 이동
```

---

## Step 12: OEECard 컴포넌트

```tsx
// 경로: components/mes/process/OEECard.tsx

interface OEECardProps {
  equipment?: EquipmentOut | null    // 단일 설비 모드
  summary?: {                        // 라인 집계 모드
    oee: number
    availability: number
    performance: number
    quality: number
    equipment_count: number
  }
  period?: string                    // 표시용 기간 레이블
}

// 렌더링:
// <Card title="OEE 분석">
//   {!oee_target_set && <AlertBanner type="info" message="생산 목표 미등록 — M7 기준정보관리에서 등록하세요" />}
//
//   <Header>
//     OEE 종합: [큰 숫자 {oee*100:.1f}%] + 색상
//       oee >= 0.85 → green  / oee >= 0.60 → yellow  / oee < 0.60 → red
//
//   <Grid cols-3 (3분할)>
//     가용률 (A):
//       원형 게이지 또는 숫자
//       {availability*100:.1f}%
//       레이블: "가용률" + 설명: "계획 대비 실제 가동 시간"
//
//     성능률 (P):
//       {performance*100:.1f}%
//       레이블: "성능률" + 설명: "이론 사이클 대비 실제 생산속도"
//
//     품질률 (Q):
//       {quality*100:.1f}%
//       레이블: "품질률" + 설명: "양품수 / 전체 생산수"
//
//   <Footer>
//     OEE = A × P × Q = {a:.2f} × {p:.2f} × {q:.2f} = {oee:.3f}
//     기간: {period}
```

---

## Step 13: ProcessRecordForm 컴포넌트

```tsx
// 경로: components/mes/process/ProcessRecordForm.tsx

interface ProcessRecordFormProps {
  open: boolean
  onClose: () => void
  onSave:  (data: ProcessRecordCreate) => void
  loading?: boolean
}

// MESModal 래핑
// 필드:
//   - LOT 번호 Input (필수, M2 LOT-YYYYMM-XXX 패턴 입력)
//     입력 후 blur → LOT 유효성 표시 (체크 또는 "미등록 LOT" 경고)
//   - 공정 코드 Select (필수)
//     옵션: PROC-CUT(절단) / PROC-WELD(용접) / PROC-COAT(도장) / PROC-LATHE(선반) / PROC-ASSY(조립)
//   - 라인 Select (LINE-A / LINE-B, optional)
//   - 설비 Select (line_id 선택 시 해당 라인 설비 필터, optional)
//   - 총 생산수량 NumberInput (필수, > 0)
//   - 불량수량 NumberInput (기본 0, 0 ~ qty_total)
//   - 불량률 자동 계산 표시: "{defect_rate:.1f}%" (실시간)
//     defect_rate > 5.0 → 주황 텍스트 "⚠ 불량률 기준(5%) 초과"
//
// client_request_id: crypto.randomUUID() 자동 생성 (중복 제출 방지)
//
// 저장 검증:
//   - lot_id, process_code, qty_total 필수
//   - qty_defect <= qty_total
//
// 저장 시:
//   processApi.createRecord(body)
//   성공(201) → 토스트 알림 + onSave 콜백
//   실패(409) → AlertBanner "중복 요청" (멱등성)
```

---

## Step 14: 페이지 구현 상세

### `/process/data-monitoring` (실시간 공정 모니터링)

```
PageHeader (title: 공정 모니터링, actions: [+ 실적 등록] 버튼)

{unackedAlarms.length > 0 &&
  <AlertBanner type="critical" message={`${unackedAlarms.length}건의 이상 알람이 발생했습니다`} />}

<Grid cols-2>
  <Left>
    SummaryCard × 4:
      가동 중 (running 설비수) | 정지 (stopped) | 고장 (fault, 빨간색) | 보전 (maintenance)

  <Right>
    AlarmList
      alarms: unacked alarms (최대 5건)
      onAck → processApi.ackAlarm(id) → alarms 재조회

<Grid cols-4 (설비 그리드)>
  EquipmentCard × 8
    equipment: processApi.listEquipment() 결과
    WebSocket 실시간 업데이트 (아래 참조)
    onClick → selectedEquipmentId 업데이트

<Drawer (selectedEquipmentId 있을 때)>
  선택 설비 상세:
    OEECard (equipment 단일 모드)
    LineChart (MetricType SegmentControl: 온도/압력/전류)
      data: processApi.getMetrics(id, {metric_type, hours: 1}) 결과
    최근 이벤트 목록 (processApi.getEvents(id) 결과 3건)

실시간 업데이트 로직 (useEquipmentRealtime 커스텀 훅):
  1. WebSocket 연결 시도: createEquipmentWebSocket(equipmentId, onMessage)
  2. onError → 폴링 폴백: setInterval(5000ms) → processApi.listEquipment()
  3. WS 메시지 수신 → 해당 equipment 상태 업데이트 (Immer 패턴)
  4. 컴포넌트 언마운트 → ws.close() + clearInterval

ProcessRecordForm modal (open/close)
  저장 완료 → 토스트 표시

상태:
  equipment(EquipmentOut[])
  alarms(AlarmOut[])
  selectedEquipmentId(string|null)
  formOpen(boolean)
  wsConnected(boolean)
  pollingFallback(boolean)

데이터 흐름:
  마운트 → Promise.all([listEquipment(), listAlarms({is_acked: false})])
  [+ 실적 등록] → formOpen=true
  설비 그리드 1초 폴링 또는 WebSocket 갱신
```

### `/process/data-analysis` (공정 KPI 분석)

```
PageHeader (title: 공정 KPI 분석)

FilterBar:
  - 라인 Select (전체 / LINE-A / LINE-B)
  - 날짜 범위 DateRangePicker
  - 공정 코드 Select (전체 / PROC-CUT / PROC-WELD / ...)
  → 변경 시 listRecords(filters) + getSummary(filters) 재호출

<Grid cols-4>
  SummaryCard × 4:
    평균 OEE % | 평균 불량률 % | 가동 중 설비 수 | 오늘 완료 실적 건수

<Grid cols-2>
  <OEECard (라인 집계 모드)>
    summary: 필터 조건 집계 데이터
    period: 선택 기간 레이블

  <Card title="공정별 불량률">
    BarChart
      data: summary 배열
      xAxis: process_code
      series: defect_rate (orange, "불량률 %")
      referenceLine: y=5, label="기준 5%", stroke=red dashed

<Card title="설비별 OEE 비교">
  BarChart
    data: equipment 배열 (OEE 보유 설비)
    xAxis: equipment.name
    series[0]: oee_availability (blue, "가용률")
    series[1]: oee_performance  (green, "성능률")
    series[2]: oee_quality      (orange, "품질률")
    grouped bar

<Card title="공정실적 목록">
  DataTable
    columns: | LOT번호 | 공정코드 | 라인 | 설비 | 작업자 | 총수량 | 불량수 | 불량률 | 상태 | 시작일시 | 종료일시 |
    불량률 > 5% → 빨간 색상 표시
    data: processApi.listRecords(filters) 결과
    pagination: keyset 커서 기반 ("더 보기" 버튼 방식)
  [+ 실적 등록] 버튼 → ProcessRecordForm open

상태: records(ProcessRecordListOut), summary(ProcessSummaryOut[]), equipment(EquipmentOut[]), filters
```

### `/process/ai-agent` (AI 공정 최적화)

```
PageHeader (title: AI 공정 최적화 Agent)

<Grid cols-3>
  <Col span-2>
    AIChat 컴포넌트 (기존 재사용, R-M5-11):
      endpoint: '/process/ai-optimize'
      systemPrompt: "공정 파라미터·OEE·불량률 데이터를 분석하여 최적화 방안을 제안합니다."
      placeholder: "예: 반응기 R-01의 온도를 낮출 수 있나요? / OEE 개선 방법은?"
      suggestionChips:
        - "현재 가장 개선 효과가 큰 설비는?"
        - "불량률을 줄이는 공정 파라미터 조정은?"
        - "에너지 절감 방안을 제안해줘"
        - "LINE-A 전체 OEE를 높이려면?"

  <Col span-1>
    <Card title="최적화 제안" (AI 응답 후 표시)>
      OptimizationSuggestionCard × N:
        parameter: 파라미터명
        current_value → suggested_value (화살표)
        reason: 제안 사유
        confidence: ConfidenceBadge (신뢰도 %)

    <Card title="현재 공정 파라미터">
      SummaryCard × 3:
        평균 온도 (°C) | 평균 압력 (MPa) | 평균 전류 (A)
      (AI 제안값과 비교 → 제안값 강조 표시, R-M5-12)

상태:
  suggestions(OptimizationSuggestion[])   // AI 응답에서 추출
  currentParams({temperature, pressure, current})  // listEquipment 집계
  AIChat 내부 상태로 채팅 관리
```

---

## Step 15: browser.ts 핸들러 등록

```typescript
// frontend/src/mocks/browser.ts — 기존 핸들러 배열에 추가 (실제 수정은 통합 단계)
import { processHandlers } from './handlers/process'

export const worker = setupWorker(
  ...existingHandlers,
  ...processHandlers,    // 13개 핸들러 등록
)
```

---

## 주요 설계 결정 (Key Notes)

1. **PLCAdapterBase ABC 패턴**: `backend/app/services/iot/adapter_base.py`에 `PLCAdapterBase` ABC 인터페이스 정의 (`read_metrics() -> list[MetricReading]` 추상 메서드). `MockPLCAdapter`는 `pymodbus` 기반 Modbus TCP 시뮬레이션으로 8대 설비 센서값을 1초마다 생성. 실 PLC 연결 시 `RealPLCAdapter`만 추가 — 비즈니스 로직·Ingest Service 코드 변경 없음 (R-M5-10).

2. **WebSocket + 5초 폴링 폴백**: 프론트엔드 `useEquipmentRealtime` 훅에서 `WebSocket` 연결 시도 → `onerror` 발생 시 즉시 `setInterval(5000ms)` 폴링으로 전환. WS 연결이 복구되면 폴링 인터벌을 `clearInterval`로 정리. 사용자는 연결 상태에 관계없이 데이터를 수신 (R-M5-2). MSW 환경에서는 WebSocket 미지원이므로 Mock 개발 시 폴링 모드로 동작.

3. **IoT 1초 폴링 루프 격리**: `asyncio.create_task(start_iot_poller())`를 FastAPI `startup` 이벤트에서 실행 — 1초 폴링이 API 요청 처리 루프와 별개의 태스크로 격리. Ingest Service 내 배치 버퍼(5초)를 사용해 `equipment_logs` INSERT 부하를 분산. 단일 메트릭 수신 시 즉시 INSERT하지 않아 DB 연결 풀 소진 방지 (R-M5-9).

4. **Redis 계층형 캐시**: 설비 최신값은 `Redis Hash "equipment:latest:{id}"` TTL 5s (초고속 조회, R-M5-8). 공정실적 요약은 `"process:summary:{params}"` TTL 60s. 임계값은 `"threshold:{equipment_id}"` TTL 무제한 (PATCH 시 `DEL` 명령으로 즉시 무효화, R-M5-15). `GET /equipment` 전체 목록은 8개 Hash를 Redis Pipeline으로 병렬 조회 → 응답 100ms 이내 보장.

5. **`client_request_id` 24h 멱등성**: `POST /process-records`에서 `process_records.client_request_id` 컬럼(UNIQUE 제약)으로 DB 레벨 중복 차단. `psycopg2.errors.UniqueViolation` 예외를 잡아 HTTP 409 반환. 24시간 이후 자동 만료를 위해 별도 만료 테이블(`idempotency_keys`) 대신 `started_at`과 `client_request_id`의 복합 파티션 정리 정책을 2차에서 도입 (R-M5-7).

6. **equipment_logs 월별 파티셔닝**: `recorded_at` 컬럼을 파티션 키로 PostgreSQL 16 선언적 파티셔닝 적용. TimescaleDB 없이 기존 인프라로 시계열 데이터를 관리 — 월별 파티션 테이블 자동 생성 스크립트를 Alembic 마이그레이션에 포함. `(equipment_id, metric_type, recorded_at DESC)` 복합 인덱스로 시계열 조회 최적화 (Plan 5.2 결정).

7. **OEE 계산 로직 분리**: `equipment_service.calculate_oee(equipment_id, period)` 함수를 독립 서비스로 구현. 가용률(A) = 실제 가동시간 / 계획 가동시간, 성능률(P) = 이론 생산수 / 실제 생산수, 품질률(Q) = 양품수 / 전체 생산수. `production_targets` 테이블 미등록 시 `oee_target_set=False` 반환 → 프론트엔드에서 "목표 미등록" 상태 표시 (R-M5-13). OEE 목표값 관리 UI는 M7 기준정보관리에서 담당.
