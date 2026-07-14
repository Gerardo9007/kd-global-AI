# Design: ui-integration
> KD Global Tec MES — Phase 6 UI 통합 설계
> 작성일: 2026-05-28 | 레벨: Dynamic | 참조: ui-integration.plan.md

---

## 1. 패키지 설치

```bash
cd frontend

# 핵심 패키지
pnpm add @tanstack/react-query axios zustand react-hook-form zod
pnpm add @tanstack/react-query-devtools

# MSW (Mock Service Worker)
pnpm add -D msw@latest

# 차트 확장 (Recharts LineChart용)
# 이미 설치됨: recharts

# MSW 초기화 (public/mockServiceWorker.js 생성)
npx msw init public/ --save
```

---

## 2. API 클라이언트 아키텍처

### 2-1. `src/lib/api/client.ts`

```ts
import axios from 'axios'

export const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1',
  headers: { 'Content-Type': 'application/json', 'Accept-Language': 'ko-KR' },
  timeout: 10_000,
})

// 요청 인터셉터: Bearer 토큰 자동 삽입
apiClient.interceptors.request.use((config) => {
  const token = typeof window !== 'undefined'
    ? sessionStorage.getItem('access_token')
    : null
  if (token) config.headers.Authorization = `Bearer ${token}`
  config.headers['X-Request-ID'] = crypto.randomUUID()
  return config
})

// 응답 인터셉터: 에러 표준화
apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    const code = err.response?.data?.error?.code
    if (code === 'UNAUTHORIZED') {
      sessionStorage.removeItem('access_token')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)
```

### 2-2. `src/lib/api/types.ts` — Phase 4 공통 응답 타입

```ts
export interface Pagination {
  page: number; limit: number; total: number; total_pages: number
}
export interface MetaInfo {
  timestamp: string; cached_at?: string; request_id: string
}
export interface SingleResponse<T> { data: T; meta: MetaInfo }
export interface ListResponse<T> { data: T[]; pagination: Pagination; meta: MetaInfo }
export interface ApiError {
  error: { code: string; message: string; details?: { field: string; code: string; message: string }[] }
  meta: MetaInfo
}

// 알람 공통 타입
export interface AlarmEvent {
  id: number
  type: 'critical' | 'warning'
  equipment: string
  lot?: string
  message: string
  time: string
  acked: boolean
}

// WebSocket 이벤트 공통 타입
export interface WsEvent<P = unknown> {
  type: string
  payload: P
  server_time: string
}
```

### 2-3. `src/lib/api/endpoints/dashboard.ts`

```ts
import { apiClient } from '../client'
import type { SingleResponse } from '../types'

export interface DashboardSummary {
  production: { value: number; unit: string; progress: number; status: string; trend: string; target: number }
  quality:    { value: string; unit: string; status: string; trend: string; topDefect: string }
  equipment:  { value: string; unit: string; status: string; alarms: number; total: number; running: number }
  shipment:   { value: number; unit: string; delayed: number; ontime: number; progress: number; status: string }
  asOf: string
}

export interface ProductionChartItem { label: string; value: number; target: number }
export interface EquipmentStatus     { name: string; status: string; line: string; uptime: number }
export interface QualityTrendItem    { label: string; value: number }
export interface ShipmentItem        { order: string; customer: string; item: string; dueDate: string; status: string; progress: number }

export const dashboardApi = {
  getSummary:      () => apiClient.get<SingleResponse<DashboardSummary>>('/dashboard/summary'),
  getProduction:   (period: 'today' | 'week' | 'month') =>
    apiClient.get<SingleResponse<{ chart: ProductionChartItem[] }>>('/dashboard/production', { params: { period } }),
  getEquipment:    () => apiClient.get<SingleResponse<{ items: EquipmentStatus[] }>>('/dashboard/equipment'),
  getQuality:      () => apiClient.get<SingleResponse<{ trend: QualityTrendItem[]; threshold: number }>>('/dashboard/quality'),
  getShipment:     () => apiClient.get<SingleResponse<{ schedule: ShipmentItem[] }>>('/dashboard/shipment'),
  getAlarms:       () => apiClient.get<SingleResponse<{ alarms: import('../types').AlarmEvent[] }>>('/dashboard/alarms'),
  ackAlarm:        (id: number) => apiClient.post(`/dashboard/alarms/${id}/ack`),
}
```

---

## 3. React Query 설정

### 3-1. `src/app/providers.tsx`

```tsx
'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { useState } from 'react'

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
    },
  }))
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  )
}
```

