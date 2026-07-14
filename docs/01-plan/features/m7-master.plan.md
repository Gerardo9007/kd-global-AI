# M7 기준정보관리 — Plan

> KD Global Tec MES — M7 기준정보관리 완전 구현
> 작성일: 2026-06-08 | 레벨: Dynamic

---

## 목적 및 범위

### 목적

시스템 전반에서 참조하는 마스터 데이터를 단일 진실 공급원(Single Source of Truth)으로 중앙 관리한다.
거래처(고객사·공급처), 제품 카탈로그, 공정 코드, 설비 마스터, 작업표준서, 품질기준서 6개 도메인을
Frontend(Next.js) + Backend(FastAPI) + PostgreSQL 전 레이어에서 완전히 동작하도록 구현한다.

기준정보는 M2(입고재고), M3(수주견적), M4(출하물류), M5(공정관리), M6(사용자관리) 등
타 모듈이 코드 조회·외래키 참조하는 기반 데이터이므로, 데이터 정합성과 버전 관리가 핵심이다.

### 범위

| 구분 | 내용 |
|------|------|
| Frontend | `/master` 하위 6개 서브페이지 신규/보완 구현 |
| Backend | `routers/master.py` 신규 작성 — 6개 도메인 CRUD API |
| DB | PostgreSQL 마스터 테이블 6개 스키마 확정 및 마이그레이션 |
| 연계 | 타 모듈에서 공통 조회용 `/api/v1/master/lookup` 엔드포인트 제공 |

### Out of Scope

- ERP(이카운트) 자동 동기화 (M8 데이터관리 범위)
- 작업표준서·품질기준서 파일 첨부 (PDF/DWG 업로드는 Phase 9 이후)
- 다국어 코드 체계 (한국어 단일)

---

## 핵심 기능 요구사항 (우선순위별)

### P0 — 필수 (구현 없으면 타 모듈 동작 불가)

| ID | 요구사항 |
|----|---------|
| R-M7-01 | 거래처 마스터 CRUD — 고객사/공급처 구분, 사업자번호, 담당자, 납기 이력 연결 |
| R-M7-02 | 공정 코드 마스터 CRUD — 공정명, 공정 순서, 표준 사이클타임, IoT 설비 연결 코드 |
| R-M7-03 | 설비 마스터 CRUD — 설비코드, 설비명, 공정 매핑, 가동 상태, IoT PLC 주소 |
| R-M7-04 | 공통 Lookup API — 타 모듈이 코드 목록 조회하는 `/api/v1/master/lookup?type=` |

### P1 — 핵심 (운영 필수)

| ID | 요구사항 |
|----|---------|
| R-M7-05 | 제품 카탈로그 CRUD — 품목코드, 품목명, 규격(재질·두께·용량), 단위, 원가 |
| R-M7-06 | 작업표준서 관리 — 공정별 작업절차·조건 등록, 버전 관리(v1.0→v1.1), 현행 버전 지정 |
| R-M7-07 | 품질기준서 관리 — 제품/공정별 합격 기준(수치 범위), 검사 항목, 판정 기준 등록 |
| R-M7-08 | 코드 활성/비활성 소프트 삭제 — is_active 플래그, 비활성 코드는 조회 제외 가능 |

### P2 — 고도화 (운영 편의)

| ID | 요구사항 |
|----|---------|
| R-M7-09 | 마스터 데이터 변경 이력 — 수정 시 변경 전·후 값 audit_log 기록 |
| R-M7-10 | 코드 중복 방지 — 동일 도메인 내 코드값 유니크 검증, 등록 시 실시간 중복 체크 |
| R-M7-11 | 일괄 등록 — Excel 업로드로 다수 마스터 일괄 등록 (거래처·제품 카탈로그 우선) |
| R-M7-12 | 연관 데이터 삭제 방지 — 타 모듈 참조 중인 코드는 삭제 불가, 사유 표시 |

---

## 사용자 스토리

### US-01. 생산관리자 — 신규 설비 등록

