# M10 KPI 관리 — Plan

> KD Global Tec MES — M10 핵심 성과 지표 관리 구현
> 작성일: 2026-06-08 | 레벨: Dynamic | 단계: Phase 4 완료 → Phase 5 준비

---

## 목적 및 범위

### 목적

경동글로벌텍의 경영진 및 생산관리자가 공장 전반의 핵심 성과 지표(KPI)를 실시간으로
조회·분석하고 목표 대비 달성률을 추적할 수 있는 KPI 관리 모듈을 구현한다.

현재 상태:
- `/kpi/productivity`, `/kpi/quality`, `/kpi/management` 3개 페이지가 placeholder로만 존재
- Backend `stub.py`에 `/kpis/summary`, `/kpis/trend` 2개 스텁만 존재 (실 집계 로직 없음)
- 납기준수율(현재 60% → 목표 80%), 설비가동률 등 핵심 KPI가 측정되지 않고 있음

### 범위

| 구분 | 내용 |
|------|------|
| Frontend | 5개 서브페이지 완전 구현 (productivity, quality, delivery, equipment-oee, trends) |
| Backend | `routers/kpi.py` 신규 생성 — PostgreSQL 집계 쿼리 + Redis 캐시 |
| 신규 컴포넌트 | `KPIGauge`, `TrendLineChart`, `TargetActualBar`, `KPITable` 4개 |
| DB | `kpi_targets` 테이블 신규, 기존 테이블 집계 뷰(View) 생성 |

### Out of Scope

- KPI 자동 알림 발송 (M6 알림 모듈 연계 — Phase 2)
- AI 기반 KPI 예측 (M9 AI Agent 연계 — 별도 기능)
- 외부 ERP(이카운트) KPI 데이터 직접 동기화 (M8 데이터관리 연계)
- 모바일 전용 KPI 앱

---

## 핵심 기능 요구사항 (우선순위별)

### [Must Have] 1순위

| ID | 요구사항 | 관련 KPI |
|----|---------|---------|
| R-M10-1 | 생산성 KPI 페이지: 제조 리드타임(현재 1,320h → 목표 1,100h), 수주출하 리드타임(1,440h → 목표 1,200h), 설비 가동률을 `KPIGauge`로 시각화 | 생산성 |
| R-M10-2 | 품질 KPI 페이지: 공정별·LOT별 불량률, 출하 품질 합격률, 클레임 발생률을 집계하여 표시 | 품질 |
| R-M10-3 | 납기준수율 페이지: 월별 납기 준수율(현재 60% → 목표 80%) 달성 현황 + `TargetActualBar` 시각화 | 납기 |
| R-M10-4 | 설비 OEE 페이지: 가용률(Availability) × 성능률(Performance) × 품질률(Quality) 계산, 설비별 OEE 비교 테이블 | 설비 |
| R-M10-5 | `GET /api/v1/kpi/summary` 실 집계 API: 5개 KPI 카테고리 달성률을 PostgreSQL 집계 쿼리로 계산, Redis 5분 캐시 | 공통 |
| R-M10-6 | `kpi_targets` 테이블: KPI 목표값 등록·수정 기능 (`/kpi/management` 페이지) | 관리 |

### [Should Have] 2순위

| ID | 요구사항 | 관련 KPI |
|----|---------|---------|
| R-M10-7 | 추이분석 페이지: 최근 12개월 KPI 추이를 `TrendLineChart`로 시각화, 목표선 오버레이 | 추이 |
| R-M10-8 | `GET /api/v1/kpi/trend` 실 집계 API: 기간·KPI 유형별 필터, 월별/주별 집계 지원 | 공통 |
| R-M10-9 | `KPITable` 컴포넌트: 공정별 KPI 달성률 테이블 (색상 조건부 서식 — 목표 미달시 빨강/경고 주황/달성 초록) | 공통 |
| R-M10-10 | KPI 달성률 기간 필터 (이번 달 / 지난 달 / 이번 분기 / 직접 입력) | 공통 |

### [Could Have] 3순위

| ID | 요구사항 | 관련 KPI |
|----|---------|---------|
| R-M10-11 | KPI 데이터 Excel 다운로드 (M8 데이터관리 패턴 재사용) | 공통 |
| R-M10-12 | 공정별 KPI 벤치마크 비교 (업계 평균 대비) | 분석 |
| R-M10-13 | KPI 대시보드 위젯을 M1 AI 대시보드에 임베드 가능하도록 컴포넌트 분리 | 연동 |

---

## 사용자 스토리

### US-1. 경영진의 월간 KPI 현황 파악

