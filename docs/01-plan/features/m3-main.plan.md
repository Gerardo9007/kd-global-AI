# Plan: m3-main (수주견적AI관리)
> KD Global Tec MES — M3 수주견적AI관리 완전 구현
> 작성일: 2026-06-07 | 레벨: Dynamic
> 참조: `docs/01-plan/features/m3-cad-integration.plan.md`, `docs/02-design/api/m3-m4.md`

---

## 1. 목표 (Goal)

현재 WARN(55점) 상태인 M3 수주견적AI관리를 완전 구현하여 PASS(≥90점)를 달성한다.

CAD 도면 업로드 → AI 도면인식(YOLO v8 Mock) → BOM 자동생성 → 자동견적(XGBoost Mock) →
견적 승인 워크플로우까지 8개 페이지 전 레이어(Frontend + Backend + DB)를 실 동작하도록 완성한다.

**목표 지표**
- 현재 55점 → 목표 ≥ 90점 (PASS)
- placeholder 페이지 8개 전부 실 구현 완료
- Backend API 엔드포인트 stub 0개 잔존
- AI Adapter(Mock/실 YOLO) 교체 가능 인터페이스 완성
- 단위 테스트 커버리지 ≥ 80%

---

## 2. 현재 상태 (GAP 분석)

### 현재 placeholder 목록

| 페이지 라우트 | 현황 | 주요 결함 |
|--------------|------|-----------|
| `/quotation/cad-upload` | placeholder | 파일 업로드 UI 없음, presigned URL 미연결 |
| `/quotation/cad-analysis` | placeholder | 분석 진행 상태(스텝 인디케이터) 없음 |
| `/quotation/recognition` | placeholder | AI 인식 결과 Feature 목록 없음, 수동 보정 UI 없음 |
| `/quotation/auto-quote` | placeholder | 자동 견적 결과 카드·라인 테이블 없음 |
| `/quotation/ml-analysis` | placeholder | XGBoost 분석 요인·신뢰도 시각화 없음 |
| `/quotation/bom` | placeholder | BOM 트리·라인 편집·승인 UI 없음 |
| `/quotation/list` | placeholder | 견적 목록 필터·페이지네이션 없음 |
| `/quotation/approval` | placeholder | 견적 승인/반려 워크플로우 없음 |

### 백엔드 현황

| 항목 | 현황 |
|------|------|
| `/api/v1/quotations` | stub (2개 엔드포인트만 존재) |
| `/api/v1/drawings/upload-url` | stub |
| BOM 엔드포인트 | 미구현 |
| AI Adapter | 미구현 |
| Celery 비동기 작업 | 미구현 |
| DB 마이그레이션 | 미실행 |

---

## 3. 범위 (Scope)

### 3.1 Frontend — 8개 서브페이지

| 라우트 | 구현 내용 | 상태 |
|--------|----------|------|
| `/quotation/cad-upload` | 파일 드래그&드롭 업로드(DWG/PDF), 도면 메타 입력 | **신규** |
| `/quotation/cad-analysis` | AI 분석 진행 스텝 인디케이터 (파싱→형상인식→치수추출→완료) | **신규** |
| `/quotation/recognition` | Feature 인식 결과 목록 + 신뢰도 배지 + 수동 보정 모달 | **신규** |
| `/quotation/auto-quote` | 자동 견적 요약 카드 + 견적 라인 테이블 + 이윤율 편집 | **신규** |
| `/quotation/ml-analysis` | XGBoost 요인 분석 차트 (재료비·가공비·이윤 비중) | **신규** |
| `/quotation/bom` | BOM 계층 트리 테이블 + 라인 편집 + 공정 라우팅 뷰 | **신규** |
| `/quotation/list` | 견적 목록 (상태·고객사·날짜 필터, 페이지네이션) | **신규** |
| `/quotation/approval` | 견적 제출·승인·반려 워크플로우 패널 | **신규** |

### 3.2 Frontend — 신규 컴포넌트

| 컴포넌트 | 경로 | 기능 |
|----------|------|------|
| `CadUploadZone` | `components/mes/quotation/CadUploadZone.tsx` | 드래그&드롭 파일 업로드 + 진행 표시 |
| `AnalysisStepIndicator` | `components/mes/quotation/AnalysisStepIndicator.tsx` | AI 분석 4단계 진행 표시 |
| `FeatureTable` | `components/mes/quotation/FeatureTable.tsx` | 인식 Feature 목록 + 신뢰도 배지 + 보정 버튼 |
| `FeatureCorrectionModal` | `components/mes/quotation/FeatureCorrectionModal.tsx` | Feature 수동 보정 폼 (MESModal 래핑) |
| `QuoteLineTable` | `components/mes/quotation/QuoteLineTable.tsx` | 견적 라인 테이블 (단가·수량·합계 편집) |
| `BomTreeTable` | `components/mes/quotation/BomTreeTable.tsx` | BOM 계층 트리 테이블 (확장/축소) |
| `ApprovalPanel` | `components/mes/quotation/ApprovalPanel.tsx` | 제출·승인·반려 버튼 + 이력 타임라인 |
| `ConfidenceBadge` | `components/mes/quotation/ConfidenceBadge.tsx` | AI 신뢰도 색상 배지 (≥0.9 green / 0.7~0.9 yellow / <0.7 red) |

