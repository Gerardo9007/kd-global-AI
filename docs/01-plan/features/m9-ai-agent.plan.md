# M9 AI Agent 통합관리 — Plan

> KD Global Tec MES — M9 AI Agent 통합관리 구현 계획
> 작성일: 2026-06-08 | 레벨: Dynamic | Phase: Plan

---

## 목적 및 범위

### 목적

전사 AI Agent 통합 허브를 구현한다. 생산·품질·입고·출하·공정 등 전 모듈 데이터를 단일 자연어 인터페이스로 질의하고, AI가 분석·추천·의사결정 지원을 제공하는 MES 지능화의 핵심 모듈이다.

- 현장 작업자와 관리자가 복잡한 화면 탐색 없이 자연어로 공장 전체 현황을 파악한다.
- AI가 생산·품질 데이터를 자동 분석하여 문제점과 개선 방향을 능동적으로 제시한다.
- 의사결정 병목(납기 지연 리스크, 공정 이상, 불량 패턴)을 사전에 감지하고 대응 추천을 제공한다.
- 질문 이력을 축적하여 RAG 모델의 지속적 품질 향상에 활용한다.

### 범위

| 구분 | 포함 | 제외 |
|------|------|------|
| Frontend | 5개 서브페이지 (unified-query, analysis, decision-support, recommendations, query-history) | 실시간 Push 알림 (M9 Phase 2) |
| Backend | `routers/ai_agent.py` — LangChain RAG 엔드포인트 (mock → Phase 9에서 실제 LLM 연동) | 실제 LLM API 연동 (Phase 9) |
| AI 엔진 | Mock RAG 응답 구조 설계, 프롬프트 템플릿 정의 | Fine-tuning, 벡터DB 구축 (Phase 9) |
| DB | `ai_query_history` (PostgreSQL), `ai_analysis_results` (MongoDB) | 벡터 임베딩 저장소 (Phase 9) |
| 연동 | M2(재고), M3(수주/CAD), M4(출하), M5(공정/IoT) 컨텍스트 참조 | ERP 실시간 스트림 연동 |

---

## 핵심 기능 요구사항 (우선순위별)

### P1 — 필수 (MVP)

| ID | 기능 | 설명 |
|----|------|------|
| F-01 | **통합 자연어 질의** | 전 모듈 데이터를 대상으로 한국어 자연어 질의 처리. 예: "이번 주 불량률이 가장 높은 공정은?", "LOT-2026001 현재 위치?", "납기 지연 위험 주문 목록" |
| F-02 | **질의 히스토리 저장** | 사용자별 질의 내용·응답·타임스탬프 저장. 자주 묻는 질문 통계, 재질의 원클릭 |
| F-03 | **AI 분석 결과 카드** | 생산·품질 데이터 AI 자동 분석 후 인사이트 카드 형태 표시 (AnalysisResultCard 컴포넌트) |

### P2 — 중요

| ID | 기능 | 설명 |
|----|------|------|
| F-04 | **의사결정 지원** | 공정·품질 이슈에 대한 AI 판단 근거 + 권고 액션 제시 (DecisionCard 컴포넌트). 예: "LOT-X 출하 가능 여부 판단" |
| F-05 | **생산 최적화 추천** | 공정 병목·설비 활용률·납기 준수율 기반 개선 추천 리스트 (RecommendationList 컴포넌트) |

### P3 — 부가

| ID | 기능 | 설명 |
|----|------|------|
| F-06 | **컨텍스트 필터** | 질의 범위를 특정 모듈(재고/공정/출하)·기간·LOT으로 좁히는 필터 UI |
| F-07 | **응답 피드백** | 답변에 대한 유용함 평가(thumbs up/down) → RAG 개선 데이터로 활용 |

---

## 사용자 스토리

### US-01. 생산관리자의 일일 현황 파악

> **As** 생산관리자로서,  
> **I want** "오늘 납기 위험 주문 있어?" 한 문장으로 전체 주문 상태를 파악하고 싶다,  
> **So that** 여러 화면을 탐색하지 않고 30초 안에 대응 결정을 내릴 수 있다.

**수용 기준**:
- 납기 D-3 이내 + 공정 진행률 70% 미만인 주문을 자동 집계하여 응답
- 해당 주문의 현재 공정 단계와 담당자 포함
- 응답 시간 3초 이내 (mock 기준)

### US-02. 품질담당자의 LOT 이력 즉시 조회

> **As** 품질담당자로서,  
> **I want** "LOT-2026045 어디 있어? 품질 문제 있었나?" 로 LOT 추적과 품질 이력을 동시에 확인하고 싶다,  
> **So that** 클레임 발생 시 M2·M5 화면을 넘나들지 않고 5분 안에 원인을 파악할 수 있다.

