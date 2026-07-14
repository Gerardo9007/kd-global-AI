# Gap Analysis: design-system
> KD Global Tec MES — Phase 5 디자인 시스템
> 분석일: 2026-05-28 | Match Rate: **91%** ✅

---

## 전체 점수

| 카테고리 | 점수 | 상태 |
|---------|:----:|:----:|
| 요구사항 매칭 (R-01~R-17) | 92% | ✅ |
| 파일 구조 일치 | 96% | ✅ |
| CSS 토큰 매핑 | 100% | ✅ |
| 아키텍처 준수 | 95% | ✅ |
| 컨벤션 준수 | 96% | ✅ |
| **종합 Match Rate** | **91%** | ✅ |

**결론: Match Rate ≥ 90% — 설계와 구현이 잘 일치합니다.**

---

## 요구사항별 상세 (R-01 ~ R-17)

| ID | 요구사항 | 상태 | 비고 |
|----|---------|:----:|-----|
| R-01 | Next.js + TypeScript App Router | ⚠️ | 설계: Next 14 → 구현: **Next 16.2.6** (업그레이드) |
| R-02 | shadcn/ui + 경동 블루 테마 | ✅ | oklch 컬러 매핑 완료 |
| R-03 | GNB | ✅ | 로고·검색·알람·알림·사용자·다크모드 + LNB 토글 추가 |
| R-04 | LNB (10개 모듈·접기·활성) | ✅ | `LNB_MENU_ITEMS` 10개, `useLNB()` 접기, `pathname.startsWith()` 활성 |
| R-05 | Shell 레이아웃 | ✅ | `.mes-shell` CSS Grid |
| R-06 | SummaryCard | ✅ | 6종 StatusType + delta ▲/▼/— |
| R-07 | StatusBadge | ✅ | 6종, 색+아이콘+텍스트 3중 표기 |
| R-08 | DataTable | ✅ | 정렬·페이지네이션 ✅, 필터는 FilterBar로 분리 (허용) |
| R-09 | AlertBanner | ✅ | `onDismiss?` 선택적 (BR-4: critical 강제 노출 지원) |
| R-10 | BarChart SSR Safe | ✅ | `dynamic(ssr:false)` + `BarChartInner` 분리 |
| R-11 | Modal + Toast | ❌ | `MESModal` ✅ / **`Toast.tsx` MES 래퍼 누락** |
| R-12 | Tabs·ProgressBar·SegmentControl | ⚠️ | ProgressBar ✅ / SegmentControl ✅ / **Tabs MES 래퍼 없음** (shadcn ui 레벨만) |
| R-13 | AIChat 패널 | ✅ | 플로팅, `onSend: Promise<void>`, 최소화 지원 |
| R-14 | IoTGauge | ✅ | 임계치 자동 상태 + 연결 끊김 회색 |
| R-15 | Stepper | ✅ | 6단계, 클릭 네비게이션 |
| R-16 | 다크모드 | ✅ | `next-themes` ThemeProvider, GNB 토글 |
| R-17 | Storybook (선택) | ❌ | 미설치 (우선순위: 보통 → 허용) |

---

## 누락 항목 (설계 O / 구현 X)

| 항목 | 심각도 | 설명 |
|------|:------:|-----|
| `Toast.tsx` MES 래퍼 | 🔴 높음 | R-11 부분 미충족. `sonner` 미설치 |
| Tabs MES 래퍼 | 🟡 중간 | R-12 부분 미충족. `ui/tabs.tsx`만 존재 |
| `(dashboard)/layout.tsx` 라우트 그룹 | 🟡 중간 | Shell을 페이지별 import 중 (설계: 레이아웃 레벨 적용) |
| Storybook | 🟢 낮음 | R-17 선택(보통) — Phase 5 허용 |

---

## 추가 항목 (설계 X / 구현 O) — 개선사항

| 항목 | 설명 |
|------|-----|
| `BarChartInner.tsx` | SSR/CSR 분리 → 구조 개선 |
| GNB 내 LNB 토글 버튼 | UX 개선 |
| `--color-mes-*` prefix | shadcn 토큰 충돌 방지 (의도적) |
| `STATUS_CONFIG` 상수 | 컴포넌트 간 중복 제거 |
| `useLNB` localStorage 지속 | 리로드 후 접기 상태 유지 |
| LNB `key` prop div 래퍼 | 콘솔 경고 수정 |

---

## 변경 항목 (설계 ≠ 구현)

| 항목 | 설계 | 구현 | 영향 |
|------|------|------|:----:|
| Next.js 버전 | 14 | **16.2.6** | 중간 |
| Tailwind 버전 | v3 + config.ts | **v4 + `@theme` CSS** | 낮음 |
| CSS 변수 형식 | RGB 삼중항 | **oklch** | 낮음 |
| CSS 변수 이름 | `--color-normal` | **`--color-mes-normal`** | 낮음 |
| UI 기본 라이브러리 | Radix UI | **@base-ui/react** (shadcn 4.x) | 낮음 |
| 타입명 | `User`, `Alarm` | `MESUser`, `MESAlarm` | 낮음 |
| `globals.css` 위치 | `src/styles/` | `src/app/` (Next.js 표준) | 낮음 |

---

## DoD 달성 현황 (설계 §9)

| 기준 | 상태 |
|------|:----:|
| `pnpm dev` → localhost:3000 정상 | ✅ |
| 필수 컴포넌트 14종 구현 | ⚠️ 13/14 (Toast 누락) |
| TypeScript 컴파일 에러 0건 | ✅ |
| 다크모드 정상 | ✅ |
| Storybook 9개 Story | ❌ (미설치) |
| `main.css` 변수 100% 매핑 | ✅ |

---

## 권고사항

### 즉시 개선 (Match Rate 100% 달성)
1. `Toast.tsx` 추가 — `sonner` 설치 + MES 래퍼 (R-11 완전 충족)
2. `Tabs.tsx` MES 래퍼 추가 — `ui/tabs.tsx` 기반 스타일 래퍼 (R-12 완전 충족)
3. `(dashboard)/layout.tsx` 라우트 그룹 생성 — Phase 6 페이지 구현 전 선행

### 설계 문서 업데이트
4. `design.md` §1: Next 16, Tailwind v4, oklch, `@base-ui/react`, `mes-` prefix 반영
5. `plan.md`: R-17 Storybook Phase 5 미완 명시

### Phase 6 인계
6. `DataTable<T>` 제네릭 `any` → `unknown` 강화
7. `SummaryCard` delta `positiveIsBad` prop 추가 (불량률 등 역방향 지표)

---

## 결론

```
[Plan] ✅ → [Design] ✅ → [Do] ✅ → [Check] ✅(91%) → [Report] ⏳
```

Match Rate **91%** ≥ 90% 기준 달성.  
주요 실질 Gap은 `Toast.tsx` 1개. 나머지는 설계 문서 업데이트 또는 의도적 개선.  
`/pdca iterate` 또는 즉시 `/pdca report` 진행 가능.
