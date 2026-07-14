import { http, HttpResponse } from 'msw'
import m3Data from '../data/m3.json'

const BASE = 'http://localhost:8000/api/v1/quotation'

type Drawing = typeof m3Data.drawings[number]
type Quotation = typeof m3Data.quotations[number]

let drawings = [...m3Data.drawings] as Drawing[]
let quotations = [...m3Data.quotations] as Quotation[]

function paginate<T>(items: T[], page: number, pageSize: number) {
  const start = (page - 1) * pageSize
  return { data: items.slice(start, start + pageSize), total: items.length, page, page_size: pageSize }
}

export const m3Handlers = [

  // ── 도면 목록 ────────────────────────────────────────────────────────────
  http.get(`${BASE}/drawings`, ({ request }) => {
    const url = new URL(request.url)
    const page = Number(url.searchParams.get('page') ?? 1)
    const pageSize = Number(url.searchParams.get('page_size') ?? 20)
    const status = url.searchParams.get('status')
    let items = drawings
    if (status) items = items.filter(d => d.status === status)
    return HttpResponse.json(paginate(items, page, pageSize))
  }),

  // ── 도면 단건 ────────────────────────────────────────────────────────────
  http.get(`${BASE}/drawings/:drawingId`, ({ params }) => {
    const d = drawings.find(d => d.id === params.drawingId)
    if (!d) return HttpResponse.json({ detail: '도면을 찾을 수 없습니다.' }, { status: 404 })
    return HttpResponse.json({ data: d })
  }),

  // ── 도면 등록 ────────────────────────────────────────────────────────────
  http.post(`${BASE}/drawings`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const newDrawing: Drawing = {
      id: `drw-${Date.now()}`,
      drawing_no: body.drawing_no ? String(body.drawing_no) : null,
      filename: String(body.filename ?? 'unknown'),
      file_size: Number(body.file_size ?? 0),
      mime_type: String(body.mime_type ?? 'application/octet-stream'),
      status: 'uploaded',
      customer_id: body.customer_id ? String(body.customer_id) : null,
      file_hash: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
    drawings = [newDrawing, ...drawings]
    return HttpResponse.json({ data: newDrawing }, { status: 201 })
  }),

  // ── 분석 작업 시작 ────────────────────────────────────────────────────────
  http.post(`${BASE}/drawings/:drawingId/analyze`, ({ params }) => {
    const d = drawings.find(d => d.id === params.drawingId)
    if (!d) return HttpResponse.json({ detail: '도면을 찾을 수 없습니다.' }, { status: 404 })
    drawings = drawings.map(item =>
      item.id === params.drawingId ? { ...item, status: 'analyzing' } : item
    )
    return HttpResponse.json({
      data: {
        job_id: `job-${Date.now()}`,
        drawing_id: params.drawingId,
        status: 'queued',
        overall_progress: 0,
      }
    }, { status: 202 })
  }),

  // ── 분석 작업 상태 조회 ───────────────────────────────────────────────────
  http.get(`${BASE}/drawings/:drawingId/analysis-job`, ({ params }) => {
    const job = m3Data.analysisJobs.find(j => j.drawing_id === params.drawingId)
    if (!job) return HttpResponse.json({ detail: '분석 작업을 찾을 수 없습니다.' }, { status: 404 })
    return HttpResponse.json({ data: job })
  }),

  // ── 분석 결과 조회 ────────────────────────────────────────────────────────
  http.get(`${BASE}/drawings/:drawingId/analysis-result`, ({ params }) => {
    const ar = m3Data.analysisResults.find(r => r.drawing_id === params.drawingId)
    if (!ar) return HttpResponse.json({ detail: '분석 결과를 찾을 수 없습니다.' }, { status: 404 })
    return HttpResponse.json({ data: ar })
  }),

  // ── 견적 목록 ────────────────────────────────────────────────────────────
  http.get(`${BASE}/quotes`, ({ request }) => {
    const url = new URL(request.url)
    const page = Number(url.searchParams.get('page') ?? 1)
    const pageSize = Number(url.searchParams.get('page_size') ?? 20)
    const status = url.searchParams.get('status')
    const customerName = url.searchParams.get('customer_name')
    let items = quotations
    if (status) items = items.filter(q => q.status === status)
    if (customerName) items = items.filter(q => q.customer_name.includes(customerName))
    return HttpResponse.json(paginate(items, page, pageSize))
  }),

  // ── 견적 생성 ────────────────────────────────────────────────────────────
  http.post(`${BASE}/quotes`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const now = new Date().toISOString()
    const month = now.slice(0, 7).replace('-', '')
    const seq = String(quotations.length + 1).padStart(4, '0')
    const newQuote: Quotation = {
      id: `quot-${Date.now()}`,
      quote_no: `QUO-${month}-${seq}`,
      drawing_id: body.drawing_id ? String(body.drawing_id) : null,
      customer_name: String(body.customer_name ?? ''),
      quantity: Number(body.quantity ?? 1),
      status: 'draft',
      profit_rate: Number(body.profit_rate ?? 18.0),
      subtotal: 0,
      total: 0,
      accuracy: null,
      accuracy_status: null,
      bom_status: 'not_generated',
      bom_version: 0,
      notes: body.notes ? String(body.notes) : null,
      delivery_date: body.delivery_date ? String(body.delivery_date) : null,
      submitted_at: null,
      approved_at: null,
      reject_reason: null,
      created_at: now,
      updated_at: now,
    }
    quotations = [newQuote, ...quotations]
    return HttpResponse.json({ data: newQuote }, { status: 201 })
  }),

  // ── 견적 단건 ────────────────────────────────────────────────────────────
  http.get(`${BASE}/quotes/:quoteId`, ({ params }) => {
    const q = quotations.find(q => q.id === params.quoteId)
    if (!q) return HttpResponse.json({ detail: '견적을 찾을 수 없습니다.' }, { status: 404 })
    const costLines = (m3Data.costLines as Record<string, unknown[]>)[q.id] ?? []
    const bomItems = (m3Data.bomItems as Record<string, unknown[]>)[q.id] ?? []
    return HttpResponse.json({ data: { ...q, cost_lines: costLines, bom_items: bomItems } })
  }),

  // ── 견적 수정 ────────────────────────────────────────────────────────────
  http.put(`${BASE}/quotes/:quoteId`, async ({ params, request }) => {
    const q = quotations.find(q => q.id === params.quoteId)
    if (!q) return HttpResponse.json({ detail: '견적을 찾을 수 없습니다.' }, { status: 404 })
    const body = await request.json() as Record<string, unknown>
    const updated = { ...q, ...body, updated_at: new Date().toISOString() } as Quotation
    quotations = quotations.map(item => item.id === params.quoteId ? updated : item)
    return HttpResponse.json({ data: updated })
  }),

  // ── 견적 삭제 ────────────────────────────────────────────────────────────
  http.delete(`${BASE}/quotes/:quoteId`, ({ params }) => {
    const q = quotations.find(q => q.id === params.quoteId)
    if (!q) return HttpResponse.json({ detail: '견적을 찾을 수 없습니다.' }, { status: 404 })
    if (!['draft', 'rejected'].includes(q.status)) {
      return HttpResponse.json({ detail: '초안 또는 거절된 견적만 삭제할 수 있습니다.' }, { status: 400 })
    }
    quotations = quotations.filter(item => item.id !== params.quoteId)
    return new HttpResponse(null, { status: 204 })
  }),

  // ── 원가 항목 수정 ────────────────────────────────────────────────────────
  http.put(`${BASE}/quotes/:quoteId/cost-lines/:lineId`, async ({ params, request }) => {
    const body = await request.json() as Record<string, unknown>
    const lines = (m3Data.costLines as Record<string, Record<string, unknown>[]>)[String(params.quoteId)] ?? []
    const line = lines.find(l => l.id === params.lineId)
    if (!line) return HttpResponse.json({ detail: '원가 항목을 찾을 수 없습니다.' }, { status: 404 })
    const unitPrice = body.unit_price !== undefined ? Number(body.unit_price) : Number(line.unit_price)
    const quantity = body.quantity !== undefined ? Number(body.quantity) : Number(line.quantity)
    const updated = {
      ...line,
      unit_price: unitPrice,
      quantity,
      amount: unitPrice * quantity,
      is_ai_generated: false,
      correction_reason: body.correction_reason ?? null,
    }
    return HttpResponse.json({ data: updated })
  }),

  // ── BOM 목록 ──────────────────────────────────────────────────────────────
  http.get(`${BASE}/quotes/:quoteId/bom`, ({ params }) => {
    const items = (m3Data.bomItems as Record<string, unknown[]>)[String(params.quoteId)] ?? []
    return HttpResponse.json({ data: items })
  }),

  // ── BOM 항목 추가 ─────────────────────────────────────────────────────────
  http.post(`${BASE}/quotes/:quoteId/bom`, async ({ params, request }) => {
    const body = await request.json() as Record<string, unknown>
    const unitPrice = Number(body.unit_price ?? 0)
    const quantity = Number(body.quantity ?? 1)
    const newItem = {
      id: `bom-${Date.now()}`,
      quotation_id: String(params.quoteId),
      part_no: String(body.part_no ?? ''),
      part_name: String(body.part_name ?? ''),
      material: body.material ? String(body.material) : null,
      process: body.process ? String(body.process) : null,
      quantity,
      unit: String(body.unit ?? 'ea'),
      unit_price: unitPrice,
      amount: unitPrice * quantity,
      is_ai_generated: false,
      seq: 99,
    }
    return HttpResponse.json({ data: newItem }, { status: 201 })
  }),

  // ── BOM 항목 수정 ─────────────────────────────────────────────────────────
  http.put(`${BASE}/quotes/:quoteId/bom/:itemId`, async ({ params, request }) => {
    const items = (m3Data.bomItems as Record<string, Record<string, unknown>[]>)[String(params.quoteId)] ?? []
    const item = items.find(i => i.id === params.itemId)
    if (!item) return HttpResponse.json({ detail: 'BOM 항목을 찾을 수 없습니다.' }, { status: 404 })
    const body = await request.json() as Record<string, unknown>
    const unitPrice = body.unit_price !== undefined ? Number(body.unit_price) : Number(item.unit_price)
    const quantity = body.quantity !== undefined ? Number(body.quantity) : Number(item.quantity)
    const updated = { ...item, ...body, unit_price: unitPrice, quantity, amount: unitPrice * quantity }
    return HttpResponse.json({ data: updated })
  }),

  // ── BOM 항목 삭제 ─────────────────────────────────────────────────────────
  http.delete(`${BASE}/quotes/:quoteId/bom/:itemId`, () => {
    return new HttpResponse(null, { status: 204 })
  }),

  // ── 승인 액션 ────────────────────────────────────────────────────────────
  http.post(`${BASE}/quotes/:quoteId/approval`, async ({ params, request }) => {
    const body = await request.json() as Record<string, unknown>
    const q = quotations.find(q => q.id === params.quoteId)
    if (!q) return HttpResponse.json({ detail: '견적을 찾을 수 없습니다.' }, { status: 404 })
    const statusMap: Record<string, string> = {
      submit: 'submitted', approve: 'approved', reject: 'rejected', withdraw: 'draft',
    }
    const now = new Date().toISOString()
    const newStatus = statusMap[String(body.action)] ?? q.status
    const updated = {
      ...q,
      status: newStatus,
      submitted_at: body.action === 'submit' ? now : q.submitted_at,
      approved_at: body.action === 'approve' ? now : q.approved_at,
      reject_reason: body.action === 'reject' ? String(body.comment ?? '') : q.reject_reason,
      updated_at: now,
    } as Quotation
    quotations = quotations.map(item => item.id === params.quoteId ? updated : item)
    return HttpResponse.json({ data: updated })
  }),

  // ── 승인 이력 ────────────────────────────────────────────────────────────
  http.get(`${BASE}/quotes/:quoteId/approval/history`, ({ params }) => {
    const history = (m3Data.approvalHistory as Record<string, unknown[]>)[String(params.quoteId)] ?? []
    return HttpResponse.json({ data: history })
  }),

  // ── AI 자동 견적 산출 ────────────────────────────────────────────────────
  http.post(`${BASE}/quotes/:quoteId/auto-quote`, ({ params }) => {
    const q = quotations.find(q => q.id === params.quoteId)
    if (!q) return HttpResponse.json({ detail: '견적을 찾을 수 없습니다.' }, { status: 404 })
    const qty = q.quantity
    const mockLines = [
      { id: `cl-new-1`, process: '재료비',   label_ko: '원자재 비용',  quantity: qty, unit_price: 850000,  amount: 850000 * qty,  is_ai_generated: true, seq: 1 },
      { id: `cl-new-2`, process: '가공비',   label_ko: 'CNC 가공',      quantity: qty, unit_price: 320000,  amount: 320000 * qty,  is_ai_generated: true, seq: 2 },
      { id: `cl-new-3`, process: '용접비',   label_ko: 'TIG 용접',      quantity: qty, unit_price: 180000,  amount: 180000 * qty,  is_ai_generated: true, seq: 3 },
      { id: `cl-new-4`, process: '표면처리', label_ko: '샌드블라스팅',  quantity: qty, unit_price: 90000,   amount: 90000 * qty,   is_ai_generated: true, seq: 4 },
      { id: `cl-new-5`, process: '검사비',   label_ko: '품질 검사',     quantity: qty, unit_price: 60000,   amount: 60000 * qty,   is_ai_generated: true, seq: 5 },
    ]
    const subtotal = mockLines.reduce((acc, l) => acc + l.amount, 0)
    const total = Math.round(subtotal * (1 + q.profit_rate / 100))
    const updated = {
      ...q,
      subtotal,
      total,
      accuracy: 94.7,
      accuracy_status: 'high',
      bom_status: 'generated',
      bom_version: q.bom_version + 1,
      updated_at: new Date().toISOString(),
    } as Quotation
    quotations = quotations.map(item => item.id === params.quoteId ? updated : item)
    return HttpResponse.json({ data: { ...updated, cost_lines: mockLines } })
  }),

  // ── AI 채팅 ───────────────────────────────────────────────────────────────
  http.post(`${BASE}/ai-chat`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const sessionId = String(body.session_id ?? `session-${Date.now()}`)
    const ctx = body.quotation_id ? `[견적 ${body.quotation_id}] ` : ''
    return HttpResponse.json({
      data: {
        answer: `${ctx}'${body.message}'에 대한 견적 분석 결과입니다. 현재 Mock 응답입니다. 실제 운영 시 XGBoost + LangChain 분석 결과가 반환됩니다.`,
        sources: [],
        session_id: sessionId,
      }
    })
  }),
]