> "새로 도입한 교반기 설비를 시스템에 등록해서 IoT 데이터 연동과 공정 배정을 바로 할 수 있어야 한다."

**수락 기준**:
- 설비코드·설비명·담당 공정·PLC IP 주소 입력 후 저장
- 저장 즉시 M5 공정관리 설비 드롭다운에 노출
- 중복 설비코드 입력 시 "이미 등록된 코드입니다" 인라인 에러 표시

### US-02. 품질관리자 — 품질기준서 버전 갱신

> "반응기 용접 검사 기준이 바뀌었을 때 기존 이력은 유지하면서 새 버전을 현행으로 지정해야 한다."

**수락 기준**:
- 기존 기준서를 복사하여 신규 버전(v1.x) 자동 부여
- 이전 버전은 archived 상태로 조회 가능
- 현행 버전만 M5 품질검사 화면에서 기본 참조

### US-03. 구매담당자 — 공급처 정보 등록 및 조회

> "새 금속 원자재 공급처를 등록하고 M3 수주견적·M2 입고에서 바로 선택할 수 있어야 한다."

**수락 기준**:
- 거래처 유형 = 공급처, 사업자번호, 대표자명, 결제 조건 입력 저장
- M2 입고관리 공급처 드롭다운에 즉시 반영
- 거래처 검색: 사업자번호 또는 거래처명으로 필터링

### US-04. 현장작업자 — 작업표준서 조회

> "공정에 배정됐을 때 해당 공정의 최신 작업표준서를 POP 화면에서 바로 볼 수 있어야 한다."

**수락 기준**:
- 공정 코드로 현행 작업표준서 조회 API 응답 < 300ms
- 작업 절차 단계별 텍스트 + 조건값(온도·압력·시간) 구조화 표시
- 모바일(스마트패드) 뷰포트 대응

### US-05. 시스템 관리자 — 코드 일괄 정비

> "기존 수기 관리하던 공정 코드 50개를 Excel로 일괄 등록하고 중복·오류를 한눈에 확인하고 싶다."

**수락 기준**:
- Excel 템플릿 다운로드 → 작성 → 업로드
- 업로드 결과: 성공 N건 / 중복 오류 M건 / 필수값 누락 K건 목록 표시
- 오류 행만 수정 재업로드 가능

---

## 기술 요구사항

### Frontend

| 항목 | 내용 |
|------|------|
| 프레임워크 | Next.js 14 + TypeScript (App Router) |
| 라우트 구조 | `/master`, `/master/customers`, `/master/products`, `/master/processes`, `/master/equipment`, `/master/work-standards`, `/master/quality-standards` |
| 핵심 컴포넌트 | `MasterDataTable` — 공통 CRUD 테이블 (인라인 편집 지원) |
| | `CodeEditor` — 코드·명칭·속성 입력 폼 (react-hook-form + zod) |
| | `StandardDocViewer` — 작업표준서·품질기준서 단계별 뷰어 |
| | `VersionBadge` — 현행/이전/archived 버전 상태 표시 |
| 상태관리 | React Query (서버 상태) + Zustand (선택 상태) |
| Mock | MSW — `mocks/data/master.json` 확장 (6개 도메인 fixture) |

### Backend

| 항목 | 내용 |
|------|------|
| 프레임워크 | FastAPI (Python) |
| 라우터 파일 | `app/routers/master.py` 신규 작성 |
| 공통 패턴 | Pydantic v2 스키마, SQLAlchemy ORM, 페이지네이션 (page/size), 소프트삭제 |
| Lookup API | `GET /api/v1/master/lookup?type={customers|products|processes|equipment}` — 코드·명 간략 목록 |
| 캐시 | Redis TTL 60s — Lookup API 응답 캐시 (마스터 데이터 변경 시 무효화) |

### DB (PostgreSQL)

| 테이블 | 주요 컬럼 |
|--------|---------|
| `customers` | customer_id, code, name, type(client/supplier), bizno, contact, is_active |
| `products` | product_id, code, name, material, thickness, capacity, unit, cost, is_active |
| `processes` | process_id, code, name, sequence, cycle_time_sec, equipment_code, is_active |
| `equipment` | equipment_id, code, name, process_code, plc_ip, status, is_active |
| `work_standards` | standard_id, process_code, version, steps JSONB, is_current, is_active |
| `quality_standards` | qs_id, target_type, target_code, version, criteria JSONB, is_current, is_active |

