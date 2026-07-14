import { http, HttpResponse } from 'msw'
import kpiData from '../data/kpi.json'

const BASE = '/api/v1/kpi'

export const kpiHandlers = [
  http.get(`${BASE}/summary`, () => {
    return HttpResponse.json(kpiData.summary)
  }),

  http.get(`${BASE}/productivity`, () => {
    return HttpResponse.json(kpiData.productivity)
  }),

  http.get(`${BASE}/quality`, () => {
    return HttpResponse.json(kpiData.quality)
  }),

  http.get(`${BASE}/delivery`, () => {
    return HttpResponse.json(kpiData.delivery)
  }),

  http.get(`${BASE}/equipment-oee`, () => {
    return HttpResponse.json(kpiData.equipment_oee)
  }),

  http.get(`${BASE}/trend`, ({ request }) => {
    const url = new URL(request.url)
    const kpiType = url.searchParams.get('kpi_type') || 'delivery'
    const key = `trend_${kpiType}` as keyof typeof kpiData
    const data = (kpiData as Record<string, unknown>)[key] ?? kpiData.trend_delivery
    return HttpResponse.json(data)
  }),

  http.get(`${BASE}/targets`, () => {
    return HttpResponse.json(kpiData.targets)
  }),

  http.post(`${BASE}/targets`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    return HttpResponse.json({ id: Date.now(), ...body }, { status: 201 })
  }),

  http.put(`${BASE}/targets/:id`, async ({ request, params }) => {
    const body = await request.json() as Record<string, unknown>
    return HttpResponse.json({ id: Number(params.id), ...body })
  }),
]
