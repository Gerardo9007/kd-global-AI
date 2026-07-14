# Design: design-system
> KD Global Tec MES — Phase 5 디자인 시스템 설계
> 작성일: 2026-05-28 | 레벨: Dynamic | 참조: design-system.plan.md

---

## 1. 프로젝트 초기화 명세

### 1-1. 디렉토리 위치

```
C:\gerardo\01 SmallSF\KD-Global-Tec\
└── frontend/          ← Next.js 프로젝트 루트
```

### 1-2. 초기화 명령

```bash
# pnpm 설치 (없는 경우)
npm install -g pnpm

# Next.js 14 프로젝트 생성
pnpm create next-app@latest frontend \
  --typescript \
  --tailwind \
  --eslint \
  --app \
  --src-dir \
  --import-alias "@/*" \
  --no-git

cd frontend

# shadcn/ui 초기화
pnpm dlx shadcn@latest init

# 추가 패키지
pnpm add next-themes recharts lucide-react clsx tailwind-merge
pnpm add -D @storybook/nextjs @storybook/addon-essentials storybook
```

### 1-3. shadcn/ui 초기화 옵션

```
Which style would you like to use? › Default
Which color would you like to use as base color? › Slate
Would you like to use CSS variables for colors? › Yes
```

### 1-4. 설치할 shadcn/ui 컴포넌트

```bash
pnpm dlx shadcn@latest add button input select badge card
pnpm dlx shadcn@latest add dialog sheet tabs progress
pnpm dlx shadcn@latest add table tooltip dropdown-menu
pnpm dlx shadcn@latest add avatar separator scroll-area
```

---

## 2. 디자인 토큰 매핑 (목업 CSS → Tailwind)

### 2-1. globals.css — CSS 변수 (목업 `main.css` 직접 이전)

```css
/* src/styles/globals.css */
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    /* shadcn/ui 기본 토큰 재정의 */
    --background: 248 250 252;       /* #F8FAFC */
    --foreground: 15 23 42;          /* #0F172A */
    --card: 255 255 255;             /* #FFFFFF */
    --card-foreground: 15 23 42;
    --primary: 30 64 175;            /* #1E40AF 경동 블루 */
    --primary-foreground: 255 255 255;
    --secondary: 15 118 110;         /* #0F766E 티얼 */
    --secondary-foreground: 255 255 255;
    --muted: 148 163 184;            /* #94A3B8 */
    --muted-foreground: 100 116 139; /* #64748B */
    --border: 226 232 240;           /* #E2E8F0 */
    --radius: 0.5rem;

    /* MES 전용 시맨틱 토큰 */
    --color-normal: 22 163 74;       /* #16A34A */
    --color-warning: 202 138 4;      /* #CA8A04 */
    --color-critical: 220 38 38;     /* #DC2626 */
    --color-info: 37 99 235;         /* #2563EB */

    /* 레이아웃 */
    --gnb-height: 56px;
    --lnb-width: 220px;
    --lnb-width-collapsed: 56px;
  }

  .dark {
    --background: 15 23 42;          /* #0F172A */
    --foreground: 226 232 240;       /* #E2E8F0 */
    --card: 30 41 59;                /* #1E293B */
    --card-foreground: 226 232 240;
    --border: 51 65 85;              /* #334155 */
    --muted: 100 116 139;
    --muted-foreground: 148 163 184;
  }
}
```

### 2-2. tailwind.config.ts 확장

```ts
// tailwind.config.ts
import type { Config } from 'tailwindcss'

const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        normal: 'rgb(var(--color-normal) / <alpha-value>)',
        warning: 'rgb(var(--color-warning) / <alpha-value>)',
        critical: 'rgb(var(--color-critical) / <alpha-value>)',
        info: 'rgb(var(--color-info) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Pretendard', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      height: {
        gnb: 'var(--gnb-height)',
      },
      width: {
        lnb: 'var(--lnb-width)',
        'lnb-collapsed': 'var(--lnb-width-collapsed)',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
}
export default config
```

---

## 3. 파일 구조

