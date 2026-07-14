# Plan: m4-shipment-logistics
> KD Global Tec MES — M4 출하물류관리 완전 구현
> 작성일: 2026-06-07 | 레벨: Dynamic

---

## 1. 목표 (Goal)

현재 WARN(62점) 상태인 M4 출하물류관리를 완전 구현하여 PASS(≥90점)를 달성한다.

출하 계획 수립 → 실적 관리 → 품질 게이트 검사 → 실시간 배송 추적 → AI 물류 최적화
5개 서브모듈을 Frontend(Next.js) + Backend(FastAPI) 전 레이어에서 실 동작하도록 완성한다.

**목표 지표**: WARN 62점 → PASS ≥ 90점 (Match Rate +28점 이상 향상)

---

## 2. 현재 상태 (GAP 분석)

### 현재 상태 (Placeholder 목록)

| 항목 | 현황 | 문제 |
|------|------|------|
| `/shipment/plan` | placeholder | 출하 일정 계획 폼·캘린더 뷰 없음 |
| `/shipment/performance` | placeholder | 납기 준수율 차트·실적 테이블 없음 |
| `/shipment/quality-gate` | placeholder | 출하 전 품질검사 체크리스트 UI 없음 |
| `/shipment/tracking` | placeholder | 실시간 배송 추적 지도·상태 뷰 없음 |
| `/shipment/ai-agent` | placeholder | AI 물류 최적화 채팅 UI 없음 |
| 백엔드 API | `GET /shipments` 스텁 1개 | CRUD 전무, 품질게이트 로직 없음 |
| DB 스키마 | `shipments` 테이블 기본 컬럼만 | `shipment_items`, `quality_checks` 테이블 없음 |
| 납기 준수율 계산 | 미구현 | 계획일 vs 실제 출하일 비교 로직 없음 |
| 출하 전 품질검사 | 미구현 | 체크 항목·합격 기준·게이트 통과 로직 없음 |

### GAP 원인 분석

- 점수 62점: 기본 테이블 구조는 존재하나 비즈니스 로직(품질게이트·납기분석·추적) 전무
- 출하물류는 M2(입고) LOT 연계, M5(공정) 완료 상태 연계가 필요한 크로스모듈 의존성 존재
- AI Agent 통합, 실시간 추적 등 고난도 기능이 미구현 상태로 남아 있음

---

## 3. 범위 (Scope)

### 3.1 Frontend — 5개 서브페이지

| 라우트 | 구현 내용 | 상태 |
|--------|----------|------|
| `/shipment/plan` | 출하 계획 등록·수정·캘린더 뷰 + 출하지시 모달 | **신규 구현** |
| `/shipment/performance` | 납기 준수율 LineChart + 월별 실적 DataTable | **신규 구현** |
| `/shipment/quality-gate` | 출하 전 품질검사 체크리스트 + 게이트 승인/반려 | **신규 구현** |
| `/shipment/tracking` | 실시간 배송 상태 카드 + 단계별 타임라인 추적 | **신규 구현** |
| `/shipment/ai-agent` | AI 물류 최적화 채팅 (AIChat 컴포넌트 재사용) | **신규 구현** |

### 3.2 Frontend — 신규 컴포넌트

| 컴포넌트 | 경로 | 기능 |
|----------|------|------|
| `ShipmentForm` | `components/mes/shipment/ShipmentForm.tsx` | 출하 계획 등록·수정 모달 폼 |
| `DeliveryTimeline` | `components/mes/shipment/DeliveryTimeline.tsx` | 출하 단계별 타임라인 (계획→검사→출고→배송→완료) |
| `QualityGateChecklist` | `components/mes/shipment/QualityGateChecklist.tsx` | 품질검사 항목 체크리스트 + 게이트 통과 판정 |
| `TrackingStatusCard` | `components/mes/shipment/TrackingStatusCard.tsx` | 건별 배송 현황 카드 (상태·위치·예상도착) |
| `DeliveryRateGauge` | `components/mes/shipment/DeliveryRateGauge.tsx` | 납기 준수율 게이지 (목표 대비 실적 시각화) |

### 3.3 Backend — 실 API 구현 (14개 엔드포인트)

