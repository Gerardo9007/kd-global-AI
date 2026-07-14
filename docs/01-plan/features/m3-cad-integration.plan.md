# m3-cad-integration Planning Document

> **Summary**: M3 수주견적AI 모듈 실 구현 — CAD 도면 업로드부터 AI 자동 견적 생성·승인까지의 백엔드 파이프라인 구축 (Simulator 기반)
>
> **Project**: KD Global Tec MES (경동글로벌텍)
> **Version**: 0.1
> **Author**: PM
> **Date**: 2026-05-29
> **Status**: Draft

---

## 1. 목표 (Goal)

stub.py에 선언된 `/quotations`, `/drawings/upload-url` 엔드포인트를 실 구현으로 교체하고,
CAD 도면 한 장을 업로드하면 AI가 견적서를 자동 생성하는 M3 핵심 파이프라인을 완성한다.

**목표 지표**
- 도면 업로드 → 견적 초안 생성 완료까지 시뮬레이터 기준 < 10초
- 견적 CRUD 엔드포인트 100% 구현 (stub 0개 잔존)
- AI 도면 분석 Mock 응답 + 실 연결 인터페이스(Adapter 패턴) 분리 완료
- 단위 테스트 커버리지 80% 이상

---

## 2. 배경 (Background)

### 2.1 비즈니스 맥락

경동글로벌텍은 반응기·교반기·건조기 등 고정밀 산업장비를 주문 제작(ETO) 방식으로 생산한다.
현재 견적 산출은 영업 담당자가 고객 도면을 받아 수작업으로 치수·재질·공정을 파악한 뒤
엑셀로 원가를 계산하는 방식이며, 평균 3~5일이 소요된다.
M3 모듈은 이 과정을 수 분으로 단축하는 것이 핵심 가치다.

### 2.2 현재 상태

| 항목 | 상태 |
|------|------|
| 기획서 | 완료 (`docs/planning/module-3-quotation/planning.md`) |
| 와이어프레임 | 완료 (`docs/planning/module-3-quotation/wireframe.md`) |
| API 명세 | 완료 (`docs/02-design/api/m3-m4.md`) |
| 백엔드 구현 | Stub 상태 (`app/routers/stub.py` — `/quotations`, `/drawings/upload-url` 2개 엔드포인트) |
| 인프라 | FastAPI 8001, PostgreSQL 5433, Redis 6381 (Docker 실행 중) |
| Autodesk API | 키 없음 → Mock Simulator로 대체 |
| AWS S3 | MinIO 도커 컨테이너로 로컬 시뮬레이션 |

### 2.3 관련 문서

- 기획: `docs/planning/module-3-quotation/planning.md`
- 와이어프레임: `docs/planning/module-3-quotation/wireframe.md`
- API 명세: `docs/02-design/api/m3-m4.md`
- 현재 Stub: `backend/app/routers/stub.py`

---

## 3. 범위 (Scope)

### 3.1 In Scope

- [ ] MinIO 컨테이너 연동 및 presigned URL 생성 (`/api/drawings/upload-url`, `/api/drawings/upload`)
- [ ] 도면 메타데이터 PostgreSQL 저장 (Drawing 엔티티)
- [ ] AI 도면 분석 Mock Simulator — Autodesk 파싱·YOLO 형상인식·OCR 치수추출 3단계 시뮬레이션
- [ ] AI Adapter 인터페이스 설계 — Mock/실 YOLO 교체 가능 구조
- [ ] 비동기 분석 작업 — Celery worker + Redis broker, job_id 반환 및 상태 폴링
- [ ] Feature(형상정보) MongoDB 저장 및 CRUD (조회·수동 보정·삭제)
- [ ] 자동 견적 생성 Mock — XGBoost 원가 계산 시뮬레이터 (재료비·가공비·이윤)
- [ ] 견적 CRUD — 생성·조회·수정·삭제 (`/api/quotations`)
- [ ] 유사 견적 참조 (`/api/quotations/{id}/similar`)
- [ ] 승인 워크플로우 — 제출·승인·반려 (`submit`, `approve`, `reject`)
- [ ] 견적서 PDF 출력 Mock (`/api/quotations/{id}/export`)
- [ ] BOM 자동생성 Mock + CRUD·승인 (`/api/quotations/{id}/bom`, `/api/boms/{id}`)
- [ ] 공정 라우팅 조회 (`/api/boms/{id}/routing`)
- [ ] 비즈니스 규칙 구현 (BR-1 ~ BR-7, 아래 요구사항 섹션 참조)
- [ ] stub.py의 M3 관련 엔드포인트 2개 교체 (신규 라우터로 분리)
- [ ] 단위 테스트 작성

