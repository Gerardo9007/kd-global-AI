import { http, HttpResponse } from 'msw'
import data from '../data/ai-agent.json'

const BASE = 'http://localhost:8000/api/v1/ai-agent'

// 추천 상태 로컬 변경 지원
let recommendations = [...data.recommendations] as typeof data.recommendations

export const aiAgentHandlers = [
  // POST /query — Mock RAG 응답
  http.post(`${BASE}/query`, async ({ request }) => {
    const body = await request.json() as { query?: string }
    const query = body?.query ?? ''
    const queryLower = query.toLowerCase()

    let answer = '질의를 분석 중입니다. 더 구체적인 정보를 제공하면 더 정확한 답변을 드릴 수 있습니다.'
    let sources: Array<{ module: string; record_id: string; excerpt: string }> = []
    let confidence_score = 0.5
    let suggested_actions: string[] = ['질의 범위를 좁혀 재시도']
    let module_context: string[] = []

    // LOT 번호 패턴 우선
    const lotMatch = query.match(/LOT-\d{6}-[A-Z]+-\d{3}/)
    if (lotMatch) {
      const lotId = lotMatch[0]
      answer = `LOT ${lotId} 이력을 조회합니다: 입고(2026-06-01) → 레이저커팅(2026-06-02) → 용접(2026-06-03, 품질: 합격) → 출하 예정(2026-06-10)`
      confidence_score = 0.95
      suggested_actions = []
    } else if (queryLower.includes('납기')) {
      answer = '현재 납기 지연 위험 주문이 2건 있습니다. ORD-2026042(현대중공업, D-2)과 ORD-2026039(포스코, D-1)입니다. ORD-2026042는 용접 공정이 목표 대비 70% 진행 중으로 추가 인력 배치가 필요합니다.'
      sources = [{ module: 'm4', record_id: 'ORD-2026042', excerpt: '납기일: 2026-06-10, 진행률: 70%' }]
      confidence_score = 0.92
      suggested_actions = ['ORD-2026042 용접팀 추가 투입', '납기 협의 검토']
      module_context = ['m4']
    } else if (queryLower.includes('불량')) {
      answer = '최근 7일 불량률은 2.1%로 기준치(3.0%) 이하입니다. 단, 용접 공정에서 기공 결함이 지난주 대비 0.5% 증가했습니다. LOT-202606-WL-012의 불량 원인을 파악하는 것을 권장합니다.'
      sources = [{ module: 'm5', record_id: 'LOT-202606-WL-012', excerpt: '용접부 기공 불량 3건' }]
      confidence_score = 0.88
      suggested_actions = ['LOT-202606-WL-012 불량 원인 분석', '용접 전처리 표준 재확인']
      module_context = ['m5']
    } else if (queryLower.includes('재고')) {
      answer = '현재 주요 자재 재고 현황입니다. STS304: 2,850kg (적정), SUS316L: 320kg (안전재고 미달 주의), SS400: 1,200kg (적정).'
      sources = [{ module: 'm2', record_id: 'INV-SUS316L', excerpt: '안전재고 500kg 대비 320kg 보유' }]
      confidence_score = 0.90
      suggested_actions = ['SUS316L 긴급 발주 검토']
      module_context = ['m2']
    } else if (queryLower.includes('설비')) {
      answer = '현재 가동 중인 설비는 12대 중 10대입니다. 프레스 #1(7일 미가동), 레이저커팅 #3(정기점검 중) 2대가 비가동 상태입니다.'
      sources = [{ module: 'm5', record_id: 'EQ-PRESS-01', excerpt: '가동률 0% — 점검 필요' }]
      confidence_score = 0.87
      suggested_actions = ['프레스 #1 정비팀 배정']
      module_context = ['m5']
    }

    return HttpResponse.json({
      query_id: `qh-${Date.now()}`,
      answer,
      sources,
      confidence_score,
      suggested_actions,
      module_context,
      created_at: new Date().toISOString(),
    })
  }),

  // GET /analysis
  http.get(`${BASE}/analysis`, () => {
    return HttpResponse.json({
      items: data.analysis,
      total: data.analysis.length,
    })
  }),

  // GET /decisions
  http.get(`${BASE}/decisions`, () => {
    return HttpResponse.json({
      items: data.decisions,
      total: data.decisions.length,
    })
  }),

  // GET /recommendations
  http.get(`${BASE}/recommendations`, () => {
    const active = recommendations.filter(r => r.status !== 'dismissed')
    return HttpResponse.json({
      items: active,
      total: active.length,
    })
  }),

  // GET /history
  http.get(`${BASE}/history`, ({ request }) => {
    const url = new URL(request.url)
    const page = parseInt(url.searchParams.get('page') ?? '1', 10)
    const size = parseInt(url.searchParams.get('size') ?? '20', 10)
    const total = data.query_history.length
    const start = (page - 1) * size
    const items = data.query_history.slice(start, start + size)
    return HttpResponse.json({ items, total, page, size })
  }),

  // POST /history/:id/feedback
  http.post(`${BASE}/history/:queryId/feedback`, async ({ params, request }) => {
    const body = await request.json() as { feedback?: string }
    return HttpResponse.json({
      status: 'ok',
      query_id: params.queryId,
      feedback: body?.feedback,
    })
  }),
]
