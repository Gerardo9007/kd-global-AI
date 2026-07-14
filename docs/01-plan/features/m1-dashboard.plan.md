# M1 AI 대시보드 — Plan

> KD Global Tec MES — 전체 공장 현황 실시간 통합 모니터링
> 작성일: 2026-06-08 | 레벨: Dynamic | 단계: Plan
> 참조: `docs/planning/module-1-ai-dashboard/planning.md`, `docs/02-design/api/foundation-m1-m2.md`

---

## 목적 및 범위

### 목적

AI 대시보드(M1)는 경동글로벌텍 MES 시스템의 **메인 진입점(홈 화면)**이다.
현재 `dashboard_router.py`가 스텁 상태로 존재하며, 백엔드 집계 쿼리와 프론트엔드 실시간 시각화를 완전 구현하여 경영진·생산관리자·현장작업자 모두가 공장 현황을 3초 이내에 파악할 수 있도록 한다.

### 범위

| 레이어 | 대상 | 현황 |
|--------|------|------|
| Frontend | `/` (메인 대시보드) 및 6개 서브페이지 | placeholder |
| Backend | `dashboard_router.py` 고도화 (stub → 실데이터) | 스텁 |
| 인프라 | Redis 캐시 집계 쿼리, PostgreSQL 머티리얼라이즈드 뷰 | 미구현 |
| WebSocket | `WS /ws/alarms`, `WS /ws/equipment/{id}` 실시간 푸시 | 미구현 |

### Out of Scope

- 대시보드의 원천 데이터 생성 (M5 공정관리, M4 출하물류, M2 입고재고에서 담당)
- KPI 목표값 설정 (M10에서 담당)
- AI 이상감지 모델 학습·배포 (M9 AI Agent에서 담당)
- 실물 PLC 연동 (IoT 게이트웨이는 M5 범위)

---

## 핵심 기능 요구사항 (우선순위별)

### P0 — 필수 (MVP)

| ID | 요구사항 | 근거 |
|----|---------|------|
| R-M1-01 | 4대 요약 카드(생산·품질·설비·출하) 를 로그인 후 3초 이내 표시 | US-1, spec.md 1.1~1.4 |
| R-M1-02 | 신호등(정상/주의/위험) 색상 + 아이콘 + 텍스트 3중 표현 | 접근성 WCAG 2.1 AA |
| R-M1-03 | `GET /api/v1/dashboard/summary` — Redis 캐시(TTL 30초) 집계 응답 | 성능 요구 |
| R-M1-04 | critical 알람 배너 — 화면 상단 강제 노출, 닫기 불가 (BR-4) | 비즈니스 규칙 |
| R-M1-05 | 기간 필터(오늘/주/월) 변경 시 전 카드·차트 동기화 갱신 | US-2 |
| R-M1-06 | 현장작업자 로그인 시 본인 담당 라인 데이터만 노출 (행 수준 RBAC) | RBAC C-2 |

### P1 — 핵심 기능

| ID | 요구사항 | 근거 |
|----|---------|------|
| R-M1-07 | 공정별 생산량 차트 — 목표 대비 실적 막대 차트 | US-2, spec 1.1 |
| R-M1-08 | 설비 가동 현황판 — 8개 설비 그리드, 상태별 색상 표시 | US-4, spec 1.3 |
| R-M1-09 | 불량 트렌드 차트 — 일별 불량률 꺾은선 + 임계선 오버레이 | US-3, spec 1.2 |
| R-M1-10 | 출하 일정-생산 연계 뷰 — 납기 지연 리스크 주문 강조 | US-5, spec 1.4 |
| R-M1-11 | 활성 알람 목록 테이블 — severity 정렬, ack 처리 | US-4 |
| R-M1-12 | WebSocket 실시간 갱신 — 설비·알람 이벤트 즉시 반영, 끊김 시 폴링 폴백 | 비기능 요구 |

### P2 — 부가 기능