**수용 기준**:
- LOT 번호 인식 후 입고→공정→출하 이력 요약 반환
- 해당 LOT의 품질 검사 결과(합격/불합격) 포함
- M2 재고, M5 공정 데이터 크로스 참조

### US-03. 현장작업자의 작업 기준 검색

> **As** 현장작업자로서,  
> **I want** "STS304 용접 전처리 기준 알려줘" 같은 질문으로 작업 기준서를 검색하고 싶다,  
> **So that** 종이 매뉴얼이나 관리자 호출 없이 현장에서 즉시 확인하고 작업할 수 있다.

**수용 기준**:
- 기준정보(M7) 및 CAD 연계 문서(M3)에서 관련 정보 검색
- 검색 근거 문서 출처 표시 (RAG 참조 소스)
- 모바일 화면에서도 가독성 확보

### US-04. 경영진의 KPI 요약 확인

> **As** 경영진으로서,  
> **I want** "이번 달 생산 KPI 어때?" 한 마디로 월간 요약을 보고 싶다,  
> **So that** 별도 보고서 없이 실시간으로 납기준수율·불량률·가동률을 파악할 수 있다.

**수용 기준**:
- M1 대시보드·M10 KPI 데이터 기반 자연어 요약 생성
- 전월 대비 주요 변화 포인트 강조
- 차트 링크(해당 상세 페이지 딥링크) 포함

### US-05. 반복 질문의 히스토리 재활용

> **As** 생산관리자로서,  
> **I want** 어제 했던 질문을 다시 타이핑하지 않고 히스토리에서 선택하고 싶다,  
> **So that** 일상적으로 반복하는 현황 확인 질문을 빠르게 재실행할 수 있다.

**수용 기준**:
- 최근 20개 질의 목록 표시 (사용자별 분리)
- 질의 클릭 시 즉시 재실행
- 자주 사용된 질의 Top 5 별도 표시

---

## 기술 요구사항

### Frontend (Next.js 14 + TypeScript)

| 항목 | 요구사항 |
|------|---------|
| 라우트 구조 | `/ai-agent/unified-query`, `/ai-agent/analysis`, `/ai-agent/decision-support`, `/ai-agent/recommendations`, `/ai-agent/query-history` |
| 핵심 컴포넌트 | `UnifiedChat` — 채팅 UI (스트리밍 응답 지원 구조) |
| | `AnalysisResultCard` — AI 분석 인사이트 카드 (심각도 배지, 차트 임베드) |
| | `DecisionCard` — 의사결정 근거 + 권고 액션 카드 |
| | `RecommendationList` — 우선순위별 최적화 추천 목록 |
| | `QueryHistoryTable` — 질의 이력 테이블 (재실행, 북마크) |
| 상태 관리 | Zustand — 대화 컨텍스트, 로딩 상태, 에러 핸들링 |
| UX 요구사항 | 스켈레톤 로더 (AI 응답 대기 중 표시), 응답 스트리밍 시뮬레이션 (mock) |

### Backend (FastAPI + Python)

| 항목 | 요구사항 |
|------|---------|
| 라우터 파일 | `routers/ai_agent.py` |
| 엔드포인트 | `POST /api/v1/ai-agent/query` — 자연어 질의 처리 |
| | `GET /api/v1/ai-agent/analysis` — AI 분석 결과 목록 |
| | `GET /api/v1/ai-agent/decisions` — 의사결정 지원 항목 |
| | `GET /api/v1/ai-agent/recommendations` — 최적화 추천 목록 |
| | `GET /api/v1/ai-agent/history` — 질의 이력 조회 |
| | `POST /api/v1/ai-agent/history/{id}/feedback` — 응답 피드백 저장 |
| AI 프레임워크 | LangChain — RAG 파이프라인 구조 설계 (Phase 9에서 실제 LLM 연동) |
| 인증 | JWT Bearer 토큰, 사용자별 히스토리 분리 |
| 응답 형식 | `{ query_id, answer, sources: [], confidence_score, suggested_actions: [] }` |

### 데이터베이스

| DB | 테이블/컬렉션 | 내용 |
|----|-------------|------|
| PostgreSQL | `ai_query_history` | id, user_id, query_text, response_text, module_context, feedback, created_at |
| PostgreSQL | `ai_recommendations` | id, type, priority, title, description, related_module, status, created_at |
| MongoDB | `ai_analysis_results` | 분석 결과 JSON (비정형, 모듈별 컨텍스트 포함) |
| Redis | `ai_session:{user_id}` | 대화 컨텍스트 (TTL: 30분) |

### 크로스 모듈 데이터 참조

M9는 단독 데이터를 갖지 않고 전 모듈 데이터를 집계 조회한다:

| 참조 모듈 | 참조 데이터 |
|----------|-----------|
| M2 (재고) | LOT 상태, 원자재 재고, 공급처 품질 이력 |
| M3 (수주/CAD) | 수주 현황, 납기일, 견적 데이터 |
| M4 (출하) | 출하 예정·완료·지연 현황 |
| M5 (공정/IoT) | 공정 진행률, 설비 가동률, 불량 데이터 |
| M10 (KPI) | 생산성·품질·납기 KPI 지표 |

---

## 제약 조건

| 구분 | 제약 |
|------|------|
| **Phase 제약** | Phase 6(현재)에서는 Mock RAG 응답으로 구현. 실제 LLM(GPT-4o 또는 Claude) 연동은 Phase 9에서 수행 |
| **응답 시간** | Mock 응답 기준 3초 이내. 실제 LLM 연동 후 10초 이내 목표 |
| **데이터 보안** | AI 질의 로그에 개인정보·영업기밀 포함 가능 → 저장 시 마스킹 정책 필요 (M6 권한 체계 연동) |
| **다국어** | 한국어 질의 우선. 영어 혼용 질의는 Phase 9 이후 지원 |
| **모바일** | 현장 작업자 스마트패드(태블릿) 대응 필수. UnifiedChat 컴포넌트 반응형 설계 |
| **크로스 모듈 의존성** | M2·M3·M4·M5 API가 정상 동작 중이어야 컨텍스트 참조 가능. Mock 데이터로 독립 개발 허용 |
| **LangChain 버전** | LangChain 0.2.x (LangChain Expression Language, LCEL 패턴 사용) |

---

## 완료 기준 (Definition of Done)

### Frontend DoD

- [ ] 5개 서브페이지 라우트 정상 렌더링 (placeholder 없음)
- [ ] `UnifiedChat`: 질의 입력 → 로딩 → 응답 표시 흐름 완성
- [ ] `AnalysisResultCard`: 심각도(critical/warning/info) 배지, 관련 모듈 링크 포함
- [ ] `DecisionCard`: 판단 근거 + 권고 액션 + 신뢰도 점수 표시
- [ ] `RecommendationList`: 우선순위 정렬, 상태(적용/대기/무시) 변경 가능
- [ ] `QueryHistoryTable`: 페이지네이션, 재실행 버튼, 피드백 아이콘 포함
- [ ] 모든 컴포넌트 태블릿(768px) 반응형 대응
- [ ] TypeScript strict mode 오류 없음

### Backend DoD

- [ ] `routers/ai_agent.py` — 6개 엔드포인트 정상 응답 (200/400/401/500)
- [ ] `POST /query`: 자연어 질의 파싱 → Mock RAG 응답 반환 (신뢰도 점수 포함)
- [ ] 질의 이력 PostgreSQL 저장 및 사용자별 조회 동작
- [ ] Redis 세션 컨텍스트 TTL 30분 적용
- [ ] FastAPI Swagger(`/docs`) 자동 문서화 확인
- [ ] 단위 테스트 커버리지 70% 이상 (`test_ai_agent.py`)

### 통합 DoD

- [ ] Frontend ↔ Backend API 연동 완료 (실제 HTTP 호출, MSW Mock 제거)
- [ ] M2·M5 데이터 크로스 참조 질의 1건 이상 E2E 동작 확인
- [ ] Gap 분석(PDCA Check) 매치율 90% 이상

---

## 구현 우선순위

### 1단계 — 코어 질의 인프라 (Sprint 1)

1. `routers/ai_agent.py` 스캐폴딩 + Mock RAG 응답 구조 정의
2. `ai_query_history` PostgreSQL 테이블 생성 + CRUD API
3. `/ai-agent/unified-query` 페이지 + `UnifiedChat` 컴포넌트
4. Redis 대화 컨텍스트 세션 연동

### 2단계 — 분석·의사결정 UI (Sprint 2)

5. `/ai-agent/analysis` 페이지 + `AnalysisResultCard` 컴포넌트
6. `/ai-agent/decision-support` 페이지 + `DecisionCard` 컴포넌트
7. `GET /analysis`, `GET /decisions` API (Mock 데이터 기반)

### 3단계 — 추천·히스토리 (Sprint 3)

8. `/ai-agent/recommendations` 페이지 + `RecommendationList` 컴포넌트
9. `/ai-agent/query-history` 페이지 + `QueryHistoryTable` 컴포넌트
10. 피드백 API (`POST /history/{id}/feedback`) 연동
11. M2·M5 크로스 참조 Mock 데이터 연동 및 E2E 확인

---

> **다음 단계**: `/pdca design m9-ai-agent` — 컴포넌트 상세 설계 및 API 스키마 정의