```
frontend/src/
├── app/
│   ├── layout.tsx                  # Root layout — ThemeProvider + Shell
│   ├── page.tsx                    # / → redirect to /dashboard
│   └── (dashboard)/
│       └── layout.tsx              # Shell 레이아웃 적용
├── components/
│   ├── ui/                         # shadcn/ui 자동 생성 (수정 금지)
│   └── mes/
│       ├── layout/
│       │   ├── Shell.tsx
│       │   ├── GNB.tsx
│       │   └── LNB.tsx
│       ├── feedback/
│       │   ├── AlertBanner.tsx
│       │   ├── StatusBadge.tsx
│       │   └── Toast.tsx           # shadcn/ui Sonner 래퍼
│       ├── data/
│       │   ├── DataTable.tsx
│       │   └── BarChart.tsx
│       ├── display/
│       │   ├── SummaryCard.tsx
│       │   ├── ProgressBar.tsx
│       │   ├── IoTGauge.tsx
│       │   └── Stepper.tsx
│       ├── input/
│       │   ├── FilterBar.tsx
│       │   └── SegmentControl.tsx
│       └── overlay/
│           ├── MESModal.tsx
│           └── AIChat.tsx
├── lib/
│   └── utils.ts                    # cn() 유틸리티
├── hooks/
│   └── use-lnb.ts                  # LNB 접기 상태
├── types/
│   └── mes.ts                      # 공통 타입 (StatusType, etc.)
└── styles/
    └── globals.css
```

---

## 4. 컴포넌트 상세 명세

### 4-1. Shell / GNB / LNB

#### Shell.tsx
```tsx
// 레이아웃: CSS Grid (GNB 고정 + LNB sticky + Content 스크롤)
interface ShellProps {
  children: React.ReactNode
}
// grid-template: "gnb gnb" / "lnb content"
// lnbCollapsed 상태: useLNB() 훅에서 관리
```

#### GNB.tsx
```tsx
interface GNBProps {
  criticalAlarmCount?: number   // 0이면 배지 숨김
  notificationCount?: number
  user: { name: string; role: string; initials: string }
}
// 구성: 로고 | 검색바(max-w-[400px]) | 위험알람배지(애니메이션) | 알림버튼 | 사용자버튼 | 다크모드토글
// 배경: bg-primary-dark (--color-primary-dark: #1E3A8A)
```

#### LNB.tsx
```tsx
interface LNBItem {
  href: string
  icon: string          // emoji or LucideIcon name
  label: string
  moduleCode: string    // 'M1' ~ 'M10'
}
// 10개 모듈 메뉴 + 접기 버튼
// active: usePathname()으로 현재 경로 비교
// collapsed: width 56px, icon만 표시 (tooltip으로 label)
```

**LNB 메뉴 정의:**
| 순서 | 경로 | 아이콘 | 레이블 |
|------|------|-------|-------|
| 1 | /dashboard | 📊 | AI 대시보드 |
| 2 | /inventory | 📦 | 입고재고관리 |
| 3 | /quotation | 💰 | 수주견적AI |
| 4 | /shipment | 🚚 | 출하물류관리 |
| 5 | /process | ⚙️ | 공정관리 |
| 6 | /admin | 👥 | 사용자/시스템 |
| 7 | /master | 📋 | 기준정보관리 |
| 8 | /data-mgmt | 🗄️ | 데이터관리 |
| 9 | /ai-agent | 🤖 | AI Agent |
| 10 | /kpi | 📈 | KPI 관리 |

---

### 4-2. StatusBadge

```tsx
type StatusType = 'normal' | 'warning' | 'critical' | 'info' | 'approved' | 'pending'

interface StatusBadgeProps {
  status: StatusType
  label?: string       // 미지정 시 기본 레이블 사용
  showIcon?: boolean   // 기본 true
  size?: 'sm' | 'md'  // 기본 md
}
```

| status | 아이콘 | 기본 레이블 | 배경색 |
|--------|-------|-----------|-------|
| normal | ● | 정상 | bg-normal/10 text-normal |
| warning | ▲ | 주의 | bg-warning/10 text-warning |
| critical | ■ | 위험 | bg-critical/10 text-critical |
| info | ℹ | 정보 | bg-info/10 text-info |
| approved | ✓ | 승인 | bg-green-100 text-green-700 |
| pending | ○ | 대기 | bg-gray-100 text-gray-500 |