### 3.3 Backend — 실 API 구현

| 엔드포인트 | 메서드 | 기능 |
|------------|--------|------|
| `/api/v1/drawings/upload-url` | POST | presigned URL 발급 (MinIO/S3) |
| `/api/v1/drawings/{id}/analyze` | POST | AI 분석 비동기 시작 (job_id 반환) |
| `/api/v1/drawings/{id}/status` | GET | 분석 상태 폴링 (단계·진행률) |
| `/api/v1/drawings/{id}/features` | GET | Feature 목록 조회 |
| `/api/v1/drawings/{id}/features/{fid}` | PATCH | Feature 수동 보정 (감사로그 기록) |
| `/api/v1/drawings/{id}/features/{fid}` | DELETE | Feature 삭제 |
| `/api/v1/quotations` | GET | 견적 목록 (필터·페이지네이션) |
| `/api/v1/quotations` | POST | 견적 자동산출 요청 (XGBoost Mock) |
| `/api/v1/quotations/{id}` | GET | 견적 상세 조회 |
| `/api/v1/quotations/{id}` | PATCH | 견적 수정 (이윤율·단가, 버전관리) |
| `/api/v1/quotations/{id}` | DELETE | 견적 삭제 |
| `/api/v1/quotations/{id}/similar` | GET | 유사 견적 사례 (Redis 캐시) |
| `/api/v1/quotations/{id}/export` | POST | 견적서 PDF 출력 (DRAFT 워터마크) |
| `/api/v1/quotations/{id}/submit` | POST | 견적 제출 |
| `/api/v1/quotations/{id}/approve` | POST | 견적 승인 (이윤율 < 15% 시 사유 필수) |
| `/api/v1/quotations/{id}/reject` | POST | 견적 반려 (사유 필수) |
| `/api/v1/quotations/{id}/bom` | POST | BOM 자동생성 |
| `/api/v1/boms/{id}` | GET | BOM 상세 조회 |
| `/api/v1/boms/{id}` | PATCH | BOM 수정 |
| `/api/v1/boms/{id}/approve` | POST | BOM 승인 (이후 버전 잠금) |
| `/api/v1/boms/{id}/routing` | GET | 공정 라우팅 제안 조회 |

### 3.4 DB 스키마

| 테이블 | DB | 주요 컬럼 |
|--------|-----|-----------|
| `cad_files` | PostgreSQL | id, drawing_no, format(DWG/PDF), file_size, s3_key, uploader_id, status, uploaded_at |
| `quotations` | PostgreSQL | id, cad_file_id, customer, title, status, total_cost, profit_rate, version, approved_by, approved_at, created_at |
| `quotation_lines` | PostgreSQL | id, quotation_id, item_name, material_cost, process_cost, qty, unit_price, subtotal |
| `bom_items` | PostgreSQL | id, quotation_id, parent_id, part_no, part_name, material, qty, unit, process, version, is_locked |
| `feature_corrections` | PostgreSQL | id, drawing_id, feature_id, corrector_id, original_value, corrected_value, reason, corrected_at |
| `ai_analysis_jobs` | PostgreSQL | id, drawing_id, status, step, progress, started_at, completed_at, error_msg |
| `drawing_features` | MongoDB | drawing_id, features[{type, dimensions, material, confidence}], analyzed_at, model_version |

### Out of Scope

- 실 Autodesk Forge/APS API 연동 (API 키 확보 후 별도 이터레이션)
- 실 YOLO v8 모델 학습 및 추론 서버
- 실 XGBoost 모델 학습
- SHAP 영향요인 분석 (`/api/v1/quotations/{id}/shap`)
- 수주 → 생산계획 M5 자동 연계
- CAD 도면 인터랙티브 뷰어 (오버레이 UI)
- AWS S3 프로덕션 배포

---

## 4. 요구사항 (Requirements)

### 4.1 CAD 업로드 (cad-upload)

| ID | 요구사항 |
|----|---------|
| R-M3-1 | DWG/PDF 파일 드래그&드롭 업로드 지원, 최대 파일 크기 100MB |
| R-M3-2 | 업로드 전 presigned URL 발급 → 클라이언트 직접 S3/MinIO 전송 |
| R-M3-3 | 업로드 완료 후 도면번호·고객사·설명 메타데이터 저장 |