### 3.2 Out of Scope

- 실 Autodesk Forge/APS API 연동 (API 키 확보 후 별도 이터레이션)
- 실 YOLO v8 모델 학습 및 추론 서버 배포
- 실 XGBoost 모델 학습 및 GNN BOM 생성 모델
- ML 분석·재학습 관리 화면 백엔드 (`/api/ml/*`) — 별도 이터레이션
- SHAP 영향요인 분석 (`/api/quotations/{id}/shap`) — 별도 이터레이션
- 수주 → 생산계획 연계 데이터 전송 (M5 모듈 구현 후 연계)
- 프론트엔드 도면 뷰어 (CAD 오버레이 UI) 구현
- AWS 프로덕션 환경 배포

---

## 4. 요구사항 (Requirements)

### 4.1 기능 요구사항 (Functional Requirements)

| ID | 요구사항 | MoSCoW | 비고 |
|----|----------|--------|------|
| FR-01 | 도면 파일(DWG/PDF) presigned URL 발급 — MinIO 시뮬레이터 | Must | stub 교체 대상 |
| FR-02 | 도면 업로드 완료 후 메타데이터(도면번호·포맷·크기·업로드자) PostgreSQL 저장 | Must | |
| FR-03 | AI 도면 분석 비동기 작업 시작 — job_id 반환 (`POST /api/drawings/{id}/analyze`) | Must | Celery + Redis |
| FR-04 | 분석 진행 상태 폴링 — 단계(파싱/형상인식/치수추출/완료)·진행률 반환 | Must | |
| FR-05 | Mock AI 분석 응답 — Feature 목록(형상타입·치수·재질·신뢰도) 반환 | Must | Adapter 패턴 |
| FR-06 | Feature 목록 조회 (`GET /api/drawings/{id}/features`) | Must | |
| FR-07 | Feature 수동 보정 (`PATCH`) — 보정자·시각·사유 이력 기록 (BR-6) | Must | |
| FR-08 | Feature 삭제 (`DELETE`) | Should | |
| FR-09 | 도면번호 기반 이력 조회 (`GET /api/drawings?no={도면번호}`) | Should | BR-8 |
| FR-10 | 견적 자동산출 요청 — Mock XGBoost 원가 계산 (`POST /api/quotations`) | Must | stub 교체 대상 |
| FR-11 | 견적 상세 조회 (`GET /api/quotations/{id}`) | Must | |
| FR-12 | 견적 수정 — 이윤율·단가 조정 (`PATCH /api/quotations/{id}`) | Must | BR-7 버전관리 |
| FR-13 | 유사 견적 사례 참조 (`GET /api/quotations/{id}/similar`) | Should | Redis 캐시 활용 |
| FR-14 | 견적서 PDF 출력 Mock (`POST /api/quotations/{id}/export`) — DRAFT 워터마크(BR-3) | Must | |
| FR-15 | 견적 삭제 (`DELETE /api/quotations/{id}`) | Should | |
| FR-16 | 견적 제출 (`POST /api/quotations/{id}/submit`) | Must | |
| FR-17 | 견적 승인 (`POST /api/quotations/{id}/approve`) — 이윤율 < 15% 시 사유 필수(BR-4) | Must | |
| FR-18 | 견적 반려 (`POST /api/quotations/{id}/reject`) — 사유 필수 | Must | |
| FR-19 | BOM 자동생성 Mock (`POST /api/quotations/{id}/bom`) | Must | |
| FR-20 | BOM 조회·수정·승인 (`GET/PATCH/POST /api/boms/{id}`) | Must | BR-5 생산연계 차단 |
| FR-21 | 공정 라우팅 제안 조회 (`GET /api/boms/{id}/routing`) | Should | |
| FR-22 | 저신뢰 Feature 경고 — 신뢰도 < 0.7 시 `accuracy_status` 응답 필드 포함(BR-2) | Must | |
| FR-23 | AI 정확도 ±5% 초과 시 `accuracy_status: review_required` 반환(BR-1) | Must | |