### 3-2. Root layout에 Providers 추가

```tsx
// src/app/layout.tsx 에 추가
import { Providers } from './providers'
// ThemeProvider 내부에 <Providers> 감싸기
```

### 3-3. 대시보드 Query 훅 — `src/hooks/use-dashboard.ts`

```ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { dashboardApi } from '@/lib/api/endpoints/dashboard'

export const DASHBOARD_KEYS = {
  summary:    ['dashboard', 'summary'],
  production: (period: string) => ['dashboard', 'production', period],
  equipment:  ['dashboard', 'equipment'],
  quality:    ['dashboard', 'quality'],
  shipment:   ['dashboard', 'shipment'],
  alarms:     ['dashboard', 'alarms'],
}

export function useDashboardSummary() {
  return useQuery({
    queryKey: DASHBOARD_KEYS.summary,
    queryFn:  () => dashboardApi.getSummary().then(r => r.data.data),
    refetchInterval: 30_000,   // 30초 자동 갱신
  })
}

export function useProductionChart(period: 'today' | 'week' | 'month') {
  return useQuery({
    queryKey: DASHBOARD_KEYS.production(period),
    queryFn:  () => dashboardApi.getProduction(period).then(r => r.data.data.chart),
    refetchInterval: 30_000,
  })
}

export function useAlarms() {
  return useQuery({
    queryKey: DASHBOARD_KEYS.alarms,
    queryFn:  () => dashboardApi.getAlarms().then(r => r.data.data.alarms),
    refetchInterval: 15_000,
  })
}

export function useAckAlarm() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => dashboardApi.ackAlarm(id),
    onSuccess:  () => qc.invalidateQueries({ queryKey: DASHBOARD_KEYS.alarms }),
  })
}
```

---

## 4. MSW 설정

### 4-1. `src/mocks/handlers/dashboard.ts`

```ts
import { http, HttpResponse, delay } from 'msw'
import dashboardJson from '../../../mockup/data/dashboard.json'

const BASE = 'http://localhost:8000/api/v1'

const meta = () => ({
  timestamp: new Date().toISOString(),
  request_id: crypto.randomUUID(),
})

export const dashboardHandlers = [
  http.get(`${BASE}/dashboard/summary`, async () => {
    await delay(200)
    return HttpResponse.json({ data: dashboardJson.summary, meta: meta() })
  }),

  http.get(`${BASE}/dashboard/production`, async ({ request }) => {
    await delay(300)
    const period = new URL(request.url).searchParams.get('period') ?? 'today'
    const data = dashboardJson.productionChart.map(item => ({
      ...item,
      value: period === 'week'  ? Math.round(item.value * 5.2) :
             period === 'month' ? Math.round(item.value * 22)  : item.value,
    }))
    return HttpResponse.json({ data: { chart: data }, meta: meta() })
  }),

  http.get(`${BASE}/dashboard/equipment`, async () => {
    await delay(150)
    return HttpResponse.json({ data: { items: dashboardJson.equipment }, meta: meta() })
  }),

  http.get(`${BASE}/dashboard/quality`, async () => {
    await delay(200)
    return HttpResponse.json({
      data: { trend: dashboardJson.qualityTrend, threshold: dashboardJson.qualityThreshold },
      meta: meta(),
    })
  }),

  http.get(`${BASE}/dashboard/shipment`, async () => {
    await delay(250)
    return HttpResponse.json({ data: { schedule: dashboardJson.shipmentSchedule }, meta: meta() })
  }),

  http.get(`${BASE}/dashboard/alarms`, async () => {
    await delay(100)
    return HttpResponse.json({ data: { alarms: dashboardJson.alarms }, meta: meta() })
  }),

  http.post(`${BASE}/dashboard/alarms/:id/ack`, async () => {
    await delay(150)
    return HttpResponse.json({ data: { success: true }, meta: meta() })
  }),

  // 인증
  http.post(`${BASE}/auth/login`, async () => {
    await delay(400)
    return HttpResponse.json({
      data: {
        access_token: 'mock-access-token',
        refresh_token: 'mock-refresh-token',
        token_type: 'Bearer',
        expires_in: 3600,
        user: { user_id: '1', employee_no: 'EMP001', name: '관리자', roles: ['system_admin'] },
      },
      meta: meta(),
    })
  }),
]
```

### 4-2. `src/mocks/browser.ts`

```ts
import { setupWorker } from 'msw/browser'
import { dashboardHandlers } from './handlers/dashboard'
// 추후 모듈별 핸들러 추가

export const worker = setupWorker(
  ...dashboardHandlers,
)
```

