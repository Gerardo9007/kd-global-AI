import { http, HttpResponse } from 'msw'
import data from '../data/m4.json'

const BASE = 'http://localhost:8000/api/v1'

export const shipmentHandlers = [
  // GET /shipments/summary — KPI 요약 (정적 경로 먼저)
  http.get(`${BASE}/shipments/summary`, () => {
    return HttpResponse.json(data.summary)
  }),

  // GET /shipments/performance — 납기 준수율 (정적 경로 먼저)
  http.get(`${BASE}/shipments/performance`, ({ request }) => {
    const url = new URL(request.url)
    const period = url.searchParams.get('period') ?? '6m'
    const months = period === '3m' ? 3 : period === '12m' ? 12 : 6
    const sliced = data.performance.slice(-months)
    return HttpResponse.json(sliced)
  }),

  // GET /shipments — 목록 (필터·페이지네이션)
  http.get(`${BASE}/shipments`, ({ request }) => {
    const url = new URL(request.url)
    const status = url.searchParams.get('status')
    const customerId = url.searchParams.get('customer_id')
    const page = Number(url.searchParams.get('page') ?? 1)
    const pageSize = Number(url.searchParams.get('page_size') ?? 20)

    let items = [...data.shipments]
    if (status) items = items.filter(s => s.status === status)
    if (customerId) items = items.filter(s => s.customer_id === customerId)

    const total = items.length
    const sliced = items.slice((page - 1) * pageSize, page * pageSize)
    return HttpResponse.json({ items: sliced, total, page, page_size: pageSize })
  }),

  // POST /shipments — 등록
  http.post(`${BASE}/shipments`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const now = new Date().toISOString()
    const month = now.slice(0, 7).replace('-', '')
    const seq = (data.shipments.length + 1).toString().padStart(3, '0')
    const newShipment = {
      id: `shp-${Date.now()}`,
      shipment_no: `SHP-${month}-${seq}`,
      customer_id: String(body.customer_id ?? ''),
      customer_name: '신규 고객사',
      order_id: body.order_id ? String(body.order_id) : null,
      planned_date: String(body.planned_date ?? ''),
      actual_date: null,
      status: 'planned',
      carrier: body.carrier ? String(body.carrier) : null,
      tracking_no: null,
      destination: String(body.destination ?? ''),
      item_count: Array.isArray(body.items) ? body.items.length : 0,
      is_on_time: null,
      note: body.note ? String(body.note) : null,
      created_at: now,
    }
    return HttpResponse.json(newShipment, { status: 201 })
  }),

  // GET /shipments/:id — 단건 (동적 경로는 정적 경로 이후)
  http.get(`${BASE}/shipments/:id`, ({ params }) => {
    const shipment = data.shipments.find(s => s.id === params.id)
    if (!shipment) return HttpResponse.json({ detail: 'Not found' }, { status: 404 })
    const items = (data.shipmentItems as Record<string, unknown[]>)[params.id as string] ?? []
    const qualityChecks = (data.qualityChecks as Record<string, unknown[]>)[params.id as string] ?? []
    return HttpResponse.json({ ...shipment, items, quality_checks: qualityChecks })
  }),

  // PUT /shipments/:id — 수정
  http.put(`${BASE}/shipments/:id`, async ({ params, request }) => {
    const body = await request.json() as Record<string, unknown>
    const shipment = data.shipments.find(s => s.id === params.id)
    if (!shipment) return HttpResponse.json({ detail: 'Not found' }, { status: 404 })
    return HttpResponse.json({ ...shipment, ...body })
  }),

  // GET /shipments/:id/items
  http.get(`${BASE}/shipments/:id/items`, ({ params }) => {
    const items = (data.shipmentItems as Record<string, unknown[]>)[params.id as string] ?? []
    return HttpResponse.json(items)
  }),

  // POST /shipments/:id/items
  http.post(`${BASE}/shipments/:id/items`, async ({ params, request }) => {
    const body = await request.json() as Record<string, unknown>
    const newItem = { id: `si-${Date.now()}`, shipment_id: params.id, ...body }
    return HttpResponse.json(newItem, { status: 201 })
  }),

  // POST /shipments/:id/dispatch — 출하 실행
  http.post(`${BASE}/shipments/:id/dispatch`, ({ params }) => {
    const checks = (data.qualityChecks as Record<string, Array<{ result: string }>>)[params.id as string] ?? []
    const allPass = checks.length > 0 && checks.every(c => c.result === 'pass')
    if (!allPass) {
      return HttpResponse.json(
        { detail: '품질 게이트 미통과: 미완료 검사 항목이 있습니다.' },
        { status: 422 }
      )
    }
    const shipment = data.shipments.find(s => s.id === params.id)
    return HttpResponse.json({
      ...shipment,
      status: 'dispatched',
      actual_date: new Date().toISOString().slice(0, 10),
    })
  }),

  // POST /shipments/:id/complete — 배송 완료
  http.post(`${BASE}/shipments/:id/complete`, ({ params }) => {
    const shipment = data.shipments.find(s => s.id === params.id)
    if (!shipment) return HttpResponse.json({ detail: 'Not found' }, { status: 404 })
    return HttpResponse.json({ ...shipment, status: 'delivered' })
  }),

  // GET /shipments/:id/quality-check
  http.get(`${BASE}/shipments/:id/quality-check`, ({ params }) => {
    const checks = (data.qualityChecks as Record<string, unknown[]>)[params.id as string] ?? []
    return HttpResponse.json(checks)
  }),

  // POST /shipments/:id/quality-check — 검사 결과 제출
  http.post(`${BASE}/shipments/:id/quality-check`, async ({ params, request }) => {
    const body = await request.json() as Record<string, unknown>
    const newCheck = {
      id: `qc-${Date.now()}`,
      shipment_id: params.id,
      inspector_name: '현재 사용자',
      checked_at: new Date().toISOString(),
      ...body,
    }
    return HttpResponse.json([newCheck], { status: 201 })
  }),

  // GET /shipments/:id/tracking
  http.get(`${BASE}/shipments/:id/tracking`, ({ params }) => {
    const events = (data.trackingEvents as Record<string, unknown[]>)[params.id as string] ?? []
    return HttpResponse.json({
      shipment_id: params.id,
      events,
      current_location: (events[events.length - 1] as Record<string, unknown>)?.location ?? null,
      estimated_arrival: null,
      updated_at: new Date().toISOString(),
    })
  }),

  // POST /shipments/ai-chat
  http.post(`${BASE}/shipments/ai-chat`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    return HttpResponse.json({
      answer: `[Mock] 출하물류 AI Agent 응답: "${body.message}"에 대한 분석 결과입니다. 현재 납기 지연 위험 건은 SHP-202606-002(예정일 6/10, 현재 운송중)입니다.`,
      sources: ['shipment_performance_2026', 'delivery_history'],
      session_id: body.session_id ?? `session-${Date.now()}`,
    })
  }),
]
