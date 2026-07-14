# Plan: m5-공정관리
> KD Global Tec MES — M5 공정관리 완전 구현 (IoT/PLC 실시간 데이터 수집 · 이상감지 · AI 최적화)
> 작성일: 2026-06-07 | 레벨: Dynamic | 기반 문서: m5-iot-integration.plan.md

---

## 1. 목표 (Goal)

현재 **WARN 58점** 상태인 M5 공정관리를 **PASS ≥ 90점**으로 끌어올린다.

- IoT/PLC 실시간 공정 데이터 수집 파이프라인(Modbus TCP → Mock Simulator → WebSocket)을 완전 구현한다.
- 이상감지 알림, 공정 KPI 분석, AI 공정 최적화 제안 기능을 Frontend + Backend 전 레이어에서 실 동작하도록 완성한다.
- 기존 `stub.py`의 M5 관련 스텁 3개(`/process-records` GET·POST, `/equipment` GET)를 실 라우터로 교체한다.
- 3개 핵심 페이지(`data-monitoring`, `data-analysis`, `ai-agent`)를 placeholder 에서 완전 구현 페이지로 전환한다.

---

## 2. 현재 상태 (GAP)

| 항목 | 현황 | 문제 |
|------|------|------|
| `/process/data-monitoring` | placeholder | 실시간 IoT 지표 패널·설비 상태 그리드 없음 |
| `/process/data-analysis` | placeholder | 공정 KPI 차트·OEE 분석 뷰 없음 |
| `/process/ai-agent` | placeholder | AI 공정 최적화 채팅 UI 없음 |
| Backend `GET /process-records` | stub.py 스텁 | 실 CRUD 전무 |
| Backend `POST /process-records` | stub.py 스텁 | 실 CRUD 전무 |
| Backend `GET /equipment` | stub.py 스텁 | 실 CRUD 전무 |
| IoT 파이프라인 | 미존재 | PLC Mock Simulator·Adapter 인터페이스·Ingest API 없음 |
| WebSocket | 미존재 | 실시간 설비 메트릭 스트리밍 없음 |
| 알람 API | 미존재 | 이상감지·ack 처리 없음 |
| DB 스키마 | 미존재 | `process_records`, `process_alarms`, `equipment_logs` 테이블 없음 |

**점수 58점 → 90점 달성을 위한 핵심 갭**: 3개 페이지 완전 구현 + IoT 수집 파이프라인 + 실시간 WebSocket + 알람 연동

---

## 3. 범위 (Scope)

### 3.1 Frontend — 3개 페이지

| 라우트 | 구현 내용 | 상태 |
|--------|----------|------|
| `/process/data-monitoring` | 실시간 설비 그리드(8대) + 센서 게이지(온도·압력·전류·가동상태) + 알람 배너 + WebSocket 연결 | **신규** |
| `/process/data-analysis` | 공정 KPI 대시보드(OEE·불량률·가동률) + 시계열 LineChart + 공정실적 DataTable + 기간 필터 | **신규** |
| `/process/ai-agent` | AI 공정 최적화 채팅(기존 AIChat 활용) + 최적화 제안 카드 + 공정 파라미터 요약 패널 | **신규** |

### 3.2 Frontend — 신규 컴포넌트

| 컴포넌트 | 경로 | 기능 |
|----------|------|------|
| `EquipmentCard` | `components/mes/process/EquipmentCard.tsx` | 설비 1대 상태 카드 (센서값·OEE·가동상태 색상 표시) |
| `SensorGauge` | `components/mes/process/SensorGauge.tsx` | 온도/압력/전류 게이지 (임계값 초과 시 빨간색) |
| `AlarmList` | `components/mes/process/AlarmList.tsx` | 이상감지 알람 목록 + ack 버튼 |
| `OEECard` | `components/mes/process/OEECard.tsx` | OEE 가용률·성능률·품질률 3분할 카드 |
| `ProcessRecordForm` | `components/mes/process/ProcessRecordForm.tsx` | 공정실적 등록 모달 폼 (LOT·공정·수량·불량수) |

### 3.3 재사용 컴포넌트 (기존)

`LineChart`, `BarChart`, `DataTable`, `FilterBar`, `SummaryCard`, `StatusBadge`, `AIChat`, `MESModal`, `PageHeader`, `AlertBanner`, `SegmentControl`

### 3.4 Backend — 실 API 구현