| 엔드포인트 | 메서드 | 기능 |
|------------|--------|------|
| `/api/v1/shipments` | GET | 출하 목록 (상태·날짜·고객사 필터, 페이지네이션) |
| `/api/v1/shipments` | POST | 출하 계획 등록 |
| `/api/v1/shipments/{id}` | GET | 출하 단건 조회 (품목 포함) |
| `/api/v1/shipments/{id}` | PUT | 출하 정보 수정 |
| `/api/v1/shipments/{id}/items` | GET | 출하 품목 목록 |
| `/api/v1/shipments/{id}/items` | POST | 출하 품목 추가 |
| `/api/v1/shipments/{id}/dispatch` | POST | 출하 실행 (planned → dispatched 상태 전환) |
| `/api/v1/shipments/{id}/complete` | POST | 배송 완료 처리 |
| `/api/v1/shipments/{id}/quality-check` | GET | 품질 게이트 검사 결과 조회 |
| `/api/v1/shipments/{id}/quality-check` | POST | 품질 게이트 검사 항목 제출 |
| `/api/v1/shipments/{id}/tracking` | GET | 배송 추적 이력 조회 |
| `/api/v1/shipments/performance` | GET | 납기 준수율 통계 (period: 3m/6m/12m) |
| `/api/v1/shipments/summary` | GET | 출하 현황 요약 (KPI 4종) |
| `/api/v1/shipments/ai-chat` | POST | AI 물류 최적화 질의 (RAG) |

### 3.4 DB 스키마

| 테이블 | 타입 | 주요 컬럼 |
|--------|------|----------|
| `shipments` | PostgreSQL | id, shipment_no, order_id, customer_id, planned_date, actual_date, status, carrier, tracking_no, destination |
| `shipment_items` | PostgreSQL | id, shipment_id, product_id, lot_id, quantity, unit, weight_kg, note |
| `quality_checks` | PostgreSQL | id, shipment_id, check_type, item_name, result, inspector_id, checked_at, note |
| `shipment_tracking` | MongoDB | shipment_id, events[ ], current_location, estimated_arrival, updated_at |
| `delivery_performance` | MongoDB | period, customer_id, total_count, on_time_count, on_time_rate, avg_delay_days, computed_at |

### Out of Scope

- 실물 GPS 단말 연동 (Phase 8)
- 운송사 API 자동 연계 (Phase 9 — FedEx/DHL/로젠)
- 전자 서명 기반 인수증 처리 (Phase 8)
- ERP 출하전표 자동 동기화 (Phase 9)
- 실시간 WebSocket 위치 업데이트 (Phase 8)

---

## 4. 요구사항 (Requirements)

### 4.1 출하 계획 관리 (4.1)

| ID | 요구사항 |
|----|---------|
| R-M4-1 | 출하 계획 등록: 수주번호·고객사·품목·계획출하일·배송지·운송사 입력 |
| R-M4-2 | 출하번호 자동 부여: `SHP-YYYYMM-{SEQ:03d}` 형식 (서버 생성) |
| R-M4-3 | 출하 상태 흐름: `planned → quality_pending → quality_pass → dispatched → in_transit → delivered` |
| R-M4-4 | 출하 목록: 출하번호·고객사·품목수·계획일·실제출하일·상태·납기준수 컬럼 |
| R-M4-5 | 필터: 고객사·상태·계획출하일 범위 복합 필터 |

### 4.2 납기 실적 관리 (4.2)

| ID | 요구사항 |
|----|---------|
| R-M4-6 | 월별 납기 준수율 LineChart 표시 (목표선 95% 기준선 포함) |
| R-M4-7 | 납기 준수율 계산: `(계획일 내 출하건수 / 전체 출하건수) × 100` |
| R-M4-8 | 납기 지연 분석: 평균 지연일수·최대 지연건·고객사별 지연 빈도 |
| R-M4-9 | 기간 선택 SegmentControl (3개월/6개월/12개월) 제공 |

### 4.3 출하 전 품질 게이트 (4.3)