### 4.2 비기능 요구사항 (Non-Functional Requirements)

| 카테고리 | 기준 | 측정 방법 |
|----------|------|-----------|
| 성능 | 도면 업로드 presigned URL 발급 < 500ms | pytest-benchmark |
| 성능 | Mock AI 분석 완료(시뮬레이터) < 10초 | 통합 테스트 |
| 성능 | 견적 CRUD 응답 < 200ms (DB 조회) | pytest-benchmark |
| 확장성 | AI 어댑터 교체 — Mock → 실 YOLO 전환 시 코드 변경 없음 (인터페이스만 교체) | 코드 리뷰 |
| 보안 | 모든 엔드포인트 JWT 인증 필수 (기존 `get_current_user` Depends 유지) | 테스트 |
| 보안 | RBAC — 역할별 엔드포인트 접근 제어 (기획서 C-2 테이블 기준) | 테스트 |
| 감사 | Feature 보정 이력 100% 기록 (BR-6) | DB 확인 |
| 신뢰성 | Celery 작업 실패 시 재시도 3회 후 FAILED 상태 전환 | 테스트 |
| 유지보수 | 단위 테스트 커버리지 >= 80% | pytest-cov |

---

## 5. 기술 스택 (신규 추가분)

기존 스택(FastAPI, PostgreSQL, Redis, MongoDB)에 추가되는 구성 요소:

| 구성 요소 | 기술 | 역할 | 비고 |
|-----------|------|------|------|
| 오브젝트 스토리지 | MinIO (Docker) | S3 로컬 시뮬레이터 | 포트 9000/9001 |
| 작업 큐 | Celery + Redis broker | AI 분석 비동기 처리 | 기존 Redis 6381 재사용 |
| AI Adapter (Mock) | Python 클래스 (`DrawingAnalyzerAdapter`) | Autodesk+YOLO+OCR 시뮬레이션 | 실 API 교체 인터페이스 |
| 원가 계산 (Mock) | Python 클래스 (`QuotationEstimatorAdapter`) | XGBoost 원가 계산 시뮬레이션 | |
| BOM 생성 (Mock) | Python 클래스 (`BomGeneratorAdapter`) | GNN BOM/라우팅 시뮬레이션 | |
| PDF 생성 (Mock) | ReportLab 또는 WeasyPrint | 견적서 PDF 출력 | |

---

## 6. 디렉토리 구조 (변경분)

현재 `backend/` 기준으로 M3 구현 시 추가·변경되는 경로:

```
backend/
├── app/
│   ├── routers/
│   │   ├── stub.py                    # M3 stub 2개 제거 (quotations, drawings)
│   │   ├── drawings.py                # [신규] 도면 업로드·분석·Feature 엔드포인트
│   │   └── quotations.py              # [신규] 견적·BOM·승인 엔드포인트
│   ├── services/
│   │   ├── drawing_service.py         # [신규] 도면 비즈니스 로직
│   │   └── quotation_service.py       # [신규] 견적·BOM 비즈니스 로직
│   ├── adapters/
│   │   ├── base.py                    # [신규] Adapter 인터페이스 (ABC)
│   │   ├── drawing_analyzer_mock.py   # [신규] Mock AI 도면 분석
│   │   ├── quotation_estimator_mock.py # [신규] Mock 원가 계산
│   │   └── bom_generator_mock.py      # [신규] Mock BOM 생성
│   ├── models/
│   │   ├── drawing.py                 # [신규] Drawing, Feature SQLAlchemy 모델
│   │   └── quotation.py               # [신규] Quotation, QuotationLine, BOM, Routing 모델
│   ├── schemas/
│   │   ├── drawing.py                 # [신규] Pydantic v2 요청/응답 스키마
│   │   └── quotation.py               # [신규] 견적 스키마
│   ├── tasks/
│   │   └── drawing_tasks.py           # [신규] Celery 비동기 분석 작업
│   └── core/
│       └── storage.py                 # [신규] MinIO 클라이언트 래퍼
├── alembic/versions/
│   └── xxxx_m3_drawings_quotations.py # [신규] DB 마이그레이션
└── tests/
    ├── test_drawings.py               # [신규]
    └── test_quotations.py             # [신규]
```

---

## 7. 일정 (Milestones)

| 마일스톤 | 내용 | 예상 기간 |
|----------|------|-----------|
| M0. 인프라 준비 | MinIO 컨테이너 추가, Celery worker 설정, DB 마이그레이션 | Day 1 |
| M1. 도면 업로드 | presigned URL 발급, 도면 메타 저장 (FR-01, FR-02) | Day 2 |
| M2. AI 분석 파이프라인 | Mock Adapter 구현, Celery 비동기 작업, 상태 폴링 (FR-03~FR-07) | Day 3~4 |
| M3. 견적 CRUD | 자동산출 Mock, 견적 생성·조회·수정·삭제 (FR-10~FR-15) | Day 5~6 |
| M4. 승인 워크플로우 | 제출·승인·반려, BR 검증 로직 (FR-16~FR-18) | Day 7 |
| M5. BOM·라우팅 | BOM 자동생성 Mock, CRUD·승인 (FR-19~FR-21) | Day 8 |
| M6. PDF 출력 | 견적서 PDF Mock, DRAFT 워터마크 (FR-14) | Day 9 |
| M7. 테스트·정리 | stub.py 정리, 단위 테스트, 커버리지 측정 | Day 10 |

총 예상 기간: **10 영업일**

---

## 8. 위험 요소 (Risks)

| 위험 | 영향 | 가능성 | 대응 방안 |
|------|------|--------|-----------|
| MinIO 로컬 설정 복잡도 | 중 | 낮 | Docker Compose에 minio 서비스 추가, boto3 endpoint_url 환경변수화 |
| Celery + Redis 연동 오버헤드 | 중 | 중 | 초기에는 동기 Mock 우선 구현 후 비동기로 전환, Flower 모니터링 추가 |
| MongoDB + PostgreSQL 혼용 복잡도 | 중 | 중 | Feature 원시 JSON만 MongoDB, 정형 데이터는 PostgreSQL로 엄격히 분리 |
| Mock Adapter 인터페이스 설계 부실 | 높 | 중 | 실 API 교체 시 코드 변경 최소화 위해 설계 단계에서 ABC 인터페이스 먼저 정의 |
| 견적 버전관리(BR-7) 구현 복잡도 | 중 | 중 | 1차는 버전 필드 + immutable 플래그 방식으로 단순 구현, 전체 버전 트리는 2차 |
| PDF 생성 라이브러리 환경 의존성 | 낮 | 중 | WeasyPrint 대신 ReportLab 사용 (순수 Python, 외부 시스템 의존 없음) |

---

## 9. 완료 기준 (Definition of Done)