> **As a** 경영진(executive 역할)
> **I want to** 이번 달 납기준수율과 불량률을 한 화면에서 확인하고 싶다
> **So that** 월간 경영 회의 전에 공장 성과를 즉시 파악할 수 있다

**인수 조건:**
- `/kpi/delivery` 페이지 접근 시 현재 월의 납기준수율(%)이 `KPIGauge`로 즉시 표시된다
- 목표값(80%)과 실적값이 `TargetActualBar`로 나란히 비교 표시된다
- 전월 대비 증감률(+/- %)이 배지로 표시된다
- 페이지 로딩 1초 이내 (Redis 캐시 기준)

### US-2. 생산관리자의 설비 OEE 모니터링

> **As a** 생산관리자(manager 역할)
> **I want to** 설비별 OEE를 비교하여 가장 낮은 설비를 즉시 식별하고 싶다
> **So that** 설비 보전 우선순위를 결정할 수 있다

**인수 조건:**
- `/kpi/equipment-oee` 페이지에서 등록된 설비 전체의 OEE가 `KPITable`로 표시된다
- 가용률·성능률·품질률이 각각 열로 분리되어 표시된다
- OEE 70% 미만 설비는 행이 빨간색으로 강조된다
- 설비 행 클릭 시 해당 설비의 M5 공정 모니터링 페이지로 이동한다

### US-3. 품질관리자의 공정별 불량률 추이 분석

> **As a** 품질관리자(quality_mgr 역할)
> **I want to** 최근 6개월간 공정별 불량률 추이를 보고 싶다
> **So that** 불량 증가 공정을 조기에 감지하고 개선 조치를 취할 수 있다

**인수 조건:**
- `/kpi/trends` 페이지에서 공정 선택 후 기간(1개월/3개월/6개월/12개월) 선택이 가능하다
- 선택한 공정의 불량률 추이가 `TrendLineChart`로 렌더링된다
- 목표 불량률 기준선이 빨간 점선으로 오버레이된다
- 데이터 포인트 hover 시 해당 월의 수치와 전월 대비 증감이 툴팁으로 표시된다

### US-4. 시스템 관리자의 KPI 목표값 설정

> **As a** 시스템 관리자(system_admin 역할)
> **I want to** 연간 KPI 목표값을 등록하고 분기별로 수정하고 싶다
> **So that** 목표 대비 달성률 계산의 기준이 되는 값을 관리할 수 있다

**인수 조건:**
- `/kpi/management` 페이지에서 KPI 지표별 목표값을 폼으로 입력·저장할 수 있다
- 목표값 변경 시 변경 전·후 이력이 `audit_logs`에 기록된다
- system_admin 역할만 접근 가능, 타 역할은 403 반환
- 저장 성공 시 전체 KPI 캐시(Redis)가 즉시 무효화된다

### US-5. 공정 작업자의 자기 공정 KPI 조회

> **As a** 현장작업자(operator 역할)
> **I want to** 내가 담당하는 공정의 오늘 생산성 KPI를 조회하고 싶다
> **So that** 현재 목표 대비 진행 상황을 파악하고 작업 속도를 조율할 수 있다

**인수 조건:**
- `/kpi/productivity` 페이지에서 담당 공정 필터 적용 시 해당 공정 데이터만 표시된다
- 오늘 생산량, 목표 대비 달성률이 `KPIGauge`로 표시된다
- operator 역할은 자기 담당 라인 데이터만 조회 가능 (RBAC 적용)

---

## 기술 요구사항

### Frontend

| 항목 | 내용 |
|------|------|
| 라우트 구조 | `/kpi/productivity`, `/kpi/quality`, `/kpi/delivery`, `/kpi/equipment-oee`, `/kpi/trends`, `/kpi/management` |
| 신규 컴포넌트 | `KPIGauge` (원형 게이지, 달성률 %), `TrendLineChart` (Recharts 기반, 목표선 오버레이), `TargetActualBar` (수평 바, 목표/실적 이중 표시), `KPITable` (조건부 색상 서식, 정렬) |
| 재사용 컴포넌트 | `SummaryCard`, `FilterBar`, `DataTable`, `SegmentControl`, `StatusBadge`, `PageHeader` (M2~M6 기존 컴포넌트) |
| 상태 관리 | React Query (`useQuery`) — 5분 staleTime, Redis 캐시와 동기화 |
| 기간 필터 | `SegmentControl` (이번달/지난달/이번분기) + DateRangePicker (직접 입력) |
| 데이터 패칭 | `lib/api/endpoints/kpi.ts` 서비스 레이어 신규 생성 |

### Backend

