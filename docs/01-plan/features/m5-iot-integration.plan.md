# M5 IoT Integration Planning Document

> **Summary**: LS산전 XBC-DN32H PLC 연동 Mock Simulator 기반으로 공정관리 모듈(M5) IoT 실시간 데이터 수집·모니터링·알람·이력을 구현하고 stub.py의 `/process-records`, `/equipment` 엔드포인트를 실 API로 교체한다.
>
> **Project**: KD Global Tec MES (경동글로벌텍)
> **Version**: 0.1
> **Author**: Product Manager
> **Date**: 2026-05-29
> **Status**: Draft

---

## 1. 목표 (Goal)

공정관리 모듈(M5)의 실 구현 1차 단계로 아래 두 가지를 달성한다.

1. **IoT 파이프라인 구축**: PLC(LS산전 XBC-DN32H) Modbus TCP 통신을 Simulator로 대체하여 센서 데이터(온도·압력·전류·가동상태)를 1초 폴링으로 수집하고, 실 PLC 연결 시 Simulator만 교체하면 되는 Adapter 인터페이스를 설계한다.
2. **M5 핵심 API 완성**: 현재 stub.py에 있는 `/process-records`, `/equipment` 스텁 2개를 삭제하고, API 명세(`m5-m6.md`) 기반의 실 FastAPI 라우터로 교체한다. WebSocket 실시간 스트리밍과 OEE 계산, 알람 연동을 포함한다.

---

## 2. 배경 (Background)

### 2.1 기존 기획 문서 참조

| 문서 | 위치 | 핵심 내용 |
|------|------|----------|
| M5 기획 | `docs/planning/module-5-process/planning.md` | 사용자 스토리, 데이터 엔티티, 비즈니스 규칙(BR-1~BR-9), RBAC |
| M5 와이어프레임 | `docs/planning/module-5-process/wireframe.md` | 5.1~5.5 화면 구성, IoT 아키텍처 D-섹션 |
| M5·M6 API 명세 | `docs/02-design/api/m5-m6.md` | 16개 엔드포인트 상세 스펙, 요청/응답 스키마, 캐시 전략 |

### 2.2 현재 상태

- FastAPI 8001 포트 + PostgreSQL 5433 + Redis 6381 + MongoDB 27018 Docker 실행 중
- `app/routers/stub.py`에 M5 관련 스텁 3개 존재: `GET /process-records`, `POST /process-records`, `GET /equipment`
- PLC 실 장비 없음 — Modbus TCP Mock Simulator(Python `pymodbus`) 개발 필요
- TimescaleDB는 기존 인프라에 없음 → PostgreSQL TSTZRANGE + 파티셔닝으로 시계열 대체

### 2.3 IoT 장비 스펙

| 항목 | 내용 |
|------|------|
| PLC 모델 | LS산전 XBC-DN32H |
| 통신 프로토콜 | Modbus TCP (Ethernet) |
| 설비 8대 | 레이저커팅1·2, 벤딩기1, 용접로봇1·2, CNC밀링1·2, 피클링탱크 |
| 수집 항목 | 온도(℃), 압력(kPa), 전류(A), 가동상태(bool) |
| 폴링 주기 | 1초 |

---

## 3. 범위 (Scope)

### 3.1 In Scope

