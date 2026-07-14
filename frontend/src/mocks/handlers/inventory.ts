import { http, HttpResponse } from 'msw'
import inventoryData from '../data/inventory.json'

const BASE = 'http://localhost:8000/api/v1/inventory'

let receipts = [...inventoryData.receipts] as typeof inventoryData.receipts
let lotCounter = receipts.length

function paginate<T>(items: T[], page: number, pageSize: number) {
  const start = (page - 1) * pageSize
  return { data: items.slice(start, start + pageSize), total: items.length, page, page_size: pageSize }
}

export const inventoryHandlers = [
  // 입고 목록
  http.get(`${BASE}/receipts`, ({ request }) => {
    const url = new URL(request.url)
    const page = Number(url.searchParams.get('page') ?? 1)
    const pageSize = Number(url.searchParams.get('page_size') ?? 20)
    const supplierId = url.searchParams.get('supplier_id')
    const status = url.searchParams.get('status')

    let filtered = receipts
    if (supplierId) filtered = filtered.filter(r => r.supplier_id === supplierId)
    if (status) filtered = filtered.filter(r => r.status === status)

    return HttpResponse.json(paginate(filtered, page, pageSize))
  }),

  // 입고 등록
  http.post(`${BASE}/receipts`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const mat = inventoryData.materials.find(m => m.id === body.material_id)
    const sup = inventoryData.suppliers.find(s => s.id === body.supplier_id)
    if (!mat || !sup) {
      return HttpResponse.json({ detail: '자재 또는 공급처를 찾을 수 없습니다.' }, { status: 404 })
    }
    lotCounter++
    const now = new Date().toISOString()
    const month = now.slice(0, 7).replace('-', '')
    const catMap: Record<string, string> = { '강판': 'STL', '환봉': 'BAR', '배관': 'PIP', '소모품': 'MCH', '볼트': 'MCH' }
    const cat = catMap[mat.category] ?? 'MAT'
    const lot_id = `LOT-${month}-${cat}-${String(lotCounter).padStart(3, '0')}`

    const newReceipt = {
      id: `mock-${Date.now()}`,
      lot_id,
      material_id: String(body.material_id),
      material_code: mat.code,
      material_name: mat.name,
      supplier_id: String(body.supplier_id),
      supplier_name: sup.name,
      quantity: Number(body.quantity),
      unit: String(body.unit ?? 'kg'),
      spec: body.spec ? String(body.spec) : null,
      status: 'pending',
      insp_result: null,
      note: body.note ? String(body.note) : null,
      received_at: now,
    }
    receipts = [newReceipt, ...receipts]
    return HttpResponse.json({ data: newReceipt }, { status: 201 })
  }),

  // 입고 단건
  http.get(`${BASE}/receipts/:lotId`, ({ params }) => {
    const r = receipts.find(r => r.lot_id === params.lotId)
    if (!r) return HttpResponse.json({ detail: '입고 기록 없음' }, { status: 404 })
    return HttpResponse.json({ data: r })
  }),

  // 입고 수정
  http.put(`${BASE}/receipts/:lotId`, async ({ params, request }) => {
    const body = await request.json() as Record<string, unknown>
    receipts = receipts.map(r =>
      r.lot_id === params.lotId
        ? { ...r, ...(body.status ? { status: String(body.status) } : {}), ...(body.insp_result ? { insp_result: String(body.insp_result) } : {}) }
        : r
    )
    return HttpResponse.json({ data: { lot_id: params.lotId, status: body.status } })
  }),

  // 원자재 재고 목록
  http.get(`${BASE}/materials`, ({ request }) => {
    const url = new URL(request.url)
    const category = url.searchParams.get('category')
    const dangerOnly = url.searchParams.get('danger_only') === 'true'
    let data = inventoryData.materials
    if (category) data = data.filter(m => m.category === category)
    if (dangerOnly) data = data.filter(m => m.current_stock < m.safety_stock)
    return HttpResponse.json({ data })
  }),

  // 자재 단건
  http.get(`${BASE}/materials/:materialId`, ({ params }) => {
    const mat = inventoryData.materials.find(m => m.id === params.materialId)
    if (!mat) return HttpResponse.json({ detail: '자재 없음' }, { status: 404 })
    const recentReceipts = receipts.filter(r => r.material_id === params.materialId).slice(0, 10)
    return HttpResponse.json({ data: { ...mat, recent_receipts: recentReceipts } })
  }),

  // 공급처 목록
  http.get(`${BASE}/suppliers`, () => {
    return HttpResponse.json({ data: inventoryData.suppliers })
  }),

  // 공급처 단건
  http.get(`${BASE}/suppliers/:supplierId`, ({ params }) => {
    const sup = inventoryData.suppliers.find(s => s.id === params.supplierId)
    if (!sup) return HttpResponse.json({ detail: '공급처 없음' }, { status: 404 })
    const recentReceipts = receipts.filter(r => r.supplier_id === params.supplierId).slice(0, 20)
    return HttpResponse.json({ data: { ...sup, recent_receipts: recentReceipts } })
  }),

  // LOT 이력
  http.get(`${BASE}/lot/:lotId/history`, ({ params }) => {
    const lotId = String(params.lotId)
    const history = (inventoryData.lotHistory as Record<string, unknown[]>)[lotId] ?? []
    return HttpResponse.json({ data: history })
  }),

  // 데이터 정합성
  http.get(`${BASE}/data-quality`, () => {
    return HttpResponse.json({ data: inventoryData.dataQuality })
  }),

  http.put(`${BASE}/data-quality/:issueId`, ({ params }) => {
    return HttpResponse.json({ data: { id: params.issueId, status: '처리완료' } })
  }),

  // 공급처 품질 통계
  http.get(`${BASE}/supplier-quality`, () => {
    return HttpResponse.json({ data: inventoryData.supplierQuality })
  }),

  // AI 채팅
  http.post(`${BASE}/ai-chat`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const sessionId = String(body.session_id ?? `session-${Date.now()}`)
    const lotId = body.lot_id ? `[${body.lot_id}] ` : ''
    return HttpResponse.json({
      data: {
        answer: `${lotId}'${body.message}'에 대한 입고 이력 분석 결과입니다. 현재 Mock 응답입니다. 실제 운영 시 LangChain + MongoDB 검색 결과가 반환됩니다.`,
        sources: [],
        session_id: sessionId,
      }
    })
  }),
]
