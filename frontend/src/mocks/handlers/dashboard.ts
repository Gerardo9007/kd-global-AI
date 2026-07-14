import { http, HttpResponse, delay } from 'msw'
import dashboardJson from '@/mocks/data/dashboard.json'

const BASE = 'http://localhost:8000/api/v1'

const meta = () => ({
  timestamp:  new Date().toISOString(),
  request_id: crypto.randomUUID(),
})

export const dashboardHandlers = [
  // ── 기존 레거시 엔드포인트 (stub router 호환) ──────────────────────────────

  http.get(`${BASE}/dashboard/summary`, async ({ request }) => {
    await delay(200)
    const period = new URL(request.url).searchParams.get('period') ?? 'today'
    void period
    return HttpResponse.json({ data: dashboardJson.summary, meta: meta() })
  }),

  http.get(`${BASE}/dashboard/production`, async ({ request }) => {
    await delay(300)
    const period = new URL(request.url).searchParams.get('period') ?? 'today'
    const chart = dashboardJson.productionChart.map(item => ({
      ...item,
      value:  period === 'week'  ? Math.round(item.value * 5.2) :
              period === 'month' ? Math.round(item.value * 22)  : item.value,
      actual: period === 'week'  ? Math.round(item.actual * 5.2) :
              period === 'month' ? Math.round(item.actual * 22)  : item.actual,
    }))
    return HttpResponse.json({ data: { chart }, meta: meta() })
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

  // ── 새 엔드포인트 (dashboard_router.py v2) ─────────────────────────────────

  // 1) KPI 요약
  http.get(`${BASE}/dashboard/kpi-summary`, async () => {
    await delay(200)
    return HttpResponse.json({ data: dashboardJson.kpiSummary, meta: meta() })
  }),

  // 2) 공정별 생산량 차트
  http.get(`${BASE}/dashboard/production-chart`, async ({ request }) => {
    await delay(300)
    const period = new URL(request.url).searchParams.get('period') ?? 'today'
    const data = dashboardJson.productionChart.map(item => ({
      ...item,
      actual: period === 'week'  ? Math.round(item.actual * 5.2) :
              period === 'month' ? Math.round(item.actual * 22)  : item.actual,
    }))
    return HttpResponse.json({ data }, meta())
  }),

  // 3) 설비 현황
  http.get(`${BASE}/dashboard/equipment-status`, async () => {
    await delay(150)
    return HttpResponse.json({ data: dashboardJson.equipment }, meta())
  }),

  // 4) 품질 트렌드
  http.get(`${BASE}/dashboard/quality-trend`, async () => {
    await delay(200)
    return HttpResponse.json({
      data: {
        trend:     dashboardJson.qualityTrend,
        threshold: dashboardJson.qualityThreshold,
      },
    }, meta())
  }),

  // 5) 출하 일정
  http.get(`${BASE}/dashboard/shipment-schedule`, async () => {
    await delay(250)
    return HttpResponse.json({ data: dashboardJson.shipmentSchedule }, meta())
  }),

  // 6) 설정 조회
  http.get(`${BASE}/dashboard/settings`, async () => {
    await delay(100)
    return HttpResponse.json({ data: dashboardJson.settings }, meta())
  }),

  // 7) 설정 수정
  http.put(`${BASE}/dashboard/settings`, async () => {
    await delay(200)
    return HttpResponse.json({ status: 'updated' })
  }),

  // 8) 알람 ack (PATCH)
  http.patch(`${BASE}/dashboard/alarms/:id/ack`, async ({ params }) => {
    await delay(150)
    return HttpResponse.json({ status: 'acked', alarm_id: params['id'] })
  }),
]