| ID | 요구사항 | 근거 |
|----|---------|------|
| R-M1-13 | 자동 새로고침 토글(ON/OFF) + 주기 설정 (10/30/60초) | US-1 |
| R-M1-14 | 카드 클릭 드릴다운 → 상세 서브페이지 또는 원본 모듈 이동 | A-3 화면 플로우 |
| R-M1-15 | 관리자용 임계값 설정 (`PUT /api/v1/dashboard/settings`) | US-6, BR-5 |
| R-M1-16 | 키오스크/POP PC 모드 — 4대 카드+알람 자동 순환, 터치 최적화 | 현장 요구 |
| R-M1-17 | 데이터 기준시각(`asOf`) 상시 노출 + stale 경고 (N분 전 기준) | BR-2 |

---

## 사용자 스토리 (5개)

### US-1 경영진 — 공장 전체 5초 판단

> 나는 경영진으로서, 로그인 직후 생산·품질·설비·출하 4대 지표를 한 화면에서 보고
> 신호등 색상으로 이상 여부를 즉시 판단하고 싶다.

**인수 조건:**
- [ ] 로그인 후 3초 이내 4대 요약 카드 표시 (Redis 캐시 활용)
- [ ] 각 카드: 주지표(숫자) + 상태(색상+아이콘+텍스트) + 전일 대비 추세 화살표
- [ ] critical 상태 카드는 빨간 좌측 보더 + 배너 강제 노출
- [ ] 기준시각(`asOf`) 배지 항상 표시

### US-2 생산관리자 — 병목 공정 조기 발견

> 나는 생산관리자로서, 공정별 생산량과 목표 대비 진행률을 보고
> 납기 위험 공정을 찾아 선제 대응하고 싶다.

**인수 조건:**
- [ ] 공정별 생산량 막대 차트: 레이저커팅/제관·용접/가공/조립/검사 6개 공정
- [ ] 목표 대비 실적 진행률 게이지 (목표 90% 이하 시 경고 강조)
- [ ] 기간 필터(오늘/이번주/이번달) 변경 시 차트 즉시 갱신

### US-3 품질관리자 — 불량 트렌드 사전 감지

> 나는 품질관리자로서, LOT별 불량 트렌드를 보고
> 불량 증가 패턴을 임계 초과 전 미리 감지하고 싶다.

**인수 조건:**
- [ ] 최근 7일 일별 불량률 꺾은선 차트 + 기준 임계선(기본 3.0%)
- [ ] 임계 초과 시 해당 포인트 빨간 강조 + 경고 배지
- [ ] 불량 트렌드 상승(up) 감지 시 카드에 화살표 표시
- [ ] 주요 불량 유형 Top-3 표시 (예: "용접부 기공")

### US-4 현장작업자 — 설비 알람 즉시 대응

> 나는 현장작업자로서, 내 담당 설비의 가동 상태와 이상 알람을
> 큰 화면에서 즉시 확인하고 빠르게 대응하고 싶다.

**인수 조건:**
- [ ] 설비 가동 현황판: 8개 설비 그리드, 상태별 색상(정상/주의/위험/오프라인)
- [ ] 이상 발생 시 화면 상단 critical 배너 자동 출현 (WebSocket 이벤트)
- [ ] 알람 목록에서 [확인] 클릭 → ack 처리 + 이력 기록
- [ ] 현장 POP PC 환경: 주지표 32px 이상 큰 폰트, 터치 타깃 44px 이상

### US-5 출하 담당자 — 납기 지연 리스크 조기 파악

> 나는 출하 담당자로서, 출하 예정·완료·지연 물량과
> 생산 진척률 연계 뷰를 보고 납기 지연 위험 주문을 미리 파악하고 싶다.

**인수 조건:**
- [ ] 출하 예정/완료/지연 건수 요약 + 납기 준수율(목표 80% 대비)
- [ ] 향후 7일 출하 일정 목록: 주문번호, 고객사, 납기일, 생산 진행률 연계
- [ ] 납기일 임박 + 생산 진척 부족 주문 → critical/warning 강조
- [ ] 납기 준수율 80% 미달 시 카드 경고 상태 전환

---

## 기술 요구사항

### Frontend