| 엔드포인트 | 메서드 | 기능 |
|------------|--------|------|
| `/api/v1/process-records` | GET | 공정실적 목록 (날짜·공정·작업자·LOT·상태 필터, keyset 페이지네이션) |
| `/api/v1/process-records` | POST | 공정실적 등록 (LOT 검증, 멱등성 키, 불량률 계산) |
| `/api/v1/process-records/summary` | GET | 공정별 목표 대비 실적 집계 (Redis 60s 캐시) |
| `/api/v1/equipment` | GET | 설비 8대 최신 상태 목록 (Redis 5s 캐시) |
| `/api/v1/equipment/{id}` | GET | 설비 단건 상세 + OEE |
| `/api/v1/equipment/{id}/metrics` | GET | 시계열 센서 추세 (TSTZRANGE + 파티션, 최대 1440 포인트) |
| `/api/v1/equipment/{id}/events` | GET | 설비 이력 이벤트 (MongoDB) |
| `/api/v1/alarms` | GET | 알람 목록 (severity·ack·설비·기간 필터) |
| `/api/v1/alarms/{alarm_id}/ack` | PATCH | 알람 확인 처리 (멱등) |
| `/api/v1/process/dashboard` | GET | 가공 진척률 + 설비 가동률 집계 (M1 대시보드 연동) |
| `/api/v1/process/ai-optimize` | POST | AI 공정 최적화 제안 (LangChain RAG) |
| `/internal/iot/metrics` | POST | IoT Ingest (Gateway 토큰 인증, 이상값 필터, Redis Pub/Sub, PostgreSQL 배치) |
| `WS /ws/equipment/{equipment_id}` | WebSocket | 실시간 센서 메트릭 스트리밍 (Redis Pub/Sub → 클라이언트) |

### 3.5 DB 스키마

| 테이블/컬렉션 | 타입 | 핵심 컬럼 |
|--------------|------|----------|
| `process_records` | PostgreSQL | id, lot_id, process_code, line_id, operator_id, qty_total, qty_defect, defect_rate, status, client_request_id, started_at, ended_at |
| `process_alarms` | PostgreSQL | id, equipment_id, alarm_type, severity, message, triggered_at, acked_at, acked_by |
| `equipment_logs` | PostgreSQL | id, equipment_id, metric_type, value, unit, recorded_at (파티션 키) |
| `equipment` | PostgreSQL | id, code, name, line_id, type, status, last_seen_at |
| `equipment_thresholds` | PostgreSQL | equipment_id, metric_type, warn_min, warn_max, crit_min, crit_max |
| `equipment_events` | MongoDB | equipment_id, event_type, payload, occurred_at |

### Out of Scope
- 실 PLC 장비 연결 (Simulator Adapter만 구현, 교체 인터페이스 보장)
- TimescaleDB 도입 (기존 PostgreSQL + 파티셔닝 대체)
- 5.3 작업조건/WPS-PQR 관리 (M5 2차)
- SMS 알람 외부 연동 (M6 알림 모듈)
- POP 화면 오프라인 큐 IndexedDB (Phase 8)
- OEE 목표값 관리 UI (M7 기준정보관리)

---

## 4. 요구사항 (Requirements)

