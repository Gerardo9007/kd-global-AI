import { http, HttpResponse } from 'msw'
import data from '../data/data-mgmt.json'

const BASE = 'http://localhost:8000/api/v1/data'

export const dataMgmtHandlers = [
  // ── 1. 통합 검색 ────────────────────────────────────────────────────────────
  http.get(`${BASE}/search`, ({ request }) => {
    const url = new URL(request.url)
    const q = url.searchParams.get('q')
    const lot = url.searchParams.get('lot')

    let items = [...data.search.items]

    if (q) {
      items = items.filter(
        item =>
          item.code?.toLowerCase().includes(q.toLowerCase()) ||
          item.description?.toLowerCase().includes(q.toLowerCase()),
      )
    }
    if (lot) {
      items = items.filter(item => item.lot_id === lot)
    }

    return HttpResponse.json({ items, total: items.length, page: 1 })
  }),

  // ── 2. Digital Thread ────────────────────────────────────────────────────────
  http.get(`${BASE}/digital-thread/:lotId`, ({ params }) => {
    const { lotId } = params
    if (lotId === data.digitalThread.lot_id) {
      return HttpResponse.json(data.digitalThread)
    }
    // 존재하지 않는 LOT
    if (!data.search.items.some(i => i.lot_id === lotId)) {
      return HttpResponse.json({ detail: 'LOT을 찾을 수 없습니다' }, { status: 404 })
    }
    // 간이 타임라인 반환
    return HttpResponse.json({
      lot_id: lotId,
      timeline: data.digitalThread.timeline.slice(0, 3).map(step => ({
        ...step,
        data: { ...step.data, lot_id: lotId },
      })),
    })
  }),

  // ── 3. ERP 동기화 트리거 ─────────────────────────────────────────────────────
  http.post(`${BASE}/erp/sync`, () => {
    return HttpResponse.json({ status: 'started', message: 'ERP 동기화가 백그라운드에서 시작되었습니다' })
  }),

  // ── 4. ERP 동기화 상태 ────────────────────────────────────────────────────────
  http.get(`${BASE}/erp/status`, () => {
    return HttpResponse.json(data.erpStatus)
  }),

  // ── 5. 데이터 내보내기 요청 ───────────────────────────────────────────────────
  http.post(`${BASE}/export`, async ({ request }) => {
    const body = await request.json() as { format?: string }
    const format = body?.format ?? 'xlsx'
    return HttpResponse.json(
      {
        ...data.exportJob,
        export_id: `exp-${Date.now()}`,
        status: 'completed',
        file_url: `https://kdgt-exports.s3.ap-northeast-2.amazonaws.com/exports/mock.${format}`,
      },
      { status: 201 },
    )
  }),

  // ── 6. 시각화 데이터 ──────────────────────────────────────────────────────────
  http.get(`${BASE}/visualization`, ({ request }) => {
    const url = new URL(request.url)
    const metric = url.searchParams.get('metric') ?? 'inventory'
    const period = url.searchParams.get('period') ?? '30d'
    const aggregation = url.searchParams.get('aggregation') ?? 'daily'

    const vizData = data.visualization[metric as keyof typeof data.visualization]
    if (!vizData) {
      return HttpResponse.json(
        { metric, period, aggregation, data: [] },
      )
    }
    return HttpResponse.json({ ...vizData, period, aggregation })
  }),

  // ── 7. AI 학습 데이터셋 목록 ──────────────────────────────────────────────────
  http.get(`${BASE}/ai-training/datasets`, () => {
    return HttpResponse.json(data.datasets)
  }),

  // ── 7b. AI 학습 데이터셋 생성 ─────────────────────────────────────────────────
  http.post(`${BASE}/ai-training/datasets`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const newDataset = {
      id: `ds-${Date.now()}`,
      name: body.name ?? '신규 데이터셋',
      version: body.version ?? 'v1',
      module_scope: body.module_scope ?? [],
      date_from: body.date_from ?? null,
      date_to: body.date_to ?? null,
      accuracy: null,
      consistency: null,
      linkage: null,
      row_count: body.row_count ?? null,
      status: 'draft',
      created_by: null,
      created_at: new Date().toISOString(),
    }
    return HttpResponse.json(newDataset, { status: 201 })
  }),

  // ── 8. AI 데이터셋 품질 검증 ──────────────────────────────────────────────────
  http.post(`${BASE}/ai-training/datasets/:id/validate`, ({ params }) => {
    const accuracy = Math.round(Math.random() * 20 + 80)
    const consistency = Math.round(Math.random() * 20 + 80)
    const linkage = Math.round(Math.random() * 30 + 70)
    return HttpResponse.json({
      dataset_id: params.id,
      accuracy,
      consistency,
      linkage,
      status: 'validated',
      message: '품질 검증이 완료되었습니다',
    })
  }),
]