### 4.2 AI 도면 분석 (cad-analysis / recognition)

| ID | 요구사항 |
|----|---------|
| R-M3-4 | 분석 비동기 시작 → job_id 반환, 4단계 진행 상태 폴링(2초 간격) |
| R-M3-5 | AnalysisStepIndicator로 파싱 → 형상인식 → 치수추출 → 완료 단계 시각화 |
| R-M3-6 | Mock AI 결과: Feature 목록(형상타입·치수·재질·신뢰도) 반환 |
| R-M3-7 | 신뢰도 < 0.7인 Feature에 ConfidenceBadge(red) + "확인 필수" 경고 표시 (BR-2) |
| R-M3-8 | Feature 수동 보정: 보정자·시각·사유 이력을 `feature_corrections` 테이블에 기록 (BR-6) |

### 4.3 자동 견적 (auto-quote / ml-analysis)

| ID | 요구사항 |
|----|---------|
| R-M3-9 | Mock XGBoost로 재료비·가공비·이윤 항목별 견적 자동산출 |
| R-M3-10 | AI 정확도 ±5% 초과 시 응답에 `accuracy_status: review_required` 포함 (BR-1) |
| R-M3-11 | 이윤율·단가 수동 조정 가능, 수정 시 새 버전으로 분기 저장 (BR-7) |
| R-M3-12 | 유사 견적 사례 최대 5건 조회 (Redis 캐시, TTL 1시간) |

### 4.4 BOM (bom)

| ID | 요구사항 |
|----|---------|
| R-M3-13 | BOM 자동생성 Mock: 도면 Feature 기반 계층 부품 목록 생성 |
| R-M3-14 | BomTreeTable로 부품 계층 구조 표시 (최대 3단계), 라인별 수량·공정 편집 |
| R-M3-15 | BOM 승인 후 버전 잠금 (`is_locked=true`), 수정 불가 (BR-5, BR-7) |

### 4.5 견적 승인 (list / approval)

| ID | 요구사항 |
|----|---------|
| R-M3-16 | 견적 목록: 상태(draft/submitted/approved/rejected)·고객사·날짜 필터 |
| R-M3-17 | ApprovalPanel: 제출 → 승인/반려 워크플로우, 각 단계 이력 타임라인 |
| R-M3-18 | 이윤율 < 15% 승인 시 사유 입력 필수 (BR-4) |
| R-M3-19 | 반려 시 사유 입력 필수, 반려 사유 승인 패널에 표시 |
| R-M3-20 | status != approved인 견적의 PDF 출력 시 "DRAFT" 워터마크 강제 적용 (BR-3) |

---

## 5. 기술 결정 (Technical Decisions)

### 재사용 컴포넌트 (기존)

| 컴포넌트 | 활용 위치 |
|----------|----------|
| `DataTable` | `/quotation/list` 견적 목록, `/quotation/bom` BOM 라인 |
| `FilterBar` | `/quotation/list` 상태·고객사·날짜 필터 |
| `BarChart` | `/quotation/ml-analysis` 비용 항목 비중 차트 |
| `LineChart` | `/quotation/ml-analysis` 유사 견적 비용 추이 |
| `SummaryCard` | `/quotation/auto-quote` 총액·이윤율·재료비·가공비 요약 |
| `StatusBadge` | 견적 상태(draft/submitted/approved/rejected) 배지 |
| `AIChat` | 필요 시 견적 AI Agent 패널 |
| `MESModal` | `FeatureCorrectionModal`, `ApprovalPanel` 내 확인 다이얼로그 |
| `PageHeader` | 모든 페이지 헤더 |
| `AlertBanner` | 저신뢰 Feature 경고, 승인 필요 알림 |
| `SegmentControl` | `/quotation/ml-analysis` 분석 기간 선택 |

### 신규 컴포넌트

| 컴포넌트 | 신규 이유 |
|----------|----------|
| `CadUploadZone` | 파일 드래그&드롭 + presigned URL 업로드 플로우는 기존 컴포넌트에 없음 |
| `AnalysisStepIndicator` | AI 분석 4단계 실시간 진행 표시 전용 UI |
| `FeatureTable` | 신뢰도 배지 + 인라인 보정 버튼이 결합된 특화 테이블 |
| `FeatureCorrectionModal` | 보정 이력(사유·보정자·시각) 기록 폼 |
| `QuoteLineTable` | 견적 라인 인라인 편집 + 합계 자동 계산 |
| `BomTreeTable` | 계층 트리 확장/축소 + 잠금 상태 표시 |
| `ApprovalPanel` | 제출→승인→반려 상태 머신 UI + 이력 타임라인 |
| `ConfidenceBadge` | AI 신뢰도 수치 기반 3단계 색상 배지 |

### 주요 아키텍처 결정