---

### 4-3. SummaryCard

```tsx
interface SummaryCardProps {
  title: string
  value: string | number
  unit?: string
  status: StatusType
  delta?: { value: number; label: string }   // 전일 대비 증감
  icon?: React.ReactNode
  onClick?: () => void
}
// 카드 테두리: border-l-4 (status 색상)
// delta: 양수=초록/음수=빨강 화살표
```

---

### 4-4. AlertBanner

```tsx
interface AlertBannerProps {
  message: string
  detail?: string
  timestamp?: string
  actions?: Array<{ label: string; onClick: () => void; variant?: 'default' | 'destructive' }>
  onDismiss?: () => void     // undefined이면 닫기 버튼 없음 (BR-4: critical 강제 노출)
}
// 목업 스타일: bg-red-50 border-l-4 border-critical
```

---

### 4-5. DataTable

```tsx
interface Column<T> {
  key: keyof T
  header: string
  width?: string
  render?: (value: T[keyof T], row: T) => React.ReactNode
  sortable?: boolean
}

interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[]
  loading?: boolean
  pagination?: { page: number; pageSize: number; total: number; onChange: (page: number) => void }
  onSearch?: (query: string) => void
  emptyMessage?: string
}
// 정렬: 클라이언트 사이드 (서버 사이드는 Phase 6)
// 페이지네이션: 10/20/50건 선택
```

---

### 4-6. BarChart

```tsx
interface BarChartData {
  label: string
  value: number
  color?: string      // 미지정 시 primary-light
}

interface BarChartProps {
  data: BarChartData[]
  height?: number      // 기본 200
  title?: string
  unit?: string        // y축 단위 레이블
}
// Recharts ResponsiveContainer + BarChart 사용
// 툴팁: 한국어 포맷 (toLocaleString('ko-KR'))
// SSR 안전: dynamic import + ssr: false
```

---

### 4-7. FilterBar

```tsx
interface FilterBarProps {
  onSearch?: (query: string) => void
  searchPlaceholder?: string
  filters?: Array<{
    key: string
    label: string
    options: Array<{ value: string; label: string }>
    onChange: (value: string) => void
  }>
  actions?: React.ReactNode      // 우측 버튼 영역
  className?: string
}
```

---

### 4-8. SegmentControl

```tsx
interface SegmentOption {
  value: string
  label: string
}

interface SegmentControlProps {
  options: SegmentOption[]
  value: string
  onChange: (value: string) => void
  size?: 'sm' | 'md'
}
// 기간 선택 (오늘/주/월/지정)에 주로 사용
```

---

### 4-9. ProgressBar

```tsx
interface ProgressBarProps {
  value: number          // 0~100
  status?: StatusType    // 색상 결정
  showLabel?: boolean    // 우측 % 표시
  animate?: boolean      // 마운트 시 0→value 애니메이션
  size?: 'sm' | 'md' | 'lg'
}
```

---

### 4-10. MESModal

```tsx
interface MESModalProps {
  open: boolean
  onClose: () => void
  title: string
  size?: 'sm' | 'md' | 'lg' | 'xl'   // 기본 md (max-w-lg)
  footer?: React.ReactNode
  children: React.ReactNode
}
// shadcn/ui Dialog 기반
// 외부 클릭으로 닫히지 않는 옵션 지원 (critical 확인 모달용)
```

---

### 4-11. AIChat (플로팅 패널)

```tsx
interface AIChatMessage {
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

interface AIChatProps {
  title?: string          // 기본 "AI Agent"
  placeholder?: string
  onSend: (message: string) => Promise<void>   // SSE 스트리밍 준비
  messages: AIChatMessage[]
  loading?: boolean
  position?: 'bottom-right' | 'bottom-left'   // 기본 bottom-right
}
// Phase 6에서 실제 API 연동; Phase 5에서는 UI만 구현
// 최소화/최대화 토글 지원
```

---

### 4-12. IoTGauge