- [ ] **Modbus TCP Mock Simulator**: `pymodbus` 기반 가상 PLC, 8대 설비별 랜덤 센서값 생성, 실 Modbus TCP와 동일한 레지스터 맵 인터페이스
- [ ] **IoT Adapter 인터페이스**: `PLCAdapterBase` ABC 정의 — Simulator와 실 PLC가 동일 인터페이스 구현 (교체 가능 구조)
- [ ] **IoT Ingest API**: `POST /internal/iot/metrics` — Gateway 토큰 인증, 이상값 필터, 임계값 비교, Redis Pub/Sub 발행, PostgreSQL 배치 적재
- [ ] **공정실적 API (5.1)**: `POST/GET /api/v1/process-records`, `GET /api/v1/process-records/summary` — LOT 연계, 멱등성(client_request_id), RBAC
- [ ] **설비 모니터링 API (5.2)**: `GET /api/v1/equipment`, `GET /api/v1/equipment/{id}`, `GET /api/v1/equipment/{id}/metrics` — Redis 최신값 캐시, OEE 계산
- [ ] **WebSocket 실시간 스트리밍**: `WS /ws/equipment/{equipment_id}` — Redis Pub/Sub → 클라이언트 푸시, Heartbeat 30s, 폴링 폴백
- [ ] **알람 API**: `GET /api/v1/alarms`, `PATCH /api/v1/alarms/{alarm_id}/ack` — 기존 `/ws/alarms` 채널 재사용
- [ ] **설비 이력 저장**: 가동/정지/고장/보전 이벤트 MongoDB `equipment_events` 컬렉션에 저장
- [ ] **stub.py 교체**: M5 관련 스텁 3개 제거 후 실 라우터로 대체
- [ ] **PostgreSQL 스키마**: `process_records`, `equipment`, `equipment_metrics`, `equipment_thresholds`, `process_events`, `alarms` 테이블 + `recorded_at` 기준 파티셔닝

### 3.2 Out of Scope

- 실 PLC 장비 연결 (Simulator 교체는 인터페이스만 맞추면 되므로 구현 범위 외)
- TimescaleDB 도입 (기존 PostgreSQL + 파티셔닝으로 대체)
- 5.3 작업조건/WPS-PQR 관리 API (다음 이터레이션)
- 5.4 공정이력 타임라인 조회 (`GET /api/v1/lots/{lot_id}/process-history`) — M5 2차 구현
- 5.5 공정데이터 분석·리포트 API — M5 2차 구현
- SMS 알람 발송 (알람 생성·WebSocket 푸시까지만, SMS 외부 연동은 M6 알림 모듈)
- POP 화면 오프라인 큐(IndexedDB) — 프론트엔드 영역
- OEE 목표값 관리 UI (`production_targets` 테이블 CRUD) — 기준정보관리(M7)에서 처리

---

## 4. 요구사항 (Requirements)

### 4.1 기능 요구사항