### 4-3. MSW 초기화 — `src/app/msw-init.tsx`

```tsx
'use client'
import { useEffect } from 'react'

export function MSWInit() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return
    import('../mocks/browser').then(({ worker }) => {
      worker.start({ onUnhandledRequest: 'bypass' })
    })
  }, [])
  return null
}
```

---

## 5. 인증 스토어 — `src/stores/auth.store.ts`

```ts
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface User { user_id: string; employee_no: string; name: string; roles: string[] }
interface AuthStore {
  user: User | null
  accessToken: string | null
  login: (token: string, user: User) => void
  logout: () => void
  hasRole: (role: string) => boolean
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      login: (token, user) => {
        sessionStorage.setItem('access_token', token)
        set({ user, accessToken: token })
      },
      logout: () => {
        sessionStorage.removeItem('access_token')
        set({ user: null, accessToken: null })
      },
      hasRole: (role) => get().user?.roles.includes(role) ?? false,
    }),
    { name: 'mes-auth', partialize: (s) => ({ user: s.user }) }
  )
)
```

---

## 6. 라우트 그룹 구조

### 6-1. `src/app/(dashboard)/layout.tsx`

```tsx
import { Shell } from '@/components/mes/layout/Shell'
import { MSWInit } from '../msw-init'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <MSWInit />
      <Shell>{children}</Shell>
    </>
  )
}
```

### 6-2. WebSocket 훅 — `src/hooks/use-websocket.ts`

```ts
'use client'
import { useEffect, useRef, useCallback } from 'react'

interface Options<T> {
  url: string
  onMessage: (event: T) => void
  enabled?: boolean
}

export function useWebSocket<T>({ url, onMessage, enabled = true }: Options<T>) {
  const wsRef   = useRef<WebSocket | null>(null)
  const handler = useRef(onMessage)
  handler.current = onMessage

  const connect = useCallback(() => {
    const token = sessionStorage.getItem('access_token')
    const ws = new WebSocket(`${url}?token=${token ?? 'mock'}`)
    wsRef.current = ws

    ws.onmessage = (e) => {
      try { handler.current(JSON.parse(e.data)) } catch { /* ignore */ }
    }
    ws.onclose = (e) => {
      if (e.code !== 1000 && enabled) {
        setTimeout(connect, 3_000)   // 3초 재연결
      }
    }
    return ws
  }, [url, enabled])

  useEffect(() => {
    if (!enabled) return
    const ws = connect()
    return () => ws.close(1000)
  }, [connect, enabled])
}
```

---

## 7. M1 AI 대시보드 페이지 설계

### 7-1. `src/app/(dashboard)/dashboard/page.tsx` 구조

```
DashboardPage
├── PageHeader (제목 + 자동갱신 인디케이터 + SegmentControl)
├── AlertBanner[] (critical 알람, onDismiss 없음 — BR-4)
├── SummaryCards (4개 — React Query)
├── ChartGrid (2×2)
│   ├── ProductionBarChart (기간 필터 연동)
│   ├── EquipmentStatusGrid (8개 설비 셀)
│   ├── QualityLineChart (꺾은선 + 임계치 점선)
│   └── ShipmentProgressList
└── AlarmTable (DataTable + ack 기능)
```

### 7-2. 컴포넌트 데이터 흐름

```
useDashboardSummary()  →  SummaryCard ×4
useProductionChart()   →  BarChart (Recharts)
useEquipment()         →  EquipmentGrid
useQualityTrend()      →  LineChart (Recharts) + 임계치 점선
useShipment()          →  ShipmentTable
useAlarms()            →  AlarmTable + AlertBanner (critical)
useAckAlarm()          →  AlarmTable 행의 "확인" 버튼
useWebSocket()         →  알람 실시간 추가 (queryClient.invalidate)
```

### 7-3. 설비 현황 그리드 상태 매핑

| 상태값 | 셀 색상 | 배지 |
|-------|--------|------|
| `normal` | bg-normal/5 border-normal | 🟢 정상 |
| `warning` | bg-warning/5 border-warning | 🟡 주의 |
| `critical` | bg-critical/5 border-critical 🔴 애니메이션 | 🔴 위험 |
| `stopped` | bg-muted border-border | ⬜ 정지 |

### 7-4. QualityLineChart — Recharts 구성