| ID | 요구사항 |
|----|---------|
| R-M4-10 | 출하 전 필수 품질 검사 항목 체크리스트 제공 (외관·치수·기밀·도장·서류) |
| R-M4-11 | 전체 항목 PASS 시에만 출하 실행 버튼 활성화 (게이트 잠금 로직) |
| R-M4-12 | 품질 검사 결과 이력 저장 및 조회 (검사자·일시·항목별 결과) |
| R-M4-13 | 불합격 항목 발생 시 AlertBanner로 출하 차단 알림 표시 |

### 4.4 실시간 배송 추적 (4.4)

| ID | 요구사항 |
|----|---------|
| R-M4-14 | 출하별 배송 단계 타임라인: 출고→픽업→운송중→도착지→인도완료 |
| R-M4-15 | TrackingStatusCard로 현재 위치·예상 도착일·지연 여부 표시 |

### 4.5 AI 물류 최적화 Agent (4.5)

| ID | 요구사항 |
|----|---------|
| R-M4-16 (보조) | 자연어 질의: "이번 달 납기 지연 위험 건은?" / "최적 운송사 추천은?" |
| R-M4-17 (보조) | 기존 `AIChat` 컴포넌트 재사용, 엔드포인트 `/shipments/ai-chat` 로 변경 |

---

## 5. 기술 결정 (Technical Decisions)

### 5.1 재사용 컴포넌트 (기존)

| 컴포넌트 | 활용 위치 | 비고 |
|----------|----------|------|
| `DataTable` | plan, performance, quality-gate 페이지 | 정렬·페이지네이션 |
| `FilterBar` | plan 페이지 (고객사·상태·날짜) | 복합 필터 |
| `LineChart` | performance 페이지 (납기 준수율 추이) | 목표선 95% 포함 |
| `BarChart` | performance 페이지 (고객사별 지연건수) | 비교 분석 |
| `SummaryCard` | plan, performance 페이지 (KPI 4종) | 오늘 출하 예정/지연/완료/준수율 |
| `StatusBadge` | plan, tracking 페이지 (출하 상태 표시) | 6단계 색상 매핑 |
| `AIChat` | ai-agent 페이지 | endpoint만 `/shipments/ai-chat` 변경 |
| `MESModal` | ShipmentForm 베이스 | 기존 모달 패턴 동일 |
| `PageHeader` | 전 페이지 공통 | 타이틀 + 액션 버튼 |
| `AlertBanner` | quality-gate 페이지 | 출하 차단 알림 |
| `SegmentControl` | performance 페이지 | 기간 선택 (3/6/12개월) |

### 5.2 신규 컴포넌트

| 컴포넌트 | 신규 사유 |
|----------|----------|
| `ShipmentForm` | 출하 계획 등록 전용 필드셋 (수주 연계, 품목 다중 추가) — 기존 폼과 구조 상이 |
| `DeliveryTimeline` | 6단계 출하 상태 타임라인 — LotTimeline(M2)과 단계 정의 상이 |
| `QualityGateChecklist` | 체크리스트 + 게이트 잠금 로직 — 일반 DataTable로 표현 불가 |
| `TrackingStatusCard` | 배송 위치·예상도착·지연여부 카드 — SupplierScoreCard와 정보 구조 상이 |
| `DeliveryRateGauge` | 납기 준수율 게이지 (목표 대비 실적, 반원형 게이지) — 기존 차트와 상이 |

### 5.3 핵심 설계 결정

| 결정 | 내용 | 이유 |
|------|------|------|
| 출하번호 생성 | 서버에서 `SHP-YYYYMM-{SEQ:03d}` 생성 | 중복 방지 + M2 LOT 패턴 일관성 |
| 품질 게이트 잠금 | `quality_checks` 전 항목 `result='pass'` 확인 후 dispatch 허용 | 출하 전 품질 보증 강제화 |
| 납기 준수율 | `delivery_performance` MongoDB 집계 (기간별 사전 계산) | 실시간 SQL 집계 부하 회피 |
| 배송 추적 이력 | MongoDB `shipment_tracking` (이벤트 배열 append) | 비정형 이벤트 로그에 유리 |
| AI Agent | 기존 `/api/v1/ai-agent/query` 패턴 재사용, `context=shipment` 파라미터 | M2 패턴 일관성 |
| StatusBadge 매핑 | `planned→pending`, `quality_pending→info`, `quality_pass→approved`, `dispatched→warning`, `in_transit→info`, `delivered→approved` | 기존 StatusType 재사용 |