| ID | 요구사항 | MoSCoW | 비고 |
|----|---------|--------|------|
| FR-01 | Modbus TCP Mock Simulator가 8대 설비의 센서값(온도·압력·전류·가동상태)을 1초 주기로 생성하고 Adapter 인터페이스를 통해 IoT Ingest API로 전달한다 | Must | `pymodbus` 사용 |
| FR-02 | `PLCAdapterBase` ABC를 정의하고 `MockPLCAdapter`와 (나중에) `ModbusTCPAdapter`가 이를 구현한다 (Strategy 패턴) | Must | 교체 가능 인터페이스 |
| FR-03 | `POST /internal/iot/metrics`가 게이트웨이 토큰을 검증하고 이상값(음수·범위 초과)을 필터링하며 PostgreSQL에 배치 적재한다 | Must | X-Gateway-Token 인증 |
| FR-04 | IoT Ingest 처리 시 임계값(`equipment_thresholds`)을 Redis 캐시에서 조회하고, 초과 시 `process_events` + `alarms`를 생성하고 Redis Pub/Sub `equipment:{id}` 채널에 발행한다 | Must | BR-1: 임계값 하드코딩 금지 |
| FR-05 | `POST /api/v1/process-records`가 LOT 존재 검증, 멱등성 키(client_request_id 24h 중복 차단), 불량률 계산(5% 초과 시 warning)을 수행하고 PostgreSQL에 저장한다 | Must | BR-3: 수량 음수 불가 |
| FR-06 | `GET /api/v1/process-records`가 날짜·공정·작업자·LOT·상태 필터와 페이지네이션(keyset)을 지원하고, `shop_floor` 역할은 JWT `scope_lines`로 자동 필터링된다 | Must | RBAC 행 수준 |
| FR-07 | `GET /api/v1/process-records/summary`가 공정별 목표 대비 실적(달성률, 불량률)을 집계하고 Redis에 60초 캐시한다 | Must | `production_targets` 테이블 참조 |
| FR-08 | `GET /api/v1/equipment`가 8대 설비의 최신 센서값·가동상태·알람을 Redis 캐시(`equipment:latest:{id}`, TTL 5s)에서 조회하고, 60초 이상 미수신 설비는 `offline` 처리한다 | Must | 응답 시간 <100ms |
| FR-09 | `GET /api/v1/equipment/{id}/metrics`가 PostgreSQL 시계열 쿼리(TSTZRANGE + 파티션)로 설비별 추세 데이터를 bucket 단위로 반환하고, 24h 초과 시 bucket을 자동 상향한다 | Must | 최대 1440 포인트 |
| FR-10 | `WS /ws/equipment/{equipment_id}`가 Redis Pub/Sub `equipment:{id}` 채널을 구독하고 메트릭·알람·상태 변경을 클라이언트에 실시간 푸시하며, 연결 즉시 최신 스냅샷을 1회 전송한다 | Must | Heartbeat 30s |
| FR-11 | `GET /api/v1/alarms` + `PATCH /api/v1/alarms/{id}/ack`가 알람 목록 조회(severity·ack·설비·기간 필터)와 ack 처리(멱등)를 지원하고, 기존 `/ws/alarms` 채널로 동기화 이벤트를 발행한다 | Must | BR-2: critical은 닫기 불가 |
| FR-12 | 가동/정지/고장/보전 이벤트를 MongoDB `equipment_events` 컬렉션에 저장하고 `GET /api/v1/equipment/{id}/events`로 이력을 조회한다 | Should | 설비 이력 추적 |
| FR-13 | 설비별 OEE(가용률·성능률·품질률)를 PostgreSQL 집계로 계산하고 `GET /api/v1/equipment/{id}`의 응답에 포함한다 | Should | OEE = A × P × Q |
| FR-14 | 공정 현황 대시보드용 가공 진척률과 설비 가동률 집계 API `GET /api/v1/process/dashboard`를 제공한다 | Could | M1 대시보드 연동 |
| FR-15 | `PATCH /api/v1/equipment/{id}/thresholds`로 임계값을 운영 중 변경하고 Redis 캐시를 즉시 무효화한다 | Could | BR-1 운영 변경 |

### 4.2 비기능 요구사항

| 카테고리 | 기준 | 측정 방법 |
|---------|------|----------|
| 성능 | `GET /equipment` 응답 시간 < 100ms (Redis 캐시 hit 기준) | pytest + httpx 응답 측정 |
| 성능 | IoT Ingest 처리 시간 < 50ms/배치 (100건 기준) | 로그 타임스탬프 분석 |
| 성능 | WebSocket 메트릭 지연 < 2초 (PLC 수집 시각 기준) | Simulator → WS 수신 측정 |
| 가용성 | PLC 통신 끊김 시 마지막 수신값 stale 표시 (회색+"N분 전"), 서비스 중단 없음 | Simulator 중단 테스트 |
| 신뢰성 | client_request_id 24h 내 중복 요청 409 반환 (멱등성 보장) | 중복 요청 테스트 케이스 |
| 보안 | `POST /internal/iot/metrics`는 X-Gateway-Token 없으면 401, 외부망 접근 차단 | 토큰 미포함 요청 테스트 |
| 보안 | `shop_floor` 역할의 타 라인 데이터 접근 시 403 반환 (행 수준 RBAC) | 크로스 라인 접근 테스트 |
| 확장성 | Mock Adapter → 실 Modbus TCP Adapter 교체 시 비즈니스 로직 코드 변경 없음 | 인터페이스 준수 확인 |

---

## 5. 기술 스택 (신규 추가분)