```tsx
interface IoTGaugeProps {
  label: string
  value: number
  unit: string
  min: number
  max: number
  warningThreshold: number
  criticalThreshold: number
  timestamp?: Date
  connected?: boolean     // false: 점멸 애니메이션 없이 회색
}
// 현재 값 위치에 따라 status 자동 계산
// SVG 반원 게이지 (Recharts RadialBarChart 사용)
```

---

### 4-13. Stepper

```tsx
interface Step {
  title: string
  description?: string
}

interface StepperProps {
  steps: Step[]
  currentStep: number     // 0-indexed
  onStepClick?: (index: number) => void   // undefined이면 클릭 비활성
}
// 수주견적 마법사 6단계용 (수평 레이아웃)
// 완료=체크, 현재=강조, 미완=회색
```

---

## 5. 다크모드 구현

### 5-1. Root Layout 설정

```tsx
// src/app/layout.tsx
import { ThemeProvider } from 'next-themes'

export default function RootLayout({ children }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
          {children}
        </ThemeProvider>
      </body>
    </html>
  )
}
```

### 5-2. 다크모드 토글 (GNB 내)

```tsx
// GNB 내 ThemeToggle 버튼
// useTheme() → theme, setTheme()
// 아이콘: Sun (라이트) / Moon (다크) — lucide-react
```

---

## 6. Storybook 설정

### 6-1. 초기화

```bash
pnpm dlx storybook@latest init --type nextjs
```

### 6-2. Story 파일 위치

```
frontend/src/components/mes/**/*.stories.tsx
```

### 6-3. 필수 Story 목록

| 컴포넌트 | Story 케이스 |
|---------|------------|
| StatusBadge | All 6 variants |
| SummaryCard | normal / warning / critical + delta |
| AlertBanner | with-dismiss / no-dismiss (BR-4) |
| DataTable | loading / empty / paginated |
| BarChart | 단색 / 멀티컬러 |
| ProgressBar | All statuses + animate |
| IoTGauge | normal / warning / critical / disconnected |
| Stepper | step-1 / step-3 / completed |
| AIChat | empty / messages / loading |

---

## 7. 타입 정의

### 7-1. src/types/mes.ts

```ts
export type StatusType = 'normal' | 'warning' | 'critical' | 'info' | 'approved' | 'pending'

export type ModuleCode = 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'M6' | 'M7' | 'M8' | 'M9' | 'M10'

export interface User {
  id: string
  name: string
  role: string
  initials: string
  modulePermissions: ModuleCode[]
}

export interface Alarm {
  id: string
  level: 'critical' | 'warning'
  message: string
  module: ModuleCode
  timestamp: Date
  acknowledged: boolean
}
```

---

## 8. 구현 순서 (Do Phase 체크리스트)

```
[ ] Step 1: 프로젝트 초기화 + shadcn/ui + Tailwind 테마
[ ] Step 2: globals.css — CSS 변수 매핑
[ ] Step 3: types/mes.ts — 공통 타입
[ ] Step 4: Shell + GNB + LNB 레이아웃
[ ] Step 5: StatusBadge + AlertBanner
[ ] Step 6: SummaryCard + ProgressBar
[ ] Step 7: FilterBar + SegmentControl
[ ] Step 8: DataTable
[ ] Step 9: BarChart (dynamic import)
[ ] Step 10: MESModal + Toast 래퍼
[ ] Step 11: AIChat 패널
[ ] Step 12: IoTGauge + Stepper
[ ] Step 13: 다크모드 검증
[ ] Step 14: Storybook Story 파일 작성
```

---

## 9. 완료 기준 (Gap Analysis 기준)

| 항목 | 기준 |
|------|------|
| 프로젝트 실행 | `pnpm dev` → localhost:3000 정상 |
| 컴포넌트 수 | 필수 14종 전체 구현 |
| TypeScript | 컴파일 에러 0건 |
| 다크모드 | 모든 컴포넌트 light/dark 정상 렌더링 |
| Storybook | `pnpm storybook` → 9개 컴포넌트 Story 정상 |
| CSS 토큰 | 목업 `main.css` 변수 100% 매핑 |
