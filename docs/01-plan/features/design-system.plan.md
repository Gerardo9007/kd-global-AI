# Plan: design-system
> KD Global Tec MES — Phase 5 디자인 시스템
> 작성일: 2026-05-28 | 레벨: Dynamic

---

## 1. 목표 (Goal)

Phase 3 HTML/CSS 목업을 Next.js 14 + TypeScript 기반의 실제 컴포넌트 라이브러리로 전환한다.  
shadcn/ui를 기반으로 MES 전용 디자인 토큰과 컴포넌트를 구축하여 Phase 6 UI 통합 개발의 토대를 마련한다.

---

## 2. 배경 (Background)

| 완료 | 내용 |
|------|------|
| Phase 3 | HTML 목업 12페이지 + `main.css` 디자인 토큰 + `app.js` 공통 유틸 |
| Phase 4 | REST ~158개 + WebSocket 3채널 API 명세 (`docs/02-design/api/`) |

**목업에서 확정된 디자인 시스템 요소:**
- 컬러 팔레트: 경동 블루 `#1E40AF`, 티얼 `#0F766E`, 상태 3색 (정상/주의/위험)
- 레이아웃 셸: GNB(56px) + LNB(220px, 접기 가능) + Content
- 컴포넌트 14종: 알람 배너, 요약 카드, 상태 배지, 필터 바, 데이터 테이블, 차트, 모달, 토스트, 탭, 프로그레스 바, 세그먼트 컨트롤, AI 채팅 패널, IoT 게이지, 스텝퍼

---

## 3. 범위 (Scope)

### In Scope
- Next.js 14 프로젝트 초기화 (App Router, TypeScript)
- shadcn/ui 설치 + MES 테마 커스터마이징 (CSS 변수 매핑)
- 공통 레이아웃 컴포넌트: Shell, GNB, LNB
- MES 전용 컴포넌트 14종 구현
- 다크모드 지원 (next-themes)
- Storybook 설정 (컴포넌트 문서화)

### Out of Scope
- 각 모듈 페이지 구현 (→ Phase 6)
- API 연동 (→ Phase 6)
- 인증/권한 (→ Phase 6)

---

## 4. 요구사항 (Requirements)

| ID | 요구사항 | 우선순위 |
|----|---------|---------|
| R-01 | Next.js 14 App Router + TypeScript 프로젝트 생성 | 필수 |
| R-02 | shadcn/ui 설치 + 경동 블루 테마 설정 | 필수 |
| R-03 | GNB 컴포넌트 (로고·검색·알림·사용자·다크모드 토글) | 필수 |
| R-04 | LNB 컴포넌트 (10개 모듈 메뉴·접기·활성 상태) | 필수 |
| R-05 | Shell 레이아웃 (GNB+LNB+Content 조합) | 필수 |
| R-06 | SummaryCard (normal/warning/critical 상태) | 필수 |
| R-07 | StatusBadge (색+아이콘+텍스트 3중 표기) | 필수 |
| R-08 | DataTable (정렬·필터·페이지네이션) | 필수 |
| R-09 | AlertBanner (critical 강제 노출) | 필수 |
| R-10 | BarChart (Pure SVG, 목업 동일 스타일) | 필수 |
| R-11 | Modal + Toast (MES 네임스페이스 유지) | 필수 |
| R-12 | Tabs, ProgressBar, SegmentControl | 필수 |
| R-13 | AIChat 패널 (플로팅, SSE 스트리밍 준비) | 중요 |
| R-14 | IoTGauge (센서값 + 임계치 표시) | 중요 |
| R-15 | Stepper (6단계 견적 마법사용) | 중요 |
| R-16 | 다크모드 (next-themes, CSS 변수 자동 전환) | 필수 |
| R-17 | Storybook 설정 + 컴포넌트별 Story 파일 | 보통 |

---

## 5. 기술 스택

| 영역 | 선택 | 근거 |
|------|------|------|
| 프레임워크 | Next.js 14 (App Router) | CLAUDE.md 확정 스택 |
| 언어 | TypeScript | CLAUDE.md 확정 스택 |
| UI 라이브러리 | shadcn/ui + Radix UI | 접근성·커스터마이징 최적 |
| 스타일 | Tailwind CSS v3 + CSS 변수 | shadcn/ui 기본, 목업 토큰 재사용 |
| 다크모드 | next-themes | Next.js 공식 권장 |
| 차트 | Recharts (+ 자체 SVG 보조) | SSR 안전, 목업 스타일 재현 |
| 문서화 | Storybook 8 | 컴포넌트 격리 개발 |
| 패키지 관리 | pnpm | 속도·디스크 효율 |

---

## 6. 디렉토리 구조 (예정)

```
frontend/
├── src/
│   ├── app/                    # Next.js App Router
│   │   └── layout.tsx          # Root Layout (Shell 포함)
│   ├── components/
│   │   ├── ui/                 # shadcn/ui 기본 컴포넌트
│   │   └── mes/                # MES 전용 컴포넌트
│   │       ├── layout/         # Shell, GNB, LNB
│   │       ├── data/           # DataTable, BarChart
│   │       ├── feedback/       # AlertBanner, Toast, StatusBadge
│   │       ├── input/          # FilterBar, SegmentControl
│   │       ├── overlay/        # Modal, AIChat
│   │       └── display/        # SummaryCard, ProgressBar, IoTGauge, Stepper
│   ├── lib/
│   │   └── utils.ts
│   └── styles/
│       └── globals.css         # CSS 변수 (목업 main.css → Tailwind 토큰)
├── .storybook/
├── tailwind.config.ts
└── package.json
```

---

## 7. 일정 (Milestones)

| 단계 | 내용 | 예상 |
|------|------|------|
| M1 | 프로젝트 초기화 + shadcn/ui + 테마 | 1세션 |
| M2 | Shell/GNB/LNB 레이아웃 | 1세션 |
| M3 | 필수 컴포넌트 8종 (R-06~R-12) | 1~2세션 |
| M4 | 확장 컴포넌트 3종 (R-13~R-15) | 1세션 |
| M5 | Storybook + 다크모드 검증 | 1세션 |

---

## 8. 위험 요소 (Risks)

| 위험 | 대응 |
|------|------|
| shadcn/ui 버전 호환성 | pnpm으로 버전 고정 |
| Recharts SSR 이슈 | dynamic import + `'use client'` |
| 목업 CSS 변수 → Tailwind 매핑 누락 | 토큰 매핑 테이블 design 문서에 명시 |
| Storybook + Next.js App Router 충돌 | Storybook 8 + Next.js 전용 addon 사용 |

---

## 9. 완료 기준 (Definition of Done)

- [ ] `frontend/` 디렉토리에 Next.js 프로젝트 실행 가능
- [ ] shadcn/ui 컴포넌트 + MES 테마 적용 확인
- [ ] 필수 컴포넌트 14종 구현 완료
- [ ] 다크모드 전환 동작 확인
- [ ] Storybook에서 모든 컴포넌트 렌더링 확인
- [ ] TypeScript 컴파일 에러 0건