| 컴포넌트 | 라이브러리/방식 | 버전 | 용도 |
|---------|--------------|------|------|
| Modbus 시뮬레이터 | `pymodbus` | 3.x | PLC Mock Adapter — Modbus TCP 서버/클라이언트 |
| WebSocket | FastAPI 내장 (`fastapi.websockets`) | 기존 | WS 엔드포인트 확장 |
| 시계열 저장 | PostgreSQL TSTZRANGE + 파티셔닝 | 기존 PostgreSQL 16 | TimescaleDB 대신 기존 인프라 재사용 |
| 비동기 백그라운드 | `asyncio` + FastAPI `BackgroundTasks` | 기존 | IoT 폴링 루프, 배치 적재 |
| MongoDB 이력 | `motor` (async MongoDB driver) | 기존 | 설비 이력 이벤트 저장 |
| OEE 계산 | 순수 Python 집계 | — | 가용률·성능률·품질률 계산 |

---

## 6. 디렉토리 구조 (변경분)

```
backend/
├── app/
│   ├── routers/
│   │   ├── stub.py                  # M5 스텁 3개 제거 (process-records, equipment)
│   │   ├── process_records.py       # [신규] 5.1 공정실적 API
│   │   ├── equipment.py             # [신규] 5.2 설비 모니터링 API
│   │   └── alarms.py                # [신규] 알람 API (WS 포함)
│   ├── services/
│   │   ├── iot/
│   │   │   ├── __init__.py
│   │   │   ├── adapter_base.py      # [신규] PLCAdapterBase ABC
│   │   │   ├── mock_adapter.py      # [신규] MockPLCAdapter (pymodbus 가상 레지스터)
│   │   │   ├── ingest_service.py    # [신규] IoT Ingest 비즈니스 로직
│   │   │   └── poller.py            # [신규] 1초 폴링 asyncio 루프
│   │   ├── equipment_service.py     # [신규] OEE 계산, 설비 상태 집계
│   │   └── alarm_service.py         # [신규] 알람 생성·ack·임계값 비교
│   ├── models/
│   │   ├── process_record.py        # [신규] SQLAlchemy 모델
│   │   ├── equipment.py             # [신규] 설비 + 메트릭 + 임계값 모델
│   │   └── alarm.py                 # [신규] 알람·이벤트 모델
│   ├── schemas/
│   │   ├── process_record.py        # [신규] Pydantic 요청/응답 스키마
│   │   ├── equipment.py             # [신규] 설비 스키마 (OEE 포함)
│   │   └── alarm.py                 # [신규] 알람 스키마
│   └── core/
│       └── websocket_manager.py     # [수정] equipment 채널 추가
├── scripts/
│   └── iot_simulator/
│       ├── __init__.py
│       └── run_simulator.py         # [신규] Simulator 독립 실행 스크립트
└── migrations/
    └── versions/
        └── xxxx_m5_iot_tables.py    # [신규] Alembic 마이그레이션
```

---

## 7. 일정 (Milestones)

| 단계 | 작업 | 기간 | 산출물 |
|------|------|------|--------|
| M1 | DB 스키마 설계 + Alembic 마이그레이션 | Day 1~2 | `process_records`, `equipment_metrics`, `equipment_thresholds`, `alarms` 테이블 생성 |
| M2 | PLCAdapterBase + MockPLCAdapter 구현 | Day 3~4 | `adapter_base.py`, `mock_adapter.py`, 8대 설비 레지스터 맵 |
| M3 | IoT Ingest API (`POST /internal/iot/metrics`) | Day 5~6 | 게이트웨이 토큰 인증, 이상값 필터, 임계값 비교, Redis Pub/Sub, PostgreSQL 배치 적재 |
| M4 | 공정실적 API (5.1) | Day 7~8 | `POST/GET /api/v1/process-records`, `/summary`, stub 교체 |
| M5 | 설비 모니터링 API (5.2) + WebSocket | Day 9~10 | `GET /api/v1/equipment`, `/metrics`, `WS /ws/equipment/{id}`, stub 교체 |
| M6 | 알람 API + MongoDB 이력 | Day 11~12 | `GET/PATCH /api/v1/alarms`, `equipment_events` MongoDB 저장 |
| M7 | OEE 계산 + 통합 테스트 | Day 13~14 | OEE 응답 포함, pytest 통합 테스트 통과 |

총 예상 기간: **10 영업일 (2주)**

---

## 8. 위험 요소 (Risks)