| 항목 | 내용 |
|------|------|
| 라우터 파일 | `backend/app/routers/kpi.py` 신규 생성 |
| 집계 DB | PostgreSQL — `process_records`, `process_alarms`, `equipment_logs`, `orders` 테이블 JOIN 집계 |
| 캐시 전략 | Redis — KPI 집계 결과 TTL 5분 (`kpi:summary:{period}`, `kpi:trend:{type}:{period}`) |
| 스텁 제거 | `stub.py`의 `/kpis/summary`, `/kpis/trend` 2개 스텁 제거 후 `kpi.py`로 이전 |
| 인증/인가 | RBAC: executive·manager·quality_mgr·operator 조회 가능, system_admin만 목표값 수정 가능 |

### API 엔드포인트

| 엔드포인트 | 메서드 | 기능 |
|------------|--------|------|
| `/api/v1/kpi/summary` | GET | 전체 KPI 달성률 요약 (5개 카테고리, Redis 5분 캐시) |
| `/api/v1/kpi/productivity` | GET | 생산성 KPI 집계 (리드타임, 가동률, 기간 필터) |
| `/api/v1/kpi/quality` | GET | 품질 KPI 집계 (불량률, 합격률, 클레임률, 공정별) |
| `/api/v1/kpi/delivery` | GET | 납기준수율 집계 (월별, 고객별 필터) |
| `/api/v1/kpi/equipment-oee` | GET | 설비별 OEE 집계 (가용률×성능률×품질률) |
| `/api/v1/kpi/trend` | GET | KPI 유형별 시계열 추이 (기간·집계단위 파라미터) |
| `/api/v1/kpi/targets` | GET | KPI 목표값 목록 조회 |
| `/api/v1/kpi/targets` | POST | KPI 목표값 신규 등록 (system_admin) |
| `/api/v1/kpi/targets/{id}` | PUT | KPI 목표값 수정 (system_admin, 이력 기록) |

### DB 스키마

| 테이블/뷰 | 유형 | 목적 |
|-----------|------|------|
| `kpi_targets` | PostgreSQL 신규 테이블 | KPI 지표별 목표값 저장 (kpi_type, period_type, target_value, effective_from, effective_to) |
| `v_productivity_kpi` | PostgreSQL View | `process_records` 기반 리드타임·가동률 집계 뷰 |
| `v_quality_kpi` | PostgreSQL View | `process_records` + `process_alarms` 기반 불량률·합격률 집계 뷰 |
| `v_delivery_kpi` | PostgreSQL View | `orders` + `shipments` 테이블 기반 납기준수율 집계 뷰 |

---

## 제약 조건

| 제약 | 내용 |
|------|------|
| 데이터 의존성 | M5(공정관리) 실적 데이터, M4(출하물류) 납기 데이터가 실제 적재되어야 정확한 KPI 산출 가능. 초기에는 Mock 데이터로 동작 |
| ERP 연동 미완료 | 수주·출하 데이터는 이카운트 ERP 연동 완료 전까지 MES 내부 데이터만 사용 |
| API 응답 성능 | 집계 쿼리 응답 시간 < 2초 (캐시 miss 기준), < 200ms (캐시 hit 기준) |
| 집계 기준 | 월 집계는 해당 월 1일 00:00 ~ 말일 23:59:59 KST 기준 |
| 역할 접근 제한 | operator는 담당 라인(line_id 기준) 데이터만 조회 가능 |
| 캐시 무효화 | KPI 목표값 수정 시 관련 Redis 키 즉시 만료 처리 |
| 최소 데이터 요건 | 집계 대상 데이터 0건인 경우 "데이터 없음" 상태 표시 (0% 오표시 방지) |

---

## 완료 기준 (Definition of Done)

| 항목 | 기준 |
|------|------|
| 생산성 KPI 페이지 | `KPIGauge` 3개(리드타임·가동률·공정체류시간) 렌더링, 실 API 데이터 바인딩 |
| 품질 KPI 페이지 | 공정별 불량률 `KPITable` + 클레임 발생률 표시, 기간 필터 동작 |
| 납기준수율 페이지 | 월별 납기준수율 `TargetActualBar` + 60%→80% 목표 대비 현황 표시 |
| 설비 OEE 페이지 | 설비별 OEE `KPITable` (A×P×Q 3분할), 70% 미만 행 빨간색 강조 |
| 추이분석 페이지 | `TrendLineChart` 12개월 추이, 목표선 오버레이, 공정별 필터 동작 |
| KPI 관리 페이지 | `kpi_targets` 테이블 CRUD 동작, system_admin 외 403 반환 |
| Backend kpi.py | 7개 엔드포인트 실 집계 구현, stub.py 스텁 2개 제거 확인 |
| Redis 캐시 | TTL 5분 캐시 동작 확인, 목표값 수정 시 즉시 무효화 확인 |
| RBAC | operator 담당 라인 외 데이터 요청 시 403 반환 확인 |
| MSW Mock | `kpi.json` Mock 데이터 + MSW 핸들러 9개 작성 |
| 성능 | 캐시 miss 시 집계 쿼리 응답 < 2초, 캐시 hit 시 < 200ms |
| Gap Analysis | Match Rate ≥ 90% |

