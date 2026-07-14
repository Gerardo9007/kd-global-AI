# M8 데이터관리 — Plan

> KD Global Tec MES — 전사 데이터 통합·관리·활용 인프라
> 작성일: 2026-06-08 | 레벨: Dynamic

---

## 목적 및 범위

### 목적

금속가공 ETO 제조 현장에서 발생하는 **ERP(이카운트)·IoT/PLC·공정·품질·출하 데이터를 단일 인프라로 통합**하여, AI 모델 학습 및 경영 의사결정을 위한 신뢰 가능한 데이터 기반을 구축한다.

M1~M7 모듈이 생성한 모든 운영 데이터의 **수집 → 정합성 검증 → 검색 → 시각화 → 내보내기 → AI 학습 데이터 관리** 전 주기를 단일 모듈에서 처리한다.

### 범위

| 영역 | 포함 | 제외 |
|------|------|------|
| Frontend | 5개 페이지 (integration, search, visualization, download, ai-training) | BI 전문 툴 (Tableau 등) 연동 |
| Backend | `routers/data_mgmt.py` — 검색·내보내기·ERP 동기화 엔드포인트 | ERP 이카운트 측 커스터마이징 |
| DB | PostgreSQL(관계형 집계), MongoDB(로그·비정형), Redis(검색 캐시) | 데이터 웨어하우스(Redshift 등) 구축 |
| AI | AI 학습 데이터셋 버전 관리, 품질 검증 | 모델 학습 실행 (M9 AI Agent 담당) |
| ERP 연동 | 이카운트 REST API 단방향 동기화 (읽기) | ERP 쓰기 역방향 연동 |

---

## 핵심 기능 요구사항 (우선순위별)

### P0 — 필수 (MVP)

| ID | 기능 | 설명 |
|----|------|------|
| R-M8-1 | ERP 데이터 동기화 | 이카운트 REST API → PostgreSQL 스케줄 동기화 (1시간 간격), 수동 즉시 동기화 버튼 |
| R-M8-2 | 통합 검색 | LOT번호·품목코드·거래처·날짜 범위로 전 모듈 데이터 전문 검색 (PostgreSQL FTS + Redis 캐시) |
| R-M8-3 | 데이터 정합성 검증 | ERP 동기화 시 필수 필드 누락·타입 오류·중복 LOT 자동 감지, 오류 로그 기록 |
| R-M8-4 | Excel/CSV 내보내기 | 검색 결과 및 시각화 데이터 `.xlsx`·`.csv` 다운로드, 최대 50,000행 |

### P1 — 중요

| ID | 기능 | 설명 |
|----|------|------|
| R-M8-5 | 데이터 시각화 | 시계열·파이차트·히트맵·산점도·히스토그램 5종 차트, 축·기간·모듈 동적 선택 |
| R-M8-6 | Digital Thread 조회 | LOT 1건 선택 시 도면→BOM→입고→공정→품질→출하 전 이력 타임라인 표시 |
| R-M8-7 | AI 학습 데이터 관리 | 데이터셋 버전 태깅, 정확성·정합성·연계성 3개 지표 자동 계산, 85% 기준 Pass/Fail |

### P2 — 선택적 확장

| ID | 기능 | 설명 |
|----|------|------|
| R-M8-8 | 실시간 IoT 데이터 조회 | PLC(LS산전 XBC-DN32H) 수집 데이터 실시간 스트림 조회 |
| R-M8-9 | 데이터 이상 알림 | 정합성 오류 임계값 초과 시 M6 알림 채널로 자동 전송 |
| R-M8-10 | 커스텀 대시보드 저장 | 사용자별 시각화 구성 저장·불러오기 |

---

## 사용자 스토리

### US-1. 생산관리자 — ERP 동기화 확인
> "나는 생산관리자로서, 이카운트 ERP의 수주·출하 데이터가 MES에 정확히 반영되었는지 확인하고 싶다. 동기화 오류가 있으면 즉시 알고 싶다."

- **수용 기준**: ERP 동기화 현황 페이지에서 마지막 동기화 시각, 처리 건수, 오류 건수를 확인할 수 있다. 오류 클릭 시 상세 오류 메시지(필드명·오류 유형)를 볼 수 있다.

### US-2. 품질관리자 — LOT 전 이력 추적
> "나는 품질관리자로서, 불량이 발생한 LOT-2026-0512의 원자재 입고부터 출하까지 전 과정을 한 화면에서 추적하고 싶다."

