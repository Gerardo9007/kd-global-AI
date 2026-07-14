# KD Global Tec MES — 개발 진행 현황

> 마지막 업데이트: 2026-06-08  
> 이 파일만 읽으면 바로 이어서 작업할 수 있도록 작성됨

---

## 1. 프로젝트 개요

**경동글로벌텍 제조AI 특화 스마트공장 MES**  
- 도메인: 금속가공 / 고정밀 산업장비(반응기·교반기·건조기) 주문 제작 (ETO)  
- 레벨: Dynamic  
- 스택: Next.js 14 + TypeScript + FastAPI 0.115 + PostgreSQL 15 + MongoDB 7 + Redis 7 + Docker Compose

### 로컬 실행 방법
```bash
# 백엔드 (4개 컨테이너)
cd backend
docker-compose -f docker-compose.dev.yml up -d

# 마이그레이션 & 시드 (최초 1회)
docker exec -it backend-api-1 alembic upgrade head
docker exec -it backend-api-1 python seed/initial_data.py

# 프론트엔드
cd frontend
npm run dev
```

### 포트 매핑 (로컬 Docker)
| 서비스 | 포트 |
|--------|------|
| FastAPI | 8001 |
| PostgreSQL | 5433 |
| MongoDB | 27018 |
| Redis | 6381 |
| Next.js | 3000 |

### 테스트 계정
| 사번 | 비밀번호 | 역할 |
|------|----------|------|
| EMP001 | Admin1234! | system_admin |
| EMP002 | Manager1234! | manager |
| EMP003 | Worker1234! | worker |
| EMP004 | Viewer1234! | viewer |

---

## 2. Alembic 마이그레이션 체인 (확정)

```
001_initial_schema        roles, users, alarms, dashboard_thresholds
002_m3_quotation_schema   drawings, drawing_analysis_jobs, quotations, bom_items (구)
003_m5_iot_tables         equipment, process_records, equipment_alarms, iot_thresholds
004_admin                 admin 관련 테이블
005_m2_inventory          materials, suppliers, receipts, lot_history
006_m3                    bom_items(v2), quotation_analysis_results
007_m4                    shipments, shipment_items, quality_checks
008_m5                    equipment(v2), equipment_thresholds, equipment_logs, process_records(v2), process_alarms
```

---

## 3. 완료된 인프라 / 공통

| 항목 | 상태 | Match Rate |
|------|------|-----------|
| Design System | ✅ completed | 97% |
| UI Integration (Mock-First) | ✅ completed | 97% |
| Backend Integration (FastAPI) | ✅ completed | 96% |

---

## 4. 10대 기능 모듈 현황

### ✅ M2 입고재고관리 — COMPLETED (95%)

**PDCA**: Plan ✅ → Design ✅ → Do ✅ → Report 대기

**구현 파일**
- `backend/alembic/versions/005_m2_inventory.py` — materials, suppliers, receipts, lot_history
- `backend/app/models/inventory.py`, `schemas/inventory.py`, `routers/inventory.py`
  - LOT 자동생성: `LOT-YYYYMM-{CAT3}-{SEQ:03d}` 서버사이드
  - 13개 엔드포인트 (입고CRUD, 재고, 공급처, LOT이력, 데이터품질, 공급처품질, AI Chat)
- `frontend/src/mocks/data/inventory.json` — receipts(7), materials(8), suppliers(5)
- `frontend/src/mocks/handlers/inventory.ts` — inventoryHandlers (13개)
- `frontend/src/lib/api/endpoints/inventory.ts`
- `frontend/src/components/mes/inventory/` — LotBadge, StockLevelBar, SupplierScoreCard, ReceivingForm, LotTimeline
- `frontend/src/app/(dashboard)/inventory/` — receiving, materials, suppliers, history, data, supplier-quality, ai-agent

---

### ✅ M3 수주견적AI관리 — COMPLETED (97%)

**PDCA**: Plan ✅ → Design ✅ → Do ✅ → Report 대기

**구현 파일**
- `backend/alembic/versions/006_m3.py` — bom_items(v2), quotation_analysis_results
- `backend/app/models/m3.py`, `schemas/m3.py`, `routers/m3.py`
- `frontend/src/mocks/handlers/m3.ts` — m3Handlers
- `frontend/src/lib/api/endpoints/m3.ts`
- `frontend/src/components/mes/m3/` — CADUploader, BOMTable, QuoteResultCard, ApprovalFlow
- `frontend/src/app/(dashboard)/quotation/` — cad-upload, cad-analysis, recognition, auto-quote, ml-analysis, bom, list, approval, impact-analysis

