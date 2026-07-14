# Plan: ui-integration
> KD Global Tec MES — Phase 6 UI 통합
> 작성일: 2026-05-28 | 레벨: Dynamic

---

## 1. 목표 (Goal)

Phase 5 디자인 시스템 컴포넌트 + Phase 4 API 명세를 결합하여  
10개 MES 모듈의 실제 동작 페이지를 Next.js App Router로 구현한다.  
백엔드(FastAPI)가 없는 현재는 **Mock API 레이어**로 개발하고, 연동 준비를 마친다.

---

## 2. 배경 (Background)

| 완료 | 내용 |
|------|------|
| Phase 3 | HTML 목업 12페이지 (UX 레퍼런스) |
| Phase 4 | REST ~158개 + WebSocket 3채널 API 명세 |
| Phase 5 | Next.js 16 + MES 컴포넌트 15종 + 데모 페이지 |

**제약조건:**
- 백엔드(FastAPI) 미구현 → **MSW(Mock Service Worker)** 로 API 목킹
- 이카운트 ERP API 스펙 미확정 → M2/M4/M7/M8 일부 기능 Mock 처리

---

## 3. 범위 (Scope)

### In Scope

| 모듈 | 우선순위 | 주요 화면 |
|------|:-------:|---------|
| M1 AI 대시보드 | P1 | 4대 요약 카드, 차트 2×2, 알람 테이블, 실시간 갱신 |
| M5 공정관리 | P1 | 실적 등록(POP), 실시간 모니터링, IoT 게이지 |
| M3 수주견적AI | P1 | 견적 목록, 6단계 마법사 모달, AI 분석 진행 |
| M2 입고재고관리 | P2 | 입고 등록, LOT 이력, 재고 현황, AI 채팅 |
| M4 출하물류관리 | P2 | 출하 목록, 품질 게이트, AI 채팅 |
| M6 사용자/시스템 | P2 | 사용자 목록, 권한 매트릭스, 감사 로그 |
| M7 기준정보관리 | P3 | 품목/거래처/설비/공정/코드 마스터 5탭 |
| M8 데이터관리 | P3 | 백업·복원, ERP 연동 상태, 데이터 품질 |
| M9 AI Agent | P3 | Agent 현황, RAG 지식베이스, 실행 이력 |
| M10 KPI 관리 | P3 | KPI 카드, 트렌드 차트, 목표 설정 |
| 공통 기반 | P0 | 라우트 그룹, API 클라이언트, MSW, 인증 Mock |

### Out of Scope
- 실제 FastAPI 백엔드 구현 (→ Phase 8 배포 단계)
- 이카운트 ERP 실 연동 (→ ERP API 확정 후)
- IoT/PLC 실 연동 (→ Phase 7)
- 인증 실서버 연동 (→ Phase 7)

---

## 4. 요구사항 (Requirements)

### 공통 기반 (P0)

| ID | 요구사항 |
|----|---------|
| R-00-1 | `(dashboard)/layout.tsx` 라우트 그룹 — Shell 레이아웃 공통 적용 |
| R-00-2 | `lib/api/client.ts` — axios 기반 API 클라이언트 (baseURL, 인터셉터, 에러 핸들링) |
| R-00-3 | `lib/api/types.ts` — Phase 4 API 공통 응답 타입 (`SingleResponse<T>`, `ListResponse<T>`) |
| R-00-4 | MSW 설치 및 핸들러 (`src/mocks/`) — 모든 모듈 Mock API |
| R-00-5 | `lib/auth/mock.ts` — Mock 인증 (JWT 없이 role 기반 권한 시뮬레이션) |
| R-00-6 | WebSocket Mock — `WS /ws/alarms`, `WS /ws/equipment/{id}` 시뮬레이션 |
| R-00-7 | 로그인 페이지 (`/login`) — Mock 인증 처리 |

### M1 AI 대시보드 (P1)

| ID | 요구사항 |
|----|---------|
| R-01-1 | 4대 요약 카드 (생산량/불량률/설비 가동률/출하 예정) — `GET /dashboard/summary` |
| R-01-2 | 공정별 생산량 막대차트 (기간 필터: 오늘/주/월) — `GET /dashboard/production` |
| R-01-3 | 설비 현황판 그리드 (정상/주의/위험/정지 4상태) — `GET /dashboard/equipment` |
| R-01-4 | 불량 트렌드 꺾은선 차트 — `GET /dashboard/quality` |
| R-01-5 | 출하 예정 일정 차트 — `GET /dashboard/shipment` |
| R-01-6 | 활성 알람 테이블 (위험 우선 정렬) — `GET /dashboard/alarms` |
| R-01-7 | 위험 알람 실시간 수신 — `WS /ws/alarms` |
| R-01-8 | 30초 자동 갱신 + 갱신 중 인디케이터 |

### M5 공정관리 (P1)