---

## 구현 우선순위

```
Step 1: DB 스키마 (1개 테이블 + 3개 View)
  - Alembic 마이그레이션: kpi_targets 테이블
  - PostgreSQL View 생성: v_productivity_kpi, v_quality_kpi, v_delivery_kpi
  - 산출물: alembic/versions/007_m10_kpi.py

Step 2: Backend — kpi.py 라우터 신규 생성
  - 집계 서비스: services/kpi_service.py (PostgreSQL 집계 + Redis 캐시)
  - 7개 엔드포인트 구현 (summary, productivity, quality, delivery, equipment-oee, trend, targets CRUD)
  - stub.py의 /kpis/summary, /kpis/trend 스텁 2개 제거
  - main.py에 kpi 라우터 등록
  - 산출물: routers/kpi.py, services/kpi_service.py

Step 3: MSW Mock 데이터 및 서비스 레이어
  - mocks/data/kpi.json (5개 KPI 카테고리 샘플 데이터, 12개월 추이 포함)
  - mocks/handlers/kpi.ts (9개 핸들러)
  - lib/api/endpoints/kpi.ts (서비스 레이어)
  - 산출물: 3개 파일

Step 4: 신규 컴포넌트 4개 개발
  - KPIGauge: 원형 게이지 (Recharts RadialBarChart), 달성률 % + 목표값 텍스트 오버레이
  - TrendLineChart: Recharts LineChart 래퍼, 다중 시리즈 + 목표 기준선(ReferenceLine)
  - TargetActualBar: 수평 이중 ProgressBar (목표: 회색, 실적: 컬러), 달성률 배지
  - KPITable: DataTable 확장, 조건부 색상 서식(달성/경고/미달 3단계)
  - 산출물: components/mes/kpi/ 디렉토리 (4개 컴포넌트)

Step 5: Frontend 5개 서브페이지 구현 (placeholder → 완전 구현)
  - /kpi/productivity: KPIGauge×3 + SummaryCard + FilterBar
  - /kpi/quality: KPITable(공정별 불량률) + SummaryCard(합격률·클레임률)
  - /kpi/delivery: TargetActualBar(월별 납기준수율) + 고객별 필터
  - /kpi/equipment-oee: KPITable(설비별 OEE 3분할) + 설비 상세 링크
  - /kpi/trends: TrendLineChart + 기간·KPI 유형 필터 + SegmentControl
  - /kpi/management: 목표값 설정 폼 (system_admin 전용, RBAC Guard)
  - 산출물: 5개 page.tsx 완전 구현

Step 6: E2E 연결 확인 및 성능 검증
  - Redis 캐시 TTL 동작 확인 (5분 후 자동 만료)
  - 캐시 miss/hit 응답 시간 측정
  - RBAC 권한 테스트 (role별 접근 시나리오)
  - 산출물: pytest 테스트 커버리지 ≥ 80% (kpi_service.py)
```

---

## 추정 공수

| 영역 | 작업 | 추정 |
|------|------|------|
| Backend | DB 마이그레이션 + 3개 View | 1h |
| Backend | kpi.py 라우터 + kpi_service.py (7 EP + 집계 쿼리) | 3h |
| Mock | kpi.json + MSW 핸들러 9개 + 서비스 레이어 | 1h |
| Frontend | 신규 컴포넌트 4개 (KPIGauge, TrendLineChart, TargetActualBar, KPITable) | 3h |
| Frontend | 5개 페이지 + 1개 관리 페이지 구현 | 3h |
| 테스트 | 성능 검증 + RBAC 테스트 + Gap 분석 | 1h |
| **합계** | | **12h** |

---

## 관련 문서

- 기능 명세: `docs/spec.md` — 모듈 10 (p. 431~454)
- 공정관리 KPI 소스 데이터: `docs/01-plan/features/m5-main.plan.md`
- 설비 OEE 데이터: M5 `equipment_logs`, `process_alarms` 테이블
- 납기 데이터: M4 `orders`, `shipments` 테이블
- 사용자/RBAC: `docs/01-plan/features/m6-user-management.plan.md`
- Design (다음 단계): `docs/02-design/features/m10-kpi.design.md`

---

## Version History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0 | 2026-06-08 | 초안 — placeholder 3개 페이지 → 5개 완전 구현, kpi.py 라우터 신규, Redis 캐시 전략 | Product Manager |