- **수용 기준**: 통합 검색에서 LOT 번호 입력 후 '이력 보기' 클릭 시 Digital Thread 타임라인(입고 → 공정 5단계 → 품질검사 → 출하)이 렌더링된다.

### US-3. 경영진 — 월별 생산 트렌드 시각화
> "나는 경영진으로서, 월별 생산량·불량률·납기준수율 추이를 차트로 보고 Excel로 받아보고 싶다."

- **수용 기준**: 시각화 페이지에서 지표·기간·차트 유형을 선택하면 차트가 렌더링되고, '다운로드' 버튼으로 해당 데이터를 `.xlsx`로 저장할 수 있다.

### US-4. AI 엔지니어 — 학습 데이터셋 품질 검증
> "나는 AI 엔지니어로서, 불량 예측 모델 재학습을 위해 최근 6개월 품질 데이터셋의 정확성·정합성·연계성이 기준치(85%) 이상인지 확인하고 싶다."

- **수용 기준**: AI 학습 데이터 페이지에서 데이터셋을 선택하면 3개 품질 지표가 자동 계산되어 표시되고, 기준 미달 항목은 빨간색으로 표시된다.

### US-5. 현장 작업자 — 입고 데이터 재검색
> "나는 현장 작업자로서, 지난달 입고된 STS304 자재의 중량 합계를 빠르게 검색해 보고서에 붙이고 싶다."

- **수용 기준**: 검색창에 품목명 + 기간 필터를 설정하면 1초 이내 결과가 반환되고, CSV 다운로드가 가능하다.

---

## 기술 요구사항

### Frontend

| 컴포넌트 | 경로 | 기술 |
|----------|------|------|
| `DataSearchBar` | `components/mes/data/DataSearchBar.tsx` | 복합 필터 (키워드·LOT·날짜·모듈 범위), debounce 300ms |
| `ExportPanel` | `components/mes/data/ExportPanel.tsx` | xlsx·CSV 선택, 컬럼 선택 체크박스, 행 수 표시 |
| `ChartBuilder` | `components/mes/data/ChartBuilder.tsx` | Recharts 기반 5종 차트, 축 동적 설정, 반응형 |
| `TrainingDataTable` | `components/mes/data/TrainingDataTable.tsx` | 데이터셋 목록, 버전 태그, 품질 지표 3개 배지 |

**페이지 라우트**:
```
/data/integration     — ERP 동기화 현황 및 수동 실행
/data/search          — 통합 검색 + Digital Thread 뷰
/data/visualization   — ChartBuilder 인터랙티브 시각화
/data/download        — ExportPanel 일괄 다운로드
/data/ai-training     — TrainingDataTable + 품질 검증
```

### Backend (`routers/data_mgmt.py`)

| 엔드포인트 | 메서드 | 기능 |
|------------|--------|------|
| `/api/v1/data/search` | GET | 전문 검색 (q, lot, module, date_from, date_to, page, size) |
| `/api/v1/data/export` | POST | 비동기 내보내기 job 생성 → S3 presigned URL 반환 |
| `/api/v1/data/erp/sync` | POST | 이카운트 즉시 동기화 트리거 |
| `/api/v1/data/erp/status` | GET | 마지막 동기화 시각·건수·오류 목록 |
| `/api/v1/data/digital-thread/{lot_id}` | GET | LOT 전 이력 타임라인 |
| `/api/v1/data/ai-training/datasets` | GET/POST | 학습 데이터셋 목록 및 신규 등록 |
| `/api/v1/data/ai-training/datasets/{id}/validate` | POST | 3개 품질 지표 자동 계산 |
| `/api/v1/data/visualization` | POST | 차트 데이터 집계 (지표·기간·집계단위) |

### DB 스키마

| 테이블/컬렉션 | DB | 내용 |
|---------------|-----|------|
| `erp_sync_log` | PostgreSQL | sync_id, synced_at, total_count, error_count, status |
| `erp_sync_errors` | PostgreSQL | sync_id, record_id, field_name, error_type, raw_value |
| `data_exports` | PostgreSQL | export_id, user_id, query_params, file_url, row_count, created_at |
| `ai_training_datasets` | PostgreSQL | dataset_id, name, version, module_scope, date_range, accuracy, consistency, linkage |
| `search_cache` | Redis | key: `search:{hash}`, TTL 60s |
| `iot_timeseries` | MongoDB | device_id, metric, value, timestamp (기존 M5 컬렉션 재사용) |