---

## 6. 구현 순서 (8단계)

```
Step 1: DB 마이그레이션 (006_m4_shipments.py)
        — shipments, shipment_items, quality_checks 테이블 생성
        — 시드: 출하 3건 (delivered 1, in_transit 1, quality_pending 1)

Step 2: ORM 모델 (backend/app/models/shipment.py)
        — Shipment, ShipmentItem, QualityCheck 클래스
        — Shipment.items, Shipment.quality_checks relationship

Step 3: Pydantic 스키마 (backend/app/schemas/shipment.py)
        — ShipmentCreate / ShipmentUpdate / ShipmentOut
        — ShipmentItemCreate / ShipmentItemOut
        — QualityCheckCreate / QualityCheckOut
        — DeliveryPerformanceOut / AiChatRequest / AiChatResponse

Step 4: Backend 라우터 (backend/app/routers/shipment.py)
        — 14개 엔드포인트 구현
        — dispatch 시 quality_checks 게이트 검증 로직 포함
        — main.py에 shipment 라우터 등록

Step 5: MSW Mock 데이터 + 핸들러
        — mocks/data/shipment.json (출하 5건, 품목, 품질검사, 추적 이벤트)
        — mocks/handlers/shipment.ts (14개 핸들러)
        — mocks/browser.ts에 shipmentHandlers 등록

Step 6: 서비스 레이어 (frontend/src/lib/api/endpoints/shipment.ts)
        — shipmentApi 객체 (14개 메서드)

Step 7: 신규 컴포넌트 5개
        — ShipmentForm.tsx (MESModal 기반 출하 등록 폼)
        — DeliveryTimeline.tsx (6단계 타임라인)
        — QualityGateChecklist.tsx (체크리스트 + 게이트 잠금)
        — TrackingStatusCard.tsx (배송 현황 카드)
        — DeliveryRateGauge.tsx (납기 준수율 게이지)

Step 8: 5개 페이지 구현
        — /shipment/plan (출하 계획 목록 + ShipmentForm 모달)
        — /shipment/performance (LineChart + DeliveryRateGauge + DataTable)
        — /shipment/quality-gate (QualityGateChecklist + AlertBanner)
        — /shipment/tracking (TrackingStatusCard 그리드 + DeliveryTimeline)
        — /shipment/ai-agent (AIChat, endpoint: /api/v1/shipments/ai-chat)
```

---

## 7. 완료 기준 (Done Criteria)

| 항목 | 기준 |
|------|------|
| 출하 계획 등록 | ShipmentForm에서 등록 → 출하번호 자동 부여 → 목록 반영 |
| 납기 준수율 | LineChart에 월별 준수율 + 95% 기준선 표시 |
| 품질 게이트 | 미검사/불합격 항목 존재 시 출하 버튼 비활성화, 전 항목 PASS 시 활성화 |
| 배송 추적 | DeliveryTimeline 6단계 + TrackingStatusCard 현황 표시 |
| AI Agent | AIChat에서 물류 관련 자연어 질의 → 응답 표시 |
| Gap Analysis | Match Rate ≥ 90% (WARN 62점 → PASS) |

---

## 8. 추정 공수

| 영역 | 작업 | 추정 |
|------|------|------|
| Backend | DB 마이그레이션 + 모델 + 스키마 + 라우터(14 EP) + 품질게이트 로직 | 3.5h |
| Mock | shipment.json + MSW 핸들러(14개) | 1h |
| Frontend | 5개 신규 컴포넌트 | 3.5h |
| Frontend | 5개 페이지 구현 | 2.5h |
| 서비스레이어 | lib/api/endpoints/shipment.ts | 0.5h |
| **합계** | | **11h** |

---

## 부록: 주요 스키마 상세

### shipments 테이블

