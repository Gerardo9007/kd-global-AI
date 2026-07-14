# Plan: m2-inventory
> KD Global Tec MES — M2 입고재고관리 완전 구현
> 작성일: 2026-06-07 | 레벨: Dynamic

---

## 1. 목표 (Goal)

현재 WARN(45점) 상태인 M2 입고재고관리를 완전 구현한다.
LOT 기반 입고 등록·재고 추적·공급처 품질분석·AI Agent 5개 서브모듈을
Frontend(Next.js) + Backend(FastAPI) 전 레이어에서 실 동작하도록 완성한다.

---

## 2. 배경 (Background)

### 현재 상태 (GAP 분석 결과)
| 항목 | 현황 | 문제 |
|------|------|------|
| `/inventory/receiving` | placeholder | 입고 등록 폼·LOT 목록 없음 |
| `/inventory/materials` | placeholder | 원자재 재고 현황 테이블 없음 |
| `/inventory/suppliers` | placeholder | 공급처 목록·품질점수 없음 |
| `/inventory/history` | placeholder | LOT 이력 추적 뷰 없음 |
| `/inventory/data` | placeholder | 데이터 정합성 검증 UI 없음 |
| `/inventory/supplier-quality` | placeholder | 공급처 품질분석 차트 없음 |
| `/inventory/ai-agent` | placeholder | RAG AI 채팅 UI 없음 |
| 백엔드 API | `POST /receipts`, `GET /inventory` 스텁 2개 | CRUD 전무 |

### 도메인 특성
- **ETO 제조**: 고압반응기·교반기·건조기 주문 제작 → 원자재 LOT 추적 필수
- **입고 시 핵심**: LOT 번호 자동 부여, 규격·중량·공급처 정보 등록
- **품질 연계**: 입고 LOT → 공정 투입 → 최종 제품 추적 (2.2 이력조회)
- **AI 활용**: RAG로 과거 품질 이력·검사 기준 검색 (2.5 AI Agent)

---

## 3. 범위 (Scope)

### 3.1 Frontend — 7개 서브페이지

| 라우트 | 구현 내용 | 상태 |
|--------|----------|------|
| `/inventory/receiving` | 입고 목록 테이블 + 입고 등록 모달 + LOT 배지 | **신규** |
| `/inventory/materials` | 원자재 재고 현황 (재고량·안전재고 경고) | **신규** |
| `/inventory/suppliers` | 공급처 목록 + 평가 점수 카드 | **신규** |
| `/inventory/history` | LOT 기반 이력 타임라인 뷰 | **신규** |
| `/inventory/data` | 데이터 정합성 검증 결과 테이블 | **신규** |
| `/inventory/supplier-quality` | 공급처별 불량률 차트 + 비교 분석 | **신규** |
| `/inventory/ai-agent` | RAG 기반 AI 채팅 (기존 AIChat 컴포넌트 활용) | **신규** |

### 3.2 Frontend — 신규 컴포넌트

| 컴포넌트 | 경로 | 기능 |
|----------|------|------|
| `LotBadge` | `components/mes/inventory/LotBadge.tsx` | LOT 번호 색상 배지 (입고/검사중/합격/불합격) |
| `ReceivingForm` | `components/mes/inventory/ReceivingForm.tsx` | 입고 등록 모달 폼 (LOT·규격·중량·공급처) |
| `StockLevelBar` | `components/mes/inventory/StockLevelBar.tsx` | 재고량 / 안전재고 시각화 바 |
| `SupplierScoreCard` | `components/mes/inventory/SupplierScoreCard.tsx` | 공급처 종합 평가 점수 카드 |
| `LotTimeline` | `components/mes/inventory/LotTimeline.tsx` | LOT 이력 단계별 타임라인 |

### 3.3 Backend — 실 API 구현

| 엔드포인트 | 메서드 | 기능 |
|------------|--------|------|
| `/api/v1/inventory/receipts` | GET | 입고 목록 (LOT·날짜·공급처 필터, 페이지네이션) |
| `/api/v1/inventory/receipts` | POST | 입고 등록 (LOT 자동 부여) |
| `/api/v1/inventory/receipts/{lot_id}` | GET | 단건 조회 |
| `/api/v1/inventory/receipts/{lot_id}` | PUT | 입고 정보 수정 |
| `/api/v1/inventory/materials` | GET | 원자재 재고 목록 (재고량·안전재고·위치) |
| `/api/v1/inventory/materials/{id}` | GET | 자재 단건 + LOT 목록 |
| `/api/v1/inventory/suppliers` | GET | 공급처 목록 + 평가점수 |
| `/api/v1/inventory/suppliers/{id}` | GET | 공급처 상세 + 납품 이력 |
| `/api/v1/inventory/lot/{lot_id}/history` | GET | LOT 이력 타임라인 (입고→공정→출하) |
| `/api/v1/inventory/data-quality` | GET | 데이터 정합성 검증 결과 목록 |
| `/api/v1/inventory/supplier-quality` | GET | 공급처별 품질 통계 (불량률·편차·점수) |
| `/api/v1/inventory/ai-chat` | POST | RAG 기반 AI 질의 (LangChain) |

### 3.4 DB 스키마

| 테이블 | 타입 | 내용 |
|--------|------|------|
| `receipts` | PostgreSQL | lot_id, material_id, supplier_id, quantity_kg, unit, spec, status, received_at, inspector_id |
| `materials` | PostgreSQL | id, code, name, category, unit, safety_stock, current_stock, location |
| `suppliers` | PostgreSQL | id, code, name, contact, score, status |
| `lot_history` | PostgreSQL | id, lot_id, stage, actor_id, note, occurred_at |
| `supplier_quality_stats` | MongoDB | supplier_id, period, defect_rate, delivery_count, avg_score, computed_at |