### 기능 완료
- [ ] stub.py의 M3 관련 엔드포인트 2개 완전히 제거됨
- [ ] FR-01 ~ FR-23 중 Must 항목 100% 구현
- [ ] FR-01 ~ FR-23 중 Should 항목 최소 3개 이상 구현
- [ ] 비즈니스 규칙 BR-1 ~ BR-7 모두 구현 및 응답 필드에 반영

### 품질 기준
- [ ] 단위 테스트 커버리지 >= 80% (`pytest-cov`)
- [ ] `pytest` 전체 통과 (실패 0개)
- [ ] FastAPI 자동 Docs (`/docs`)에서 M3 엔드포인트 전체 확인 가능
- [ ] Mock Adapter → 실 API 교체를 위한 인터페이스 문서화 완료

### 아키텍처 기준
- [ ] AI Adapter 인터페이스 (ABC) 정의 완료 — Mock과 실 구현체가 동일 인터페이스 구현
- [ ] MinIO presigned URL 로직이 환경변수 1개(`STORAGE_ENDPOINT`) 변경만으로 AWS S3 전환 가능
- [ ] Celery worker가 Docker Compose 서비스로 실행 가능

### 인수 기준 (Acceptance Test)
- [ ] `curl` 또는 httpie로 도면 업로드 → 분석 시작 → 상태 폴링 → 견적 생성 → 승인 → PDF 출력 E2E 시나리오 수동 검증 완료
- [ ] 저신뢰 Feature(신뢰도 < 0.7) 포함 Mock 응답에서 `accuracy_status: needs_review` 반환 확인

---

## 10. 아키텍처 고려사항

### 파이프라인 레벨: Dynamic

M3는 Feature 기반 모듈 구조를 따른다.

### 핵심 아키텍처 결정

| 결정 사항 | 선택 | 근거 |
|-----------|------|------|
| AI 연동 패턴 | Adapter 패턴 (ABC 인터페이스) | Mock → 실 API 무중단 교체 |
| 비동기 처리 | Celery + Redis (기존 Redis 재사용) | 대용량 DWG 파싱 동기 처리 불가 |
| 오브젝트 스토리지 | MinIO (로컬) / S3 API 호환 | 환경변수 1개로 AWS S3 전환 |
| 결과 저장 | Feature 원시 JSON → MongoDB, 정형 → PostgreSQL | 스키마 가변 vs 정합성 요구 분리 |
| PDF 생성 | ReportLab | 순수 Python, 외부 의존 없음 |

### 환경 변수 추가 목록

| 변수명 | 목적 | 기본값(로컬) |
|--------|------|-------------|
| `MINIO_ENDPOINT` | MinIO 엔드포인트 | `http://localhost:9000` |
| `MINIO_ACCESS_KEY` | MinIO 액세스 키 | `minioadmin` |
| `MINIO_SECRET_KEY` | MinIO 시크릿 키 | `minioadmin` |
| `MINIO_BUCKET_DRAWINGS` | 도면 저장 버킷명 | `drawings` |
| `CELERY_BROKER_URL` | Celery 브로커 | `redis://localhost:6381/0` |
| `MONGODB_URI` | MongoDB 연결 URI | `mongodb://localhost:27017` |
| `AI_ADAPTER_MODE` | `mock` 또는 `real` | `mock` |

---

## 11. 다음 단계 (Next Steps)

1. [ ] CTO(팀 리드) Plan 승인
2. [ ] Design 문서 작성 (`m3-cad-integration.design.md`) — DB 스키마·API 상세·Adapter 인터페이스 정의
3. [ ] Docker Compose에 MinIO + Celery worker 서비스 추가
4. [ ] 구현 시작 (`/pdca do m3-cad-integration`)

---

## Version History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 0.1 | 2026-05-29 | Initial draft | PM |

---

## Related Documents

- Planning: `docs/planning/module-3-quotation/planning.md`
- Wireframe: `docs/planning/module-3-quotation/wireframe.md`
- API Spec: `docs/02-design/api/m3-m4.md`
- Current Stub: `backend/app/routers/stub.py`