### 인프라 / 연동

| 항목 | 내용 |
|------|------|
| ERP 동기화 | APScheduler (FastAPI) — 1시간 간격 cron, 이카운트 REST API v2 |
| 내보내기 | openpyxl (xlsx), Python csv 모듈, AWS S3 presigned URL (7일 유효) |
| 검색 엔진 | PostgreSQL `tsvector` Full-Text Search + GIN 인덱스, Redis 결과 캐시 |
| 차트 렌더링 | Frontend: Recharts 라이브러리 (기존 M1 대시보드와 동일) |
| 권한 | `manager`, `quality_mgr`, `executive` 조회 허용 / `system_admin` 전체 기능 |

---

## 제약 조건

| 유형 | 제약 | 근거 |
|------|------|------|
| 성능 | 통합 검색 응답 1초 이내 (50,000건 기준) | 현장 작업자 UX 요구 |
| 성능 | 내보내기 50,000행 xlsx 생성 30초 이내 | 비동기 job으로 처리 |
| 데이터 품질 | AI 학습 데이터 3개 지표 모두 85% 이상 | spec.md 8.5 검증 기준 |
| ERP 연동 | 이카운트 API Rate Limit 준수 (분당 60 req) | 이카운트 정책 |
| 보안 | 내보내기 파일 S3 presigned URL — 7일 후 자동 만료 | 개인정보보호·영업비밀 |
| 의존성 | M2(입고), M3(수주), M4(출하), M5(공정) 데이터 스키마 확정 선행 필요 | Digital Thread 타임라인 구성 전제 |
| 아키텍처 | 기존 M1~M6 컴포넌트 패턴·스타일 시스템 준수 | 일관성 유지 |

---

## 완료 기준 (Definition of Done)

| 항목 | 측정 기준 |
|------|----------|
| ERP 동기화 | 이카운트 연동 동기화 1회 이상 성공, 오류 건 오류 로그 기록 확인 |
| 통합 검색 | LOT번호·품목명·날짜 3종 필터 조합 검색 결과 1초 이내 반환 |
| Digital Thread | LOT 1건 기준 전 모듈 이력 타임라인 5단계 이상 렌더링 |
| 데이터 시각화 | 5종 차트 모두 렌더링, 기간·지표 변경 시 데이터 재조회 |
| 내보내기 | xlsx·csv 각 1건 이상 다운로드 성공, 데이터 정합성 육안 확인 |
| AI 학습 데이터 | 데이터셋 등록 → 품질 검증 3개 지표 자동 계산 → Pass/Fail 표시 |
| 권한 제어 | `executive` 역할로 내보내기 접근 시 권한 오류 반환 |
| Gap Analysis | Match Rate ≥ 90% |

---

## 구현 우선순위

```
Phase A — 데이터 인프라 기반 (P0)
  1. DB 마이그레이션: erp_sync_log, erp_sync_errors, data_exports 테이블
  2. Backend: ERP 동기화 스케줄러 + /erp/sync + /erp/status API
  3. Backend: /data/search API (PostgreSQL FTS + Redis 캐시)
  4. Frontend: DataSearchBar + /data/search 페이지

Phase B — 내보내기 및 시각화 (P0~P1)
  5. Backend: /data/export 비동기 job + S3 업로드
  6. Frontend: ExportPanel + /data/download 페이지
  7. Backend: /data/visualization 집계 API
  8. Frontend: ChartBuilder + /data/visualization 페이지

Phase C — Digital Thread 및 AI 데이터 (P1)
  9. Backend: /data/digital-thread/{lot_id} API
  10. Frontend: /data/search 페이지 내 Digital Thread 타임라인 뷰
  11. DB 마이그레이션: ai_training_datasets 테이블
  12. Backend: /ai-training/datasets + /validate API
  13. Frontend: TrainingDataTable + /data/ai-training 페이지

Phase D — 통합 및 검증
  14. ERP 연동 E2E 테스트 (이카운트 Sandbox)
  15. 권한 매트릭스 검증 (역할별 접근 제어)
  16. Gap Analysis 실행 → Match Rate ≥ 90% 확인
```

---

*spec.md 모듈 8 기반 | 다음 단계: `/pdca design m8-data-mgmt`*