| 위험 | 영향 | 가능성 | 대응 방안 |
|------|------|--------|----------|
| PostgreSQL TSTZRANGE 파티셔닝 성능이 TimescaleDB 대비 부족 | High | Medium | 파티션 키(`recorded_at`) 인덱스 최적화, 필요 시 연속 집계 뷰(Materialized View + pg_cron 갱신) 추가 |
| pymodbus 가상 레지스터와 실 PLC 레지스터 맵 불일치 | High | Medium | Adapter 인터페이스를 통해 실 PLC 연결 시 `ModbusTCPAdapter`만 교체, 비즈니스 로직 영향 없음 |
| Redis Pub/Sub 고빈도 발행 시 WebSocket 지연 | Medium | Low | 배치 발행(100ms 단위 버퍼링), 클라이언트 폴링 폴백으로 UX 유지 |
| 1초 폴링 asyncio 루프가 FastAPI 이벤트 루프를 블록 | Medium | Low | `asyncio.create_task` 분리, `BackgroundTasks` 또는 독립 프로세스(`run_simulator.py`) 고려 |
| OEE 계산에 필요한 `production_targets` 테이블 미존재 | Low | High | 목표값 미등록 시 OEE 분모를 0으로 처리하고 `TARGET_NOT_SET` 응답, M7 기준정보관리 완성 후 연동 |
| MongoDB equipment_events와 PostgreSQL 데이터 정합성 | Low | Low | 이력 저장 실패 시 로컬 큐(Redis List)에 백로그 후 재시도, PostgreSQL가 Source of Truth |

---

## 9. 완료 기준 (Definition of Done)

### 9.1 기능 완료 기준

- [ ] 모든 Must 요구사항(FR-01 ~ FR-11) 구현 완료
- [ ] `stub.py`의 M5 관련 스텁 3개(`/process-records` GET·POST, `/equipment` GET) 제거 확인
- [ ] Mock Simulator가 8대 설비의 센서값을 1초 폴링으로 생성하고 IoT Ingest API로 전달함
- [ ] `WS /ws/equipment/{id}` 연결 후 1초 이내 최신 메트릭 수신 확인
- [ ] 임계값 초과 시 `alarms` 테이블 생성 + `/ws/alarms` 채널로 이벤트 발행 확인
- [ ] `shop_floor` 역할이 타 라인 설비 조회 시 403 반환 확인
- [ ] `client_request_id` 중복 요청 시 409 반환 확인

### 9.2 품질 기준

- [ ] pytest 단위 테스트 커버리지 80% 이상 (IoT Adapter, Ingest Service, RBAC 필터 포함)
- [ ] `GET /api/v1/equipment` 응답 시간 < 100ms (Redis 캐시 hit, pytest + httpx 측정)
- [ ] IoT Ingest 100건 배치 처리 시간 < 50ms (로그 검증)
- [ ] `POST /internal/iot/metrics` X-Gateway-Token 미포함 시 401 반환 테스트 통과
- [ ] Alembic 마이그레이션 `upgrade` / `downgrade` 모두 오류 없이 실행
- [ ] `PLCAdapterBase` 인터페이스 준수 — `MockPLCAdapter` 교체 시 비즈니스 로직 코드 수정 0건

### 9.3 문서 기준

- [ ] Design 문서 작성 완료 (`docs/02-design/features/m5-iot-integration.design.md`)
- [ ] `CLAUDE.md`에 IoT Simulator 실행 명령 및 환경변수 추가
- [ ] API 명세 (`m5-m6.md`)의 실 구현과 불일치 항목 반영 업데이트

---

## 관련 문서

- Plan: `docs/01-plan/features/m5-iot-integration.plan.md` (현재 문서)
- 기획: `docs/planning/module-5-process/planning.md`
- 와이어프레임: `docs/planning/module-5-process/wireframe.md`
- API 명세: `docs/02-design/api/m5-m6.md`
- Design (예정): `docs/02-design/features/m5-iot-integration.design.md`

---

## Version History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 0.1 | 2026-05-29 | Initial draft | Product Manager |