| ID | 요구사항 | MoSCoW |
|----|---------|--------|
| R-M5-1 | `/process/data-monitoring` 페이지에서 8대 설비의 실시간 센서값(온도·압력·전류·가동상태)을 1초 갱신으로 표시한다 | Must |
| R-M5-2 | WebSocket(`WS /ws/equipment/{id}`) 연결로 실시간 메트릭을 수신하고, 연결 불가 시 5초 폴링으로 자동 폴백한다 | Must |
| R-M5-3 | 임계값 초과 시 `AlertBanner` + `AlarmList` 컴포넌트로 알람을 즉시 표시하고, ack 버튼으로 확인 처리한다 | Must |
| R-M5-4 | `EquipmentCard`에서 설비별 가동상태(가동/정지/고장/보전)를 `StatusBadge` 색상으로 구분 표시한다 | Must |
| R-M5-5 | `/process/data-analysis` 페이지에서 공정별 OEE(가용률·성능률·품질률)를 `OEECard` + `LineChart`로 시각화한다 | Must |
| R-M5-6 | 공정실적 `DataTable`에서 날짜·공정·작업자·LOT·상태 필터와 keyset 페이지네이션을 지원한다 | Must |
| R-M5-7 | `POST /api/v1/process-records`가 LOT 존재 검증, `client_request_id` 24h 멱등성 차단, 불량률 5% 초과 시 warning을 처리한다 | Must |
| R-M5-8 | `GET /api/v1/equipment`가 Redis 캐시(TTL 5s)에서 최신 센서값을 반환하고, 60초 미수신 설비를 `offline` 처리한다 | Must |
| R-M5-9 | IoT Ingest(`POST /internal/iot/metrics`)가 X-Gateway-Token 인증, 이상값 필터, 임계값 비교 후 Redis Pub/Sub에 발행하고 PostgreSQL에 배치 적재한다 | Must |
| R-M5-10 | Modbus TCP Mock Simulator가 8대 설비의 센서값을 1초 폴링으로 생성하고 `PLCAdapterBase` 인터페이스를 통해 Ingest API로 전달한다 | Must |
| R-M5-11 | `/process/ai-agent` 페이지에서 기존 `AIChat` 컴포넌트를 재사용하여 AI 공정 최적화 자연어 질의를 처리한다 | Must |
| R-M5-12 | AI 최적화 제안 결과를 카드 형태로 렌더링하고, 제안된 파라미터 변경값을 공정 파라미터 요약 패널에 강조 표시한다 | Should |
| R-M5-13 | 설비별 OEE를 `GET /api/v1/equipment/{id}` 응답에 포함하고(A × P × Q 계산), `production_targets` 미등록 시 `TARGET_NOT_SET` 플래그를 반환한다 | Should |
| R-M5-14 | MongoDB `equipment_events` 컬렉션에 가동/정지/고장/보전 이벤트를 저장하고 `GET /api/v1/equipment/{id}/events`로 이력을 조회한다 | Should |
| R-M5-15 | `PATCH /api/v1/equipment/{id}/thresholds`로 임계값을 운영 중 변경하고 Redis 캐시를 즉시 무효화한다 | Could |

---

## 5. 기술 결정 (Technical Decisions)

| 결정 | 내용 | 이유 |
|------|------|------|
| PLC 인터페이스 | `PLCAdapterBase` ABC + `MockPLCAdapter` (pymodbus 3.x) | 실 PLC 연결 시 Adapter만 교체, 비즈니스 로직 불변 |
| 시계열 저장 | PostgreSQL 16 TSTZRANGE + `recorded_at` 기준 파티셔닝 | TimescaleDB 없이 기존 인프라 재사용 |
| 실시간 스트리밍 | FastAPI WebSocket + Redis Pub/Sub (`equipment:{id}` 채널) | 낮은 지연 + 멀티 클라이언트 브로드캐스트 |
| IoT 폴링 루프 | `asyncio.create_task` 분리 (FastAPI 이벤트 루프 비블로킹) | 1초 폴링이 API 응답에 영향 없도록 격리 |
| 설비 최신값 캐시 | Redis Hash `equipment:latest:{id}` TTL 5s | `GET /equipment` 응답 < 100ms 보장 |
| 알람 동기화 | 알람 생성·ack 시 `/ws/alarms` 채널 재사용 (기존 WebSocket 인프라) | 신규 채널 추가 없이 일관성 유지 |
| AI 최적화 | 기존 `/api/v1/ai-agent/query` 패턴 재사용 (`context=process`) | 코드 중복 최소화, AIChat 컴포넌트 재사용 |
| 컴포넌트 재사용 | `LineChart`, `BarChart`, `DataTable`, `FilterBar`, `SummaryCard`, `StatusBadge`, `AIChat`, `AlertBanner` | 신규 컴포넌트 5개로 최소화 |

---

## 6. 구현 순서 (8단계)