```tsx
// Recharts LineChart + ReferenceLine으로 임계치 점선
<LineChart data={trend}>
  <Line dataKey="value" stroke="#2563EB" strokeWidth={2} dot={false} />
  <ReferenceLine y={threshold} stroke="#DC2626" strokeDasharray="4 2" label="기준" />
  <XAxis dataKey="label" />
  <YAxis domain={[0, 6]} tickFormatter={(v) => `${v}%`} />
  <Tooltip formatter={(v) => `${v}%`} />
</LineChart>
```

---

## 8. 로그인 페이지 설계

### `src/app/login/page.tsx` — React Hook Form + Zod

```ts
// 스키마
const loginSchema = z.object({
  employee_no: z.string().min(1, '사번을 입력하세요'),
  password:    z.string().min(8, '비밀번호는 8자 이상입니다'),
})

// 성공 처리
// useAuthStore.login(token, user) → router.push('/dashboard')
```

**화면 구성:**
- 중앙 카드 (경동글로벌텍 로고 + 사번/비밀번호 입력 + 로그인 버튼)
- Mock: 아무 사번 + `password1!` 로 로그인 성공
- 실패: 3회 후 "로그인 실패 횟수를 초과하면 잠금됩니다" 경고

---

## 9. 모듈별 페이지 공통 패턴

모든 모듈 페이지는 아래 구조를 따른다:

```tsx
// src/app/(dashboard)/{module}/page.tsx
'use client'

export default function ModulePage() {
  return (
    <div className="space-y-5">
      {/* 1. 페이지 헤더 */}
      <PageHeader title="모듈명" subtitle="설명" actions={<Button>+ 등록</Button>} />

      {/* 2. 위험 알람 (해당 모듈 한정) */}
      {criticalAlarms.map(a => <AlertBanner key={a.id} message={a.message} />)}

      {/* 3. 서브탭 (있는 경우) */}
      <Tabs defaultValue="tab1">...</Tabs>

      {/* 4. 필터 바 */}
      <FilterBar onSearch={...} filters={[...]} actions={...} />

      {/* 5. 데이터 테이블 or 카드 그리드 */}
      <DataTable columns={columns} data={data} loading={isLoading} pagination={...} />
    </div>
  )
}
```

---

## 10. `PageHeader` 공통 컴포넌트

```tsx
// src/components/mes/layout/PageHeader.tsx
interface PageHeaderProps {
  title: string
  subtitle?: string
  actions?: React.ReactNode
  meta?: React.ReactNode     // 자동갱신 인디케이터 등
}

// 렌더:
// <div class="flex items-center justify-between mb-6">
//   <div><h1 class="text-2xl font-bold">{title}</h1> <p>{subtitle}</p></div>
//   <div class="flex gap-3">{meta}{actions}</div>
// </div>
```

---

## 11. 구현 순서 체크리스트 (Do Phase)

```
[ ] Step 1: 패키지 설치 (TanStack Query, axios, zustand, msw, react-hook-form, zod)
[ ] Step 2: MSW 초기화 (public/mockServiceWorker.js)
[ ] Step 3: lib/api/client.ts + types.ts
[ ] Step 4: stores/auth.store.ts
[ ] Step 5: app/providers.tsx (QueryClientProvider)
[ ] Step 6: app/layout.tsx 업데이트 (Providers 추가)
[ ] Step 7: mocks/handlers/dashboard.ts + browser.ts
[ ] Step 8: app/(dashboard)/layout.tsx 라우트 그룹
[ ] Step 9: app/login/page.tsx
[ ] Step 10: lib/api/endpoints/dashboard.ts + hooks/use-dashboard.ts
[ ] Step 11: components/mes/layout/PageHeader.tsx
[ ] Step 12: app/(dashboard)/dashboard/page.tsx (M1 완성)
[ ] Step 13: mocks/handlers/ 나머지 모듈 핸들러
[ ] Step 14: app/(dashboard)/ 나머지 9개 모듈 페이지 (P2·P3)
[ ] Step 15: TypeScript 검증 + 빌드 확인
```

---

## 12. 완료 기준 (Gap Analysis 기준)

| 항목 | 기준 |
|------|------|
| 라우트 | 10개 모듈 + 로그인 접근 가능 |
| API 클라이언트 | axios 인터셉터 + 에러 핸들링 |
| MSW | 모든 API 호출 Mock 처리 (Network 탭 확인) |
| M1 대시보드 | 4대 카드 + 4개 차트 + 알람 테이블 |
| 자동 갱신 | 30초 주기 + 인디케이터 |
| 로그인 | Mock 인증 → 대시보드 이동 |
| TypeScript | 에러 0건 |
| 빌드 | `pnpm build` 성공 |