```python
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("shipment_no",   String(30), unique=True, nullable=False)  # SHP-YYYYMM-001
Column("order_id",      UUID,    ForeignKey("orders.id"), nullable=True)
Column("customer_id",   UUID,    ForeignKey("customers.id"), nullable=False)
Column("planned_date",  Date,    nullable=False)
Column("actual_date",   Date,    nullable=True)
Column("status",        String(30), default="planned")
# planned / quality_pending / quality_pass / dispatched / in_transit / delivered / cancelled
Column("carrier",       String(100), nullable=True)
Column("tracking_no",   String(100), nullable=True)
Column("destination",   String(300), nullable=False)
Column("note",          Text,    nullable=True)
Column("created_at",    TIMESTAMP(timezone=True), server_default="NOW()")
```

### shipment_items 테이블

```python
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("shipment_id",   UUID,    ForeignKey("shipments.id"), nullable=False)
Column("product_id",    UUID,    ForeignKey("products.id"), nullable=True)
Column("lot_id",        String(30), nullable=True)   # M2 LOT 연계
Column("item_name",     String(200), nullable=False)
Column("quantity",      Float,   nullable=False)
Column("unit",          String(20), default="ea")
Column("weight_kg",     Float,   nullable=True)
Column("note",          Text,    nullable=True)
```

### quality_checks 테이블

```python
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("shipment_id",   UUID,    ForeignKey("shipments.id"), nullable=False)
Column("check_type",    String(50), nullable=False)
# appearance(외관) / dimension(치수) / pressure(기밀) / coating(도장) / document(서류)
Column("item_name",     String(200), nullable=False)
Column("standard",      String(300), nullable=True)   # 합격 기준 설명
Column("result",        String(20),  default="pending")  # pending / pass / fail
Column("inspector_id",  UUID,    ForeignKey("users.id"), nullable=True)
Column("checked_at",    TIMESTAMP(timezone=True), nullable=True)
Column("note",          Text,    nullable=True)
```

### Pydantic 주요 스키마

```python
class ShipmentCreate(BaseModel):
    order_id: Optional[str] = None
    customer_id: str
    planned_date: date
    destination: str
    carrier: Optional[str] = None
    note: Optional[str] = None
    items: list[ShipmentItemCreate] = []

class ShipmentOut(BaseModel):
    id: str
    shipment_no: str
    customer_name: str
    planned_date: str
    actual_date: Optional[str]
    status: str
    carrier: Optional[str]
    tracking_no: Optional[str]
    destination: str
    item_count: int
    is_on_time: Optional[bool]   # actual_date <= planned_date

class QualityCheckOut(BaseModel):
    id: str
    check_type: str
    item_name: str
    standard: Optional[str]
    result: str   # pending / pass / fail
    inspector_name: Optional[str]
    checked_at: Optional[str]
    note: Optional[str]

class DeliveryPerformanceOut(BaseModel):
    period: str            # "2026-06" 형식
    total_count: int
    on_time_count: int
    on_time_rate: float    # %
    avg_delay_days: float
    target_rate: float     # 95.0 고정
```

### shipmentApi 서비스 레이어

```typescript
export const shipmentApi = {
  list:           (params?)       => apiClient.get('/shipments', { params }),
  create:         (body)          => apiClient.post('/shipments', body),
  get:            (id)            => apiClient.get(`/shipments/${id}`),
  update:         (id, body)      => apiClient.put(`/shipments/${id}`, body),
  listItems:      (id)            => apiClient.get(`/shipments/${id}/items`),
  addItem:        (id, body)      => apiClient.post(`/shipments/${id}/items`, body),
  dispatch:       (id)            => apiClient.post(`/shipments/${id}/dispatch`),
  complete:       (id)            => apiClient.post(`/shipments/${id}/complete`),
  getQuality:     (id)            => apiClient.get(`/shipments/${id}/quality-check`),
  submitQuality:  (id, body)      => apiClient.post(`/shipments/${id}/quality-check`, body),
  getTracking:    (id)            => apiClient.get(`/shipments/${id}/tracking`),
  getPerformance: (period?)       => apiClient.get('/shipments/performance', { params: { period } }),
  getSummary:     ()              => apiClient.get('/shipments/summary'),
  aiChat:         (body)          => apiClient.post('/shipments/ai-chat', body),
}
```
