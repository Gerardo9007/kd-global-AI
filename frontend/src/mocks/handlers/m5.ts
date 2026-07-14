import { http, HttpResponse } from 'msw'
import data from '../data/m5.json'

const BASE = 'http://localhost:8000/api/v1'

let alarms = [...data.alarms] as typeof data.alarms

export const m5Handlers = [
  // 설비 목록
  http.get(`${BASE}/equipment`, ({ request }) => {
    const url = new URL(request.url)
    const lineId = url.searchParams.get('line_id')
    const status = url.searchParams.get('status')
    const type = url.searchParams.get('type')
    let eq = [...data.equipment] as typeof data.equipment
    if (lineId) eq = eq.filter(e => e.line_id === lineId)
    if (status) eq = eq.filter(e => e.status === status)
    if (type) eq = eq.filter(e => e.type === type)
    return HttpResponse.json(eq)
  }),

  // 설비 단건
  http.get(`${BASE}/equipment/:id`, ({ params }) => {
    const eq = data.equipment.find(e => e.id === params.id)
    if (!eq) return HttpResponse.json({ detail: 'Not found' }, { status: 404 })
    return HttpResponse.json({
      ...eq,
      thresholds: [
        { metric_type: 'temperature', warn_min: 10.0, warn_max: 80.0, crit_min: 0.0, crit_max: 100.0 },
        { metric_type: 'pressure',    warn_min: 0.5,  warn_max: 8.0,  crit_min: 0.0, crit_max: 10.0 },
        { metric_type: 'current',     warn_min: 5.0,  warn_max: 45.0, crit_min: 0.0, crit_max: 50.0 },
      ],
    })
  }),

  // 설비 시계열 메트릭 (60 포인트 생성)
  http.get(`${BASE}/equipment/:id/metrics`, ({ params, request }) => {
    const url = new URL(request.url)
    const metricType = url.searchParams.get('metric_type') ?? 'temperature'
    const baseVal = metricType === 'temperature' ? 65 : metricType === 'pressure' ? 5 : 30
    const unit = metricType === 'temperature' ? '°C' : metricType === 'pressure' ? 'bar' : 'A'
    const points = Array.from({ length: 60 }, (_, i) => ({
      recorded_at: new Date(Date.now() - (59 - i) * 60_000).toISOString(),
      value: +(baseVal + (Math.random() - 0.5) * baseVal * 0.1).toFixed(2),
      unit,
    }))
    return HttpResponse.json({ equipment_id: params.id, metric_type: metricType, points })
  }),

  // 설비 이벤트 (MongoDB stub)
  http.get(`${BASE}/equipment/:id/events`, () =>
    HttpResponse.json([
      { event_type: 'start',  payload: {},               occurred_at: '2026-06-07T07:00:00Z' },
      { event_type: 'fault',  payload: { code: 'E-004' }, occurred_at: '2026-06-07T09:50:00Z' },
    ])
  ),

  // 임계값 수정
  http.patch(`${BASE}/equipment/:id/thresholds`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const url = new URL(request.url)
    const metricType = url.searchParams.get('metric_type') ?? 'temperature'
    return HttpResponse.json({ metric_type: metricType, ...body })
  }),

  // 공정실적 목록
  http.get(`${BASE}/process-records`, ({ request }) => {
    const url = new URL(request.url)
    const processCode = url.searchParams.get('process_code')
    const status = url.searchParams.get('status')
    let items = [...data.processRecords] as typeof data.processRecords
    if (processCode) items = items.filter(r => r.process_code === processCode)
    if (status) items = items.filter(r => r.status === status)
    return HttpResponse.json({ items, next_cursor: null, total: items.length })
  }),

  // 공정실적 요약
  http.get(`${BASE}/process-records/summary`, ({ request }) => {
    const url = new URL(request.url)
    const period = url.searchParams.get('period') ?? 'today'
    return HttpResponse.json(data.processRecordsSummary.map(s => ({ ...s, period })))
  }),

  // 공정실적 등록
  http.post(`${BASE}/process-records`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const qtyTotal = Number(body.qty_total)
    const qtyDefect = Number(body.qty_defect ?? 0)
    const defectRate = qtyTotal > 0 ? +(qtyDefect / qtyTotal * 100).toFixed(2) : 0
    const newRecord = {
      id: `pr-${Date.now()}`,
      lot_id: String(body.lot_id ?? ''),
      process_code: String(body.process_code ?? ''),
      line_id: String(body.line_id ?? ''),
      equipment_code: body.equipment_id ? String(body.equipment_id) : null,
      operator_name: '현재 사용자',
      qty_total: qtyTotal,
      qty_defect: qtyDefect,
      defect_rate: defectRate,
      defect_warning: defectRate > 5,
      status: 'in_progress',
      started_at: new Date().toISOString(),
      ended_at: null,
      note: body.note ? String(body.note) : null,
    }
    return HttpResponse.json(newRecord, { status: 201 })
  }),

  // 알람 목록
  http.get(`${BASE}/alarms`, ({ request }) => {
    const url = new URL(request.url)
    const isActive = url.searchParams.get('is_active')
    const severity = url.searchParams.get('severity')
    let filtered = [...alarms]
    if (isActive === 'true')  filtered = filtered.filter(a => a.is_active)
    if (isActive === 'false') filtered = filtered.filter(a => !a.is_active)
    if (severity) filtered = filtered.filter(a => a.severity === severity)
    return HttpResponse.json(filtered)
  }),

  // 알람 ack
  http.patch(`${BASE}/alarms/:alarmId/ack`, ({ params }) => {
    const now = new Date().toISOString()
    alarms = alarms.map(a =>
      a.id === params.alarmId
        ? { ...a, acked_at: now, acked_by_name: '현재 사용자', is_active: false }
        : a
    )
    return HttpResponse.json({
      id: params.alarmId,
      acked_at: now,
      acked_by_name: '현재 사용자',
    })
  }),

  // 공정 대시보드
  http.get(`${BASE}/process/dashboard`, () => HttpResponse.json(data.dashboard)),

  // AI 최적화
  http.post(`${BASE}/process/ai-optimize`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    return HttpResponse.json({
      answer: `${body.message}에 대한 분석 결과: 현재 반응기 #2의 온도가 정상 범위를 벗어나고 있습니다. 냉각수 유량을 15% 증가시키고 교반 속도를 RPM 120에서 100으로 낮추는 것을 권장합니다.`,
      suggestions: [
        { parameter: '냉각수_유량',    current_value: '100%', suggested_value: '115%', reason: '온도 상승 억제' },
        { parameter: '교반_속도_RPM', current_value: '120',  suggested_value: '100',  reason: '과부하 방지'   },
      ],
      session_id: `sess-${Date.now()}`,
    })
  }),
]