### Out of Scope
- 실물 바코드/QR 스캔 연동 (Phase 8)
- ERP 자동 동기화 (Phase 9)
- RAG 모델 학습·파인튜닝 (Phase 9)
- 실시간 IoT 중량 센서 연동

---

## 4. 요구사항 (Requirements)

### 4.1 입고관리 (2.1)
| ID | 요구사항 |
|----|---------|
| R-M2-1 | 입고 등록 시 LOT 번호 자동 부여 (형식: `LOT-YYYYMM-NNN`) |
| R-M2-2 | 입고 상태: 입고대기 → 검사중 → 합격/불합격/조건부합격 |
| R-M2-3 | 입고 목록: LOT번호·자재명·공급처·수량·상태·입고일 컬럼 |
| R-M2-4 | 필터: 공급처·상태·날짜범위 복합 필터 |

### 4.2 원자재 이력조회 (2.2)
| ID | 요구사항 |
|----|---------|
| R-M2-5 | LOT 검색으로 입고→공정투입→출하까지 타임라인 표시 |
| R-M2-6 | 이력 단계: 입고등록 / 검사완료 / 공정투입 / 출하완료 |
| R-M2-7 | 품질 이슈 발생 시 영향 LOT 범위 표시 |

### 4.3 입고 데이터관리 (2.3)
| ID | 요구사항 |
|----|---------|
| R-M2-8 | 데이터 정합성 오류 목록 (규칙 위반 건): 수량 음수, 공급처 미등록 등 |
| R-M2-9 | 오류 건 수정 처리 및 이력 보존 |

### 4.4 공급처 품질분석 (2.4)
| ID | 요구사항 |
|----|---------|
| R-M2-10 | 공급처별 불량률 바 차트 (BarChart 컴포넌트 활용) |
| R-M2-11 | 최근 12개월 납품 이력 테이블 |
| R-M2-12 | 종합 평가 점수 (불량률 40% + 납기준수율 30% + 수량정확도 30%) |
| R-M2-13 | 품질 위험 공급처 자동 강조 (불량률 > 5%) |

### 4.5 입고 AI Agent (2.5)
| ID | 요구사항 |
|----|---------|
| R-M2-14 | 자연어 질의: "이 LOT의 과거 품질 이력은?" |
| R-M2-15 | 기존 `AIChat` 컴포넌트 재사용, 엔드포인트만 `/inventory/ai-chat` 으로 변경 |
| R-M2-16 | 질의 이력 세션 내 표시 (MongoDB 저장은 Phase 9) |

---

## 5. 기술 결정 (Technical Decisions)

| 결정 | 내용 | 이유 |
|------|------|------|
| LOT 번호 생성 | 서버에서 `LOT-YYYYMM-{sequence}` 생성 | 중복 방지 + 날짜 추적 |
| 재고량 관리 | `materials.current_stock` 필드 + 트리거 없이 라우터에서 직접 합산 | 단순성 우선 |
| 품질 통계 | MongoDB 집계 (공급처 × 기간 × 불량률) | 비정형 집계에 유리 |
| AI Agent | 기존 `/api/v1/ai-agent/query` 패턴 재사용, `context=inventory` 파라미터 추가 | 일관성 |
| 컴포넌트 재사용 | `BarChart`, `DataTable`, `FilterBar`, `StatusBadge`, `AIChat` 기존 사용 | 신규 최소화 |

---

## 6. 구현 순서 (Implementation Order)

```
1. DB 마이그레이션 (005_m2_inventory) — receipts, materials, suppliers, lot_history
2. ORM 모델 (inventory.py)
3. Pydantic 스키마 (schemas/inventory.py)
4. Backend 라우터 (routers/inventory.py) — 12개 엔드포인트
5. MSW Mock 데이터 (mocks/data/inventory.json) + 핸들러 (handlers/inventory.ts)
6. 서비스 레이어 (lib/api/endpoints/inventory.ts)
7. 신규 컴포넌트 5개 (LotBadge, ReceivingForm, StockLevelBar, SupplierScoreCard, LotTimeline)
8. 7개 페이지 구현 (receiving, materials, suppliers, history, data, supplier-quality, ai-agent)
```

---

## 7. 완료 기준 (Done Criteria)

| 항목 | 기준 |
|------|------|
| 입고 등록 | ReceivingForm에서 등록 → LOT 번호 자동 부여 → 목록 반영 |
| 재고 현황 | StockLevelBar로 안전재고 대비 현재고 시각화 |
| LOT 이력 | LOT 검색 → LotTimeline 4단계 이력 표시 |
| 공급처 품질 | BarChart 불량률 + SupplierScoreCard 종합점수 |
| AI Agent | AIChat 컴포넌트로 자연어 질의 → 응답 표시 |
| Gap Analysis | Match Rate ≥ 90% (WARN 45점 → PASS) |

---

## 8. 추정 공수

| 영역 | 작업 | 추정 |
|------|------|------|
| Backend | DB 마이그레이션 + 모델 + 스키마 + 라우터(12 EP) | 3h |
| Mock | inventory.json + MSW 핸들러(12개) | 1h |
| Frontend | 5개 신규 컴포넌트 | 3h |
| Frontend | 7개 페이지 구현 | 3h |
| 서비스레이어 | lib/api/endpoints/inventory.ts | 0.5h |
| **합계** | | **10.5h** |