---

### ✅ M4 출하물류관리 — COMPLETED (97%)

**PDCA**: Plan ✅ → Design ✅ → Do ✅ → Report 대기

**구현 파일**
- `backend/alembic/versions/007_m4.py` — shipments, shipment_items, quality_checks
- `backend/app/models/m4.py`, `schemas/m4.py`, `routers/m4.py`
- `frontend/src/mocks/handlers/m4.ts` — shipmentHandlers
- `frontend/src/components/mes/m4/` — ShipmentPlanCard, DeliveryTracker, QualityGateForm, PerformanceChart, ShipmentForm
- `frontend/src/app/(dashboard)/shipment/` — plan, performance, quality-gate, tracking, management, ai-agent

---

### ✅ M5 공정관리 (IoT) — COMPLETED (93%)

**PDCA**: Plan ✅ → Design ✅ → Do ✅ → Report 대기

**구현 파일**
- `backend/alembic/versions/008_m5.py` — equipment, equipment_thresholds, equipment_logs, process_records, process_alarms
- `backend/app/models/m5.py`, `schemas/m5.py`, `routers/m5.py`
- IoT 폴링: `backend/app/services/iot/poller.py`, `ingest_service.py`
- `frontend/src/mocks/handlers/m5.ts` — m5Handlers
- `frontend/src/components/mes/m5/` — ProcessGauge, AlarmList, ProcessTrendChart, AIOptimizationPanel
- `frontend/src/app/(dashboard)/process/` — data-monitoring, data-analysis, ai-agent

---

### ✅ M6 사용자/시스템관리 — REPORTED (97%)

**PDCA**: Plan ✅ → Design ✅ → Do ✅ → Check ✅ → Report ✅

- `docs/04-report/features/m6-user-management.report.md` 생성 완료
- `frontend/src/app/(dashboard)/admin/` — 전체 관리자 페이지
- `backend/app/routers/admin.py` — 사용자/역할/감사로그/알람설정/시스템설정

---

### 🔄 M1 AI 대시보드 — DESIGN COMPLETE → Do 착수 대기

**PDCA**: Plan ✅ → Design ✅ → Do ⏳

- `docs/02-design/features/m1-dashboard.design.md` 생성 완료
- 마이그레이션: `009_m1_dashboard.py` (dashboard_settings, alarm_ack_log + 4개 Materialized View)
- API: 9개 엔드포인트 + WebSocket /ws/alarms, /ws/equipment/{id}
- 컴포넌트: KPICard, AlertBanner, EquipmentGrid, AlarmFeed, ProductionChart, RealtimeGauge, ShipmentStatus

---

### 🔄 M7 기준정보관리 — DESIGN COMPLETE → Do 착수 대기

**PDCA**: Plan ✅ → Design ✅ → Do ⏳

- `docs/02-design/features/m7-master.design.md` 생성 완료
- 마이그레이션: `010_m7_master.py` (6개 마스터 테이블)
- API: Lookup API + CRUD (Redis TTL 60s)
- 컴포넌트: MasterDataTable, CodeEditor, StandardDocViewer

---

### 🔄 M8 데이터관리 — DESIGN COMPLETE → Do 착수 대기

**PDCA**: Plan ✅ → Design ✅ → Do ⏳

- `docs/02-design/features/m8-data-mgmt.design.md` 생성 완료
- 마이그레이션: `011_m8_data_mgmt.py` (4개 테이블 + FTS GIN 인덱스)
- API: ERP 동기화(APScheduler), 전문검색(PostgreSQL tsvector), Excel 다운로드(S3)
- 컴포넌트: DataSearchBar, ExportPanel, ChartBuilder, DigitalThreadTimeline

---

### 🔄 M9 AI Agent 통합관리 — DESIGN COMPLETE → Do 착수 대기

**PDCA**: Plan ✅ → Design ✅ → Do ⏳

- `docs/02-design/features/m9-ai-agent.design.md` 생성 완료
- 마이그레이션: `012_m9_ai_agent.py` (ai_query_history, ai_recommendations)
- API: 6개 엔드포인트, Mock RAG (키워드 매칭), Redis 세션 TTL 30분
- 컴포넌트: UnifiedChat, AnalysisResultCard, DecisionCard, RecommendationList

---

### 🔄 M10 KPI 관리 — DESIGN COMPLETE → Do 착수 대기

**PDCA**: Plan ✅ → Design ✅ → Do ⏳