| 항목 | 기술/방법 | 세부 사항 |
|------|----------|----------|
| 프레임워크 | Next.js 14 App Router | `app/(dashboard)/page.tsx` — 메인 대시보드 |
| 서브페이지 라우트 | Next.js 동적 라우팅 | `/overview`, `/production`, `/equipment`, `/quality`, `/shipment`, `/alarms` |
| 데이터 페칭 | TanStack Query v5 | `staleTime`, `refetchInterval` 쿼리별 차등 설정 |
| 실시간 갱신 | WebSocket → Query 캐시 갱신 | 끊김 시 자동 폴링(10~30초) 폴백 |
| 상태 관리 | Zustand (알람·필터 글로벌) + URL 쿼리 (기간 필터 공유) | |
| 차트 라이브러리 | Recharts | `BarChart`(생산량), `LineChart`(불량 트렌드), `RadialBarChart`(가동률 게이지) |
| 컴포넌트 경로 | `features/dashboard/components/` | 모듈 로컬 컴포넌트 |
| 공통 컴포넌트 재사용 | `components/common/status-badge.tsx`, `components/charts/kpi-gauge.tsx` | M2~M6에서 이미 구축된 자산 활용 |

#### 신규 구현 컴포넌트

| 컴포넌트 | 경로 | 설명 |
|----------|------|------|
| `KPICard` | `features/dashboard/components/KPICard.tsx` | 4대 요약 카드 (variant: production/quality/equipment/shipment) |
| `RealtimeGauge` | `features/dashboard/components/RealtimeGauge.tsx` | 설비 가동률 RadialBar 게이지 |
| `ProductionChart` | `features/dashboard/components/ProductionChart.tsx` | 공정별 생산량 vs 목표 막대 차트 |
| `AlarmFeed` | `features/dashboard/components/AlarmFeed.tsx` | 실시간 알람 목록 + ack 처리 |
| `ShipmentStatus` | `features/dashboard/components/ShipmentStatus.tsx` | 출하 일정-생산 연계 리스트 뷰 |
| `AlertBanner` | `features/dashboard/components/AlertBanner.tsx` | critical 강제 배너 (role="alert") |
| `EquipmentGrid` | `features/dashboard/components/EquipmentGrid.tsx` | 8개 설비 상태 그리드 |

### Backend

| 항목 | 기술/방법 | 세부 사항 |
|------|----------|----------|
| 라우터 파일 | `backend/app/routers/dashboard_router.py` | 현재 스텁 → 실데이터 연결 |
| 서비스 레이어 | `backend/app/services/dashboard_service.py` | 집계 로직, 임계 판정 |
| 레포지토리 | `backend/app/repositories/dashboard_repository.py` | DB 집계 쿼리 |
| 스키마 | `backend/app/schemas/dashboard_schema.py` | Pydantic v2, `foundation-m1-m2.md` 명세 준수 |
| 집계 뷰 | PostgreSQL 머티리얼라이즈드 뷰 4종 | `v_dashboard_summary_today`, `v_production_by_process`, `v_quality_trend`, `v_shipment_schedule` |
| 캐시 | Redis TTL 차등 | summary 30초, equipment 15초, production-chart 60초, quality-trend 5분 |
| WebSocket | `backend/app/routers/ws_router.py` 확장 | `WS /ws/alarms`, `WS /ws/equipment/{id}` — Redis Pub/Sub 구독 |

#### 구현 API 엔드포인트 (stub → 실데이터)

| 메서드 | 경로 | TTL | 설명 |
|--------|------|-----|------|
| GET | `/api/v1/dashboard/summary` | 30초 | 4대 요약 카드 집계 |
| GET | `/api/v1/dashboard/production-chart` | 60초 | 공정별 생산량 차트 데이터 |
| GET | `/api/v1/dashboard/equipment-status` | 15초 | 8개 설비 현황 그리드 |
| GET | `/api/v1/dashboard/quality-trend` | 5분 | 일별 불량률 트렌드 |
| GET | `/api/v1/dashboard/shipment-schedule` | 60초 | 출하 일정-생산 연계 |
| GET | `/api/v1/alarms` | 미적용 | 활성 알람 목록 |
| PATCH | `/api/v1/alarms/{id}/ack` | 미적용 | 알람 확인 처리 |
| GET | `/api/v1/dashboard/settings` | — | 임계값 설정 조회 |
| PUT | `/api/v1/dashboard/settings` | — | (관리자) 임계값 변경 |

### 데이터베이스