```
Step 1: DB 마이그레이션
  - Alembic: process_records, process_alarms, equipment_logs, equipment,
    equipment_thresholds 테이블 + recorded_at 파티셔닝
  - 산출물: alembic/versions/006_m5_process.py

Step 2: ORM 모델 + Pydantic 스키마
  - SQLAlchemy 모델: models/process_record.py, models/equipment.py, models/alarm.py
  - Pydantic 스키마: schemas/process_record.py, schemas/equipment.py, schemas/alarm.py
  - 산출물: 6개 모델/스키마 파일

Step 3: IoT 파이프라인 (Adapter + Ingest)
  - PLCAdapterBase ABC, MockPLCAdapter (pymodbus), IoT Ingest Service, 1초 폴링 루프
  - POST /internal/iot/metrics 라우터 (X-Gateway-Token 인증, 이상값 필터, Redis Pub/Sub, 배치 적재)
  - 산출물: services/iot/ 디렉토리 (adapter_base.py, mock_adapter.py, ingest_service.py, poller.py)

Step 4: 공정실적 API (5.1)
  - POST/GET /api/v1/process-records, GET /summary
  - stub.py의 /process-records 스텁 2개 제거
  - 산출물: routers/process_records.py

Step 5: 설비 모니터링 API (5.2) + WebSocket
  - GET /api/v1/equipment, GET /{id}, GET /{id}/metrics, GET /{id}/events
  - WS /ws/equipment/{equipment_id} (Redis Pub/Sub 구독, Heartbeat 30s)
  - stub.py의 /equipment 스텁 제거
  - OEE 계산 서비스 (equipment_service.py)
  - 산출물: routers/equipment.py, services/equipment_service.py

Step 6: 알람 API
  - GET /api/v1/alarms, PATCH /api/v1/alarms/{id}/ack
  - 알람 생성 서비스 + /ws/alarms 채널 동기화
  - 산출물: routers/alarms.py, services/alarm_service.py

Step 7: MSW Mock + 서비스 레이어
  - mocks/data/process.json (설비 8대·공정실적·알람 샘플 데이터)
  - mocks/handlers/process.ts (13개 핸들러)
  - lib/api/endpoints/process.ts (서비스 레이어)
  - 산출물: 3개 파일

Step 8: Frontend 3개 페이지 + 신규 컴포넌트 5개
  - 신규 컴포넌트: EquipmentCard, SensorGauge, AlarmList, OEECard, ProcessRecordForm
  - 페이지: data-monitoring (WebSocket 훅 + 설비 그리드 + 알람 배너)
  - 페이지: data-analysis (OEE 카드 + LineChart + DataTable + FilterBar)
  - 페이지: ai-agent (AIChat + 최적화 제안 카드 + 파라미터 요약 패널)
  - 산출물: components/mes/process/ (5개), app/(dashboard)/process/ (3개 페이지)
```

---

## 7. 완료 기준 (Done Criteria)

| 항목 | 기준 |
|------|------|
| 실시간 모니터링 | `/process/data-monitoring`에서 8대 설비 센서값이 1초 간격으로 갱신됨 (WebSocket 또는 폴링 폴백) |
| 이상감지 알람 | 임계값 초과 시 `AlertBanner` + `AlarmList` 즉시 표시 → ack 처리 후 목록에서 제거 |
| 공정 KPI 분석 | `/process/data-analysis`에서 OEECard(A·P·Q) + LineChart 시계열 + DataTable 필터 동작 |
| 공정실적 등록 | `ProcessRecordForm`에서 실적 등록 → LOT 검증 → 목록 즉시 반영 |
| AI 최적화 | `/process/ai-agent`에서 자연어 질의 → 최적화 제안 카드 렌더링 |
| stub 제거 | `stub.py`의 M5 스텁 3개(`/process-records` GET·POST, `/equipment` GET) 제거 확인 |
| API 성능 | `GET /api/v1/equipment` 응답 시간 < 100ms (Redis 캐시 hit 기준) |
| 멱등성 | `client_request_id` 중복 요청 시 409 반환 확인 |
| RBAC | `shop_floor` 역할이 타 라인 설비 조회 시 403 반환 확인 |
| 테스트 | pytest 단위 테스트 커버리지 80% 이상 (IoT Adapter, Ingest Service, RBAC 필터 포함) |
| Gap Analysis | Match Rate ≥ 90% (WARN 58점 → PASS) |

---

## 8. 추정 공수

| 영역 | 작업 | 추정 |
|------|------|------|
| Backend | DB 마이그레이션 + 모델/스키마 + IoT 파이프라인 | 4h |
| Backend | 공정실적·설비·알람 API (13 EP) + WebSocket | 4h |
| Backend | OEE 계산 + AI 최적화 엔드포인트 | 1.5h |
| Mock | process.json + MSW 핸들러 (13개) | 1h |
| Frontend | 신규 컴포넌트 5개 | 3h |
| Frontend | 3개 페이지 구현 (WebSocket 훅 포함) | 3h |
| 서비스 레이어 | lib/api/endpoints/process.ts | 0.5h |
| **합계** | | **17h** |

---

## 관련 문서

- IoT 통합 세부 계획: `docs/01-plan/features/m5-iot-integration.plan.md`
- API 명세: `docs/02-design/api/m5-m6.md`
- 기획: `docs/planning/module-5-process/planning.md`
- 와이어프레임: `docs/planning/module-5-process/wireframe.md`
- Design (예정): `docs/02-design/features/m5-main.design.md`

---

## Version History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0 | 2026-06-07 | Initial — WARN 58점 → PASS 목표, m5-iot-integration.plan.md 통합 재구성 | Product Manager |