| 결정 | 내용 | 이유 |
|------|------|------|
| AI Adapter 패턴 | ABC 인터페이스 + Mock 구현체 분리 | 실 YOLO/XGBoost 교체 시 코드 변경 없음 |
| 비동기 분석 | Celery + Redis broker (기존 Redis 재사용) | 대용량 DWG 파일 동기 처리 불가 |
| 오브젝트 스토리지 | MinIO (로컬) — S3 API 호환 | 환경변수 1개(`STORAGE_ENDPOINT`)로 AWS S3 전환 |
| Feature 저장 | 원시 JSON → MongoDB, 정형 메타 → PostgreSQL | 스키마 가변성 vs 정합성 요구 분리 |
| 견적 버전관리 | `version` 필드 + `is_locked` 플래그 | 1차 단순 구현, 전체 버전 트리는 2차 |
| PDF 생성 | ReportLab | 순수 Python, 외부 시스템 의존 없음 |
| 유사 견적 캐시 | Redis (TTL 1시간) | 반복 조회 성능 최적화 |

---

## 6. 구현 순서 (8단계)

```
1. DB 마이그레이션 (006_m3_quotation.py)
   — cad_files, quotations, quotation_lines, bom_items,
     feature_corrections, ai_analysis_jobs 테이블 생성

2. ORM 모델 + Pydantic 스키마
   — backend/app/models/quotation.py
   — backend/app/schemas/quotation.py (요청/응답 Pydantic v2)

3. AI Adapter 레이어
   — backend/app/adapters/base.py (ABC 인터페이스)
   — backend/app/adapters/drawing_analyzer_mock.py
   — backend/app/adapters/quotation_estimator_mock.py
   — backend/app/adapters/bom_generator_mock.py
   — backend/app/tasks/drawing_tasks.py (Celery 비동기 분석)

4. Backend 라우터 구현 (21개 엔드포인트)
   — backend/app/routers/drawings.py
   — backend/app/routers/quotations.py
   — backend/app/routers/boms.py
   — stub.py에서 M3 관련 2개 엔드포인트 제거

5. MSW Mock 데이터 + 핸들러
   — mocks/data/quotation.json (확장)
   — mocks/handlers/quotation.ts (21개 핸들러)
   — mocks/browser.ts에 quotationHandlers 등록

6. 서비스 레이어 (Frontend)
   — lib/api/endpoints/quotation.ts

7. 신규 컴포넌트 8개
   — CadUploadZone, AnalysisStepIndicator, FeatureTable,
     FeatureCorrectionModal, QuoteLineTable, BomTreeTable,
     ApprovalPanel, ConfidenceBadge

8. 8개 페이지 구현
   — cad-upload, cad-analysis, recognition, auto-quote,
     ml-analysis, bom, list, approval
```

---

## 7. 완료 기준 (Done Criteria)

| 항목 | 기준 |
|------|------|
| CAD 업로드 | CadUploadZone에서 DWG/PDF 업로드 → presigned URL 발급 → MinIO 저장 확인 |
| AI 분석 | AnalysisStepIndicator 4단계 진행 표시 → Feature 목록 반환 |
| 신뢰도 경고 | 신뢰도 < 0.7 Feature에 ConfidenceBadge(red) + AlertBanner 표시 (BR-2) |
| Feature 보정 | FeatureCorrectionModal 보정 저장 → feature_corrections 테이블 기록 (BR-6) |
| 자동 견적 | QuoteLineTable 항목별 비용 표시 + SummaryCard 합계 확인 |
| BOM | BomTreeTable 계층 구조 표시 + BOM 승인 후 is_locked=true 확인 (BR-5) |
| 승인 워크플로우 | ApprovalPanel 제출→승인 플로우 + 이윤율 <15% 시 사유 필수 동작 (BR-4) |
| PDF | approved 아닌 견적 PDF에 "DRAFT" 워터마크 확인 (BR-3) |
| 버전관리 | 견적 수정 시 version +1 분기 저장 (BR-7) |
| 백엔드 커버리지 | pytest-cov ≥ 80%, pytest 전체 통과 |
| Gap Score | Match Rate ≥ 90% (WARN 55점 → PASS) |

---

## 8. 추정 공수

| 영역 | 작업 | 추정 |
|------|------|------|
| Backend | DB 마이그레이션 + 모델 + 스키마 | 1.5h |
| Backend | AI Adapter 3종 + Celery Task | 2h |
| Backend | 라우터 21개 엔드포인트 + BR 로직 | 4h |
| Mock | quotation.json + MSW 핸들러 21개 | 1.5h |
| Frontend | 서비스 레이어 (quotation.ts) | 0.5h |
| Frontend | 신규 컴포넌트 8개 | 4h |
| Frontend | 8개 페이지 구현 | 4h |
| 테스트 | 단위 테스트 + 커버리지 | 1.5h |
| **합계** | | **19h** |