| 항목 | 내용 |
|------|------|
| 집계 원천 | `work_orders`(M5), `quality_inspection`(M4/M2), `equipment_telemetry`(IoT), `shipments`(M4) |
| 머티리얼라이즈드 뷰 갱신 주기 | 1분(생산/출하), 5분(품질), IoT 이벤트 트리거(설비) |
| `dashboard_settings` 테이블 | 임계값·표시 기준 저장 (하드코딩 금지 BR-1, BR-5) |
| 알람 테이블 | `alarms` + `alarm_ack_log` (감사 이력) |
| 마이그레이션 | `alembic/versions/006_m1_dashboard.py` |

---

## 제약 조건

### 기술적 제약

| 제약 | 내용 |
|------|------|
| 데이터 의존성 | M5(공정), M4(출하), M2(입고) 원천 데이터 없이는 집계값 0 — 초기 도입 시 빈 상태 UI 필수 |
| IoT 연동 선행 조건 | 실시간 설비 데이터는 IoT 게이트웨이(iot/) + Redis Pub/Sub 구성 완료 후 정상 동작 |
| ERP 연동 | 출하 일정의 이카운트 ERP 데이터는 M4 ERP 동기화 완료 전까지 MES 내부 데이터만 표시 |
| WebSocket 네트워크 | 공장 내부망 불안정 가능성 → 폴링 폴백 필수 구현 |

### 비즈니스 제약

| 제약 | 내용 |
|------|------|
| BR-1 | 대시보드는 읽기 전용 집계 화면. 원본 데이터 수정 불가 |
| BR-2 | `asOf` 기준시각 항상 표시. 데이터 지연(stale) 시 명시적 경고 |
| BR-4 | critical 알람 배너는 ack 전까지 닫기 불가 (hide 금지) |
| BR-5 | 임계값 하드코딩 금지. `dashboard_settings` 테이블 기준. 변경 이력 로그 기록 |
| BR-6 | 납기 준수율 목표(80%)는 M10 KPI 기준값 동기화 |
| RBAC | 현장작업자는 본인 담당 라인 데이터만 노출 (백엔드 행 수준 필터링) |

### 성능 제약

| 항목 | 기준 |
|------|------|
| 요약 카드 초기 응답 | 캐시 히트 시 300ms 이내 |
| 캐시 미스 집계 | 200ms 이내 (머티리얼라이즈드 뷰 + 인덱스 전제) |
| 실시간 갱신 지연 | WebSocket 이벤트 기반 즉시, 폴링 폴백 최대 30초 |
| 동시 접속 | Dynamic 레벨 기준 수십 명 |

---

## 완료 기준 (Definition of Done)

### 기능 완료 기준

| 항목 | 검증 방법 | 기준 |
|------|----------|------|
| 요약 카드 4종 표시 | 로그인 후 브라우저 확인 | 3초 이내 4개 카드 렌더링 |
| 신호등 상태 표현 | 임계값 초과 데이터 삽입 후 확인 | 색상+아이콘+텍스트 3중 표현 |
| 기간 필터 동작 | 오늘/주/월 클릭 | 전 카드·차트 동기화 갱신 |
| critical 배너 | 알람 데이터 삽입 | 상단 고정 배너 출현, 닫기 불가 |
| 알람 ack | [확인] 버튼 클릭 | ack 처리 + `alarm_ack_log` 기록 |
| RBAC 현장작업자 | 현장작업자 계정 로그인 | 본인 라인 데이터만 표시 |
| 공정별 생산 차트 | 생산 실적 데이터 존재 시 | 6개 공정 막대 차트 표시 |
| 설비 현황판 | IoT 데이터 또는 Mock | 8개 설비 상태 그리드 표시 |
| 불량 트렌드 | 품질 검사 데이터 존재 시 | 7일 꺾은선 + 임계선 표시 |
| 출하 연계 뷰 | 출하 일정 데이터 존재 시 | 납기 리스크 주문 강조 표시 |

### 기술 완료 기준

| 항목 | 기준 |
|------|------|
| Redis 캐시 | `X-Cache: HIT` 헤더 확인, TTL 설정값 검증 |
| 머티리얼라이즈드 뷰 | `REFRESH MATERIALIZED VIEW` 실행 후 데이터 반영 확인 |
| WebSocket | 연결·끊김·폴백 시나리오 모두 동작 확인 |
| 임계값 설정 | `dashboard_settings` DB 값 변경 → 카드 상태 즉시 반영 |
| `asOf` 표시 | 모든 API 응답에 `as_of` 필드 포함 |
| 빈 상태 | 데이터 0건 시 빈 상태 일러스트 + 안내 메시지 표시 |
| Gap Analysis | Match Rate ≥ 90% |