- `docs/02-design/features/m10-kpi.design.md` 생성 완료
- 마이그레이션: `013_m10_kpi.py` (kpi_targets + 3개 PostgreSQL View)
- API: 9개 엔드포인트 (summary, productivity, quality, delivery, oee, trend, targets CRUD)
- 컴포넌트: KPIGauge, TrendLineChart, TargetActualBar, KPITable (4개 신규)

---

## 5. 전체 진행률

```
완료: 5/10 모듈 (50%) | Design 완료: 5개 모듈 추가 (M1·M7·M8·M9·M10)
평균 Match Rate (완료 모듈): (95+97+97+93+97)/5 = 95.8%  → PASS ✅

M1  ██░░░░░░░░  Design ✅  (Plan ✅ → Design ✅ → Do ⏳)
M2  ██████████  95%  ✅
M3  ██████████  97%  ✅
M4  ██████████  97%  ✅
M5  ██████████  93%  ✅
M6  ██████████  97%  ✅ (보고서 완료)
M7  ██░░░░░░░░  Design ✅  (Plan ✅ → Design ✅ → Do ⏳)
M8  ██░░░░░░░░  Design ✅  (Plan ✅ → Design ✅ → Do ⏳)
M9  ██░░░░░░░░  Design ✅  (Plan ✅ → Design ✅ → Do ⏳)
M10 ██░░░░░░░░  Design ✅  (Plan ✅ → Design ✅ → Do ⏳)
```

---

## 6. 다음에 할 일 (우선순위 순)

### 즉시 가능 — 보고서 생성 (M2~M5)
```
/pdca report m2-inventory
/pdca report m3-main
/pdca report m4-main
/pdca report m5-main
```

### 미개발 모듈 구현 착수 (Design 완료 → Do 단계)
```
/pdca do m1-dashboard         AI 대시보드 구현
/pdca do m7-master            기준정보관리 구현
/pdca do m8-data-mgmt         데이터관리 구현
/pdca do m9-ai-agent          AI Agent 통합관리 구현
/pdca do m10-kpi              KPI 관리 구현
```
> 설계 문서 위치: `docs/02-design/features/m{1,7,8,9,10}-*.design.md`

### 중장기
- Phase 8: 코드 리뷰 & 보안 강화 (OWASP Top 10, Rate Limiting)
- Phase 9: AWS 프로덕션 배포 (ECS, RDS, S3, CloudFront)
- pytest 커버리지 80% 달성 (현재 ~10%)

---

## 7. 컴포넌트 API 주의사항 (재사용 시)

```typescript
// Dialog: @/components/ui/dialog  ← NOT @base-ui/react/dialog
// FilterBar:  extra 아님 → actions 사용
// SummaryCard: label 아님 → title 사용
// BarChart: color/threshold props 없음 → data, height, unit만
// AlertBanner: type prop 없음
// StatusType: 'normal'|'warning'|'critical'|'info'|'approved'|'pending'
// MSW handlers export명:
//   inventory → inventoryHandlers
//   m3       → m3Handlers
//   m4       → shipmentHandlers
//   m5       → m5Handlers
```

---

## 8. 알려진 이슈 & 기술 부채

| 분류 | 내용 | 파일 |
|------|------|------|
| 구조 | 대시보드 캐시/Mock 로직이 라우터에 인라인 | `routers/dashboard.py` |
| 구조 | `deps.py`에서 `get_redis()` 직접 호출 | `core/deps.py` |
| 테스트 | pytest 커버리지 ~10% | `backend/tests/` |
| 보안 | Refresh Token Redis 블랙리스트 미적용 | `routers/auth.py` |
| M4 | m4_router가 `/api/v1`과 `/api/v1/shipment` 두 곳에 중복 등록됨 | `main.py:122-123` |

---

## 9. 핵심 문서 위치

| 문서 | 경로 |
|------|------|
| 프로젝트 소개 | `docs/intro.md` |
| 기능 명세 | `docs/spec.md` |
| API 명세 인덱스 | `docs/02-design/api-spec.md` |
| PDCA 상태 | `docs/.pdca-status.json` |
| M6 완료 보고서 | `docs/04-report/features/m6-user-management.report.md` |
| M2 설계 문서 | `docs/02-design/features/m2-inventory.design.md` |
| M3 설계 문서 | `docs/02-design/features/m3-main.design.md` |
| M4 설계 문서 | `docs/02-design/features/m4-main.design.md` |
| M5 설계 문서 | `docs/02-design/features/m5-main.design.md` |