| ID | 요구사항 |
|----|---------|
| R-05-1 | 서브탭 6개: 실적등록/실적현황/실시간모니터링/작업조건/이력/분석 |
| R-05-2 | POP 터치 UI — 공정 선택 그리드 + 수량 키패드 |
| R-05-3 | 실시간 설비 IoT 게이지 — `WS /ws/equipment/{id}` |
| R-05-4 | WPS/PQR 기준 vs 실측 비교 테이블 |

### M3 수주견적AI (P1)

| ID | 요구사항 |
|----|---------|
| R-03-1 | 견적 목록 — 정확도 배지 (🟢±5%/🟡경고/⏳분석중) |
| R-03-2 | 새 견적 마법사 모달 (6단계 Stepper) |
| R-03-3 | AI 분석 진행률 — `WS /ws/analysis/{job_id}` 또는 폴링 |
| R-03-4 | SHAP 영향요인 수평 바차트 |

### M2·M4·M6·M7·M8·M9·M10 (P2·P3)

각 모듈: Mock API 연동 + 목업 HTML 화면 재현 (설계 문서 준수)

---

## 5. 기술 스택

| 영역 | 기술 |
|------|------|
| 라우팅 | Next.js App Router (`(dashboard)/` 라우트 그룹) |
| API 클라이언트 | axios + React Query (TanStack Query v5) |
| Mock API | MSW v2 (Service Worker) |
| 상태 관리 | React Query 서버 상태 + Zustand 클라이언트 상태 |
| WebSocket | native WebSocket + custom hook |
| 폼 | React Hook Form + Zod 스키마 검증 |
| 차트 확장 | Recharts (BarChart, LineChart, RadialBarChart) |

---

## 6. 디렉토리 구조 (추가분)

```
frontend/src/
├── app/
│   ├── (dashboard)/              # Shell 공통 레이아웃
│   │   ├── layout.tsx            # <Shell> 적용
│   │   ├── dashboard/page.tsx    # M1
│   │   ├── inventory/page.tsx    # M2
│   │   ├── quotation/page.tsx    # M3
│   │   ├── shipment/page.tsx     # M4
│   │   ├── process/page.tsx      # M5
│   │   ├── admin/page.tsx        # M6
│   │   ├── master/page.tsx       # M7
│   │   ├── data-mgmt/page.tsx    # M8
│   │   ├── ai-agent/page.tsx     # M9
│   │   └── kpi/page.tsx          # M10
│   └── login/page.tsx
├── lib/
│   ├── api/
│   │   ├── client.ts             # axios 인스턴스
│   │   ├── types.ts              # 공통 응답 타입
│   │   └── endpoints/
│   │       ├── dashboard.ts
│   │       ├── inventory.ts
│   │       └── ...
│   └── auth/
│       └── mock.ts
├── mocks/
│   ├── browser.ts                # MSW browser setup
│   ├── server.ts                 # MSW node setup (테스트용)
│   └── handlers/
│       ├── dashboard.ts
│       └── ...
├── hooks/
│   ├── use-websocket.ts
│   ├── use-dashboard.ts
│   └── ...
└── stores/
    └── auth.store.ts             # Zustand 인증 상태
```

---

## 7. 일정 (Milestones)

| 단계 | 내용 | 예상 세션 |
|------|------|:--------:|
| M0 | 공통 기반 (라우트 그룹, API 클라이언트, MSW 설치) | 1 |
| M1 | 로그인 + M1 AI 대시보드 완성 | 2 |
| M2 | M5 공정관리 + M3 수주견적AI | 2 |
| M3 | M2 입고재고 + M4 출하물류 + M6 사용자 | 2 |
| M4 | M7~M10 (기준정보·데이터·AI Agent·KPI) | 2 |

---

## 8. 위험 요소 (Risks)

| 위험 | 대응 |
|------|------|
| React Query + MSW 충돌 | MSW 2.x + RQ 5.x 검증된 조합 사용 |
| WebSocket Mock 복잡도 | `ws://` 대신 폴링(3초) fallback 먼저 구현 |
| ERP API 미확정 | M2/M4/M7/M8 ERP 연동 항목은 `/* TODO: ERP */` 주석 처리 |
| Next.js 16 + MSW 호환 | `next.config` 에 `rewrites` 불필요, App Router 직접 지원 |

---

## 9. 완료 기준 (Definition of Done)

- [ ] 10개 모듈 페이지 모두 `pnpm dev`에서 접근 가능
- [ ] M1 대시보드 실시간 갱신 동작 (Mock WebSocket or 폴링)
- [ ] M3 수주견적 6단계 마법사 플로우 완주 가능
- [ ] M5 POP UI 수량 입력 → 실적 등록 플로우 동작
- [ ] TypeScript 에러 0건, ESLint 경고 0건
- [ ] MSW로 모든 API 호출 Mock 처리 (Network 탭에서 확인)