---

## 구현 우선순위

```
Phase 1 — 백엔드 기반 (2.5h)
  1. DB 마이그레이션: 006_m1_dashboard (dashboard_settings, alarms, alarm_ack_log)
  2. 머티리얼라이즈드 뷰 4종 생성 (v_dashboard_summary_today 등)
  3. Pydantic 스키마 (dashboard_schema.py) — foundation-m1-m2.md 명세 기반
  4. 레포지토리 (dashboard_repository.py) — 집계 쿼리, Redis 캐시 래핑
  5. 서비스 (dashboard_service.py) — 임계 판정 로직 (dashboard_settings 기준)

Phase 2 — API 라우터 활성화 (1.5h)
  6. dashboard_router.py 스텁 → 실데이터 연결 (9개 엔드포인트)
  7. ws_router.py 확장 — /ws/alarms, /ws/equipment/{id} (Redis Pub/Sub)
  8. 알람 ack PATCH 엔드포인트 + alarm_ack_log 기록

Phase 3 — 프론트엔드 공통 컴포넌트 (2h)
  9. KPICard (4대 요약 카드 — variant/status 기반)
  10. AlertBanner (critical 강제 배너)
  11. EquipmentGrid (8개 설비 그리드)
  12. AlarmFeed (알람 목록 + ack)

Phase 4 — 프론트엔드 차트 컴포넌트 (2h)
  13. ProductionChart (공정별 생산량 막대 차트)
  14. RealtimeGauge (설비 가동률 RadialBar)
  15. QualityTrendChart (불량 트렌드 꺾은선 + 임계선)
  16. ShipmentStatus (출하 일정-생산 연계)

Phase 5 — 페이지 통합 및 서브페이지 (2h)
  17. 메인 대시보드 페이지 (app/(dashboard)/page.tsx) — 컴포넌트 조합
  18. 서브페이지 6개 (/production, /equipment, /quality, /shipment, /alarms, /overview)
  19. TanStack Query 훅 연결 + WebSocket 실시간 갱신 + 폴링 폴백
  20. 필터 바 (기간/공정/라인) + URL 쿼리 상태 동기화

Phase 6 — 검증 (1h)
  21. 빈 상태·로딩·에러 3종 UI 검증
  22. RBAC 현장작업자 권한 검증
  23. Redis 캐시 히트/미스 검증
  24. 반응형 (POP PC 태블릿) 환경 검증
```

**총 추정 공수: 11h**

| 영역 | 작업 | 추정 |
|------|------|------|
| Backend | DB 마이그레이션 + 뷰 + 스키마 + 레포 + 서비스 | 2.5h |
| Backend | 라우터 9EP + WebSocket 2채널 | 1.5h |
| Frontend | 공통 컴포넌트 4개 | 2h |
| Frontend | 차트 컴포넌트 4개 | 2h |
| Frontend | 페이지 7개 + Query 훅 + WS 통합 | 2h |
| 검증 | Gap Analysis 준비 | 1h |
| **합계** | | **11h** |

---

## 연계 모듈 의존성

| 연계 모듈 | 방향 | 연계 내용 | 선행 필요 여부 |
|----------|------|----------|--------------|
| M5 공정관리 | ← 집계 | 생산 실적, 설비 IoT 데이터 | Mock 데이터로 대체 가능 |
| M4 출하물류 | ← 집계 | 출하 예정/완료/지연 | Mock 데이터로 대체 가능 |
| M2 입고재고 | ← 집계 | LOT 품질 데이터 | Mock 데이터로 대체 가능 |
| M6 알림설정 | ↔ 설정 | 임계값 채널, M6.2 로그 | dashboard_settings 자체 관리로 우선 구현 |
| M7 기준정보 | ← 기준 | 품질 기준, 공정/설비 코드 | 코드 마스터 필요 (공유 테이블) |
| M10 KPI | ↔ 동기화 | 납기/생산성 목표값 | M10 완성 전까지 하드코딩 허용 (예외) |
| M9 AI Agent | → 진입점 | 이상 감지 시 AI 추천 연계 | M9 완성 후 연결 |