---

## 제약 조건

| 구분 | 내용 |
|------|------|
| 데이터 정합성 | 타 모듈 외래키 참조 레코드는 삭제 불가 (FK 제약 + 애플리케이션 레벨 검증) |
| 버전 관리 | 작업표준서·품질기준서는 현행(is_current=true) 버전 항상 1개만 존재 |
| 코드 유니크 | 도메인 내 코드값 DB UNIQUE 제약 — 변경 불가 (수정 시 비활성화 후 신규 등록 유도) |
| 성능 | Lookup API 응답 < 200ms (Redis 캐시), 목록 조회 < 500ms (인덱스 필수) |
| 권한 | 기준정보 등록·수정·삭제는 `manager` 이상 역할 필요, 조회는 `operator` 허용 |
| IoT 연동 | 설비 마스터 PLC IP 변경 시 M5 IoT 연결 재초기화 트리거 이벤트 발행 |

---

## 완료 기준 (Definition of Done)

| 항목 | 기준 |
|------|------|
| 거래처 | CRUD 완전 동작, M2·M3 드롭다운 반영 확인 |
| 제품 카탈로그 | 품목코드·규격 등록, M3 CAD 견적 연동 품목 선택 가능 |
| 공정 코드 | 공정 순서·사이클타임 저장, M5 공정관리 공정 선택 반영 |
| 설비 마스터 | 설비 등록, M5 IoT 설비 목록 즉시 반영 |
| 작업표준서 | 버전 등록·현행 지정 동작, StandardDocViewer 단계별 표시 |
| 품질기준서 | 기준값 등록·버전 관리 동작, M5 품질검사 참조 |
| Lookup API | `/api/v1/master/lookup` 6개 타입 응답 < 200ms |
| 변경이력 | 수정 시 audit_log MASTER_CHANGE 이벤트 기록 확인 |
| Gap Analysis | Match Rate >= 90% (PASS) |

---

## 구현 우선순위

```
1단계 — 기반 (P0, 타 모듈 블로킹 해소)
  ├── DB 마이그레이션: 6개 마스터 테이블 생성
  ├── Backend: routers/master.py — 거래처·공정코드·설비 CRUD
  ├── Backend: /api/v1/master/lookup API + Redis 캐시
  └── Frontend: MasterDataTable 공통 컴포넌트

2단계 — 핵심 (P1)
  ├── Backend: 제품카탈로그·작업표준서·품질기준서 CRUD
  ├── Frontend: /master/customers, /master/products, /master/processes
  ├── Frontend: /master/equipment
  └── Frontend: CodeEditor 폼 컴포넌트

3단계 — 문서 관리 (P1)
  ├── Frontend: /master/work-standards — StandardDocViewer
  ├── Frontend: /master/quality-standards — 기준값 테이블 뷰
  └── Frontend: VersionBadge + 버전 전환 UI

4단계 — 고도화 (P2)
  ├── Backend: 변경 이력 audit_log 연동
  ├── Frontend: Excel 일괄 등록 (업로드 + 결과 뷰)
  └── Backend: 참조 무결성 삭제 방지 로직
```

### 추정 공수

| 영역 | 작업 | 추정 |
|------|------|------|
| DB | 6개 테이블 마이그레이션 + 인덱스 | 1h |
| Backend | master.py CRUD (6 도메인) + Lookup | 4h |
| Backend | Redis 캐시 + audit 연동 | 1h |
| Frontend | 공통 컴포넌트 3개 (MasterDataTable·CodeEditor·StandardDocViewer) | 3h |
| Frontend | 6개 서브페이지 | 3h |
| Frontend | Excel 일괄 등록 | 1.5h |
| 테스트 | E2E 연결 + Gap 분석 | 1h |
| **합계** | | **14.5h** |
