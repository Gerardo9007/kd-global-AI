import { http, HttpResponse } from 'msw'
import masterData from '../data/master.json'

const BASE = 'http://localhost:8000/api/v1/master'

let customers = [...masterData.customers] as typeof masterData.customers
let products = [...masterData.products] as typeof masterData.products
let processes = [...masterData.processes] as typeof masterData.processes
let equipment = [...masterData.equipment] as typeof masterData.equipment
let workStandards = [...masterData.workStandards] as typeof masterData.workStandards
let qualityStandards = [...masterData.qualityStandards] as typeof masterData.qualityStandards

export const masterHandlers = [
  // ── Lookup ────────────────────────────────────────────────────────────────
  http.get(`${BASE}/lookup`, ({ request }) => {
    const url = new URL(request.url)
    const type = url.searchParams.get('type') || 'customers'
    const q = url.searchParams.get('q')?.toLowerCase()

    const typeMap: Record<string, Array<{ id: string; code: string; name: string }>> = {
      customers: customers.filter(c => c.type === 'client'),
      suppliers: customers.filter(c => c.type === 'supplier'),
      products,
      processes,
      equipment,
    }

    let items = (typeMap[type] || []).map(i => ({ id: i.id, code: i.code, name: i.name }))
    if (q) items = items.filter(i => i.name.toLowerCase().includes(q) || i.code.toLowerCase().includes(q))

    return HttpResponse.json({ type, items })
  }),

  // ── Customers ────────────────────────────────────────────────────────────
  http.get(`${BASE}/customers`, ({ request }) => {
    const url = new URL(request.url)
    const q = url.searchParams.get('q')?.toLowerCase()
    const type = url.searchParams.get('type')
    const page = Number(url.searchParams.get('page') || 1)
    const size = Number(url.searchParams.get('size') || 20)

    let filtered = [...customers]
    if (q) filtered = filtered.filter(c => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
    if (type) filtered = filtered.filter(c => c.type === type)

    const total = filtered.length
    const items = filtered.slice((page - 1) * size, page * size)
    return HttpResponse.json({ items, total, page, size })
  }),

  http.get(`${BASE}/customers/:id`, ({ params }) => {
    const item = customers.find(c => c.id === params.id)
    if (!item) return HttpResponse.json({ detail: '거래처를 찾을 수 없습니다' }, { status: 404 })
    return HttpResponse.json(item)
  }),

  http.post(`${BASE}/customers`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const existing = customers.find(c => c.code === body.code)
    if (existing) return HttpResponse.json({ detail: '이미 등록된 코드입니다' }, { status: 400 })
    const newItem = {
      id: `cust-${Date.now()}`,
      is_active: true,
      created_at: new Date().toISOString(),
      contact_name: null,
      contact_phone: null,
      payment_terms: null,
      bizno: null,
      ...body,
    } as typeof customers[0]
    customers.push(newItem)
    return HttpResponse.json(newItem, { status: 201 })
  }),

  http.put(`${BASE}/customers/:id`, async ({ params, request }) => {
    const idx = customers.findIndex(c => c.id === params.id)
    if (idx === -1) return HttpResponse.json({ detail: '거래처를 찾을 수 없습니다' }, { status: 404 })
    const body = await request.json() as Record<string, unknown>
    customers[idx] = { ...customers[idx], ...body }
    return HttpResponse.json(customers[idx])
  }),

  http.delete(`${BASE}/customers/:id`, ({ params }) => {
    const idx = customers.findIndex(c => c.id === params.id)
    if (idx === -1) return HttpResponse.json({ detail: '거래처를 찾을 수 없습니다' }, { status: 404 })
    customers[idx] = { ...customers[idx], is_active: false }
    return HttpResponse.json({ status: 'ok' })
  }),

  // ── Products ────────────────────────────────────────────────────────────
  http.get(`${BASE}/products`, ({ request }) => {
    const url = new URL(request.url)
    const q = url.searchParams.get('q')?.toLowerCase()
    const page = Number(url.searchParams.get('page') || 1)
    const size = Number(url.searchParams.get('size') || 20)

    let filtered = [...products]
    if (q) filtered = filtered.filter(p => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))

    const total = filtered.length
    const items = filtered.slice((page - 1) * size, page * size)
    return HttpResponse.json({ items, total, page, size })
  }),

  http.get(`${BASE}/products/:id`, ({ params }) => {
    const item = products.find(p => p.id === params.id)
    if (!item) return HttpResponse.json({ detail: '제품을 찾을 수 없습니다' }, { status: 404 })
    return HttpResponse.json(item)
  }),

  http.post(`${BASE}/products`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const existing = products.find(p => p.code === body.code)
    if (existing) return HttpResponse.json({ detail: '이미 등록된 코드입니다' }, { status: 400 })
    const newItem = {
      id: `prod-${Date.now()}`,
      is_active: true,
      created_at: new Date().toISOString(),
      material: null,
      thickness: null,
      capacity: null,
      cost: null,
      unit: 'EA',
      ...body,
    } as typeof products[0]
    products.push(newItem)
    return HttpResponse.json(newItem, { status: 201 })
  }),

  http.put(`${BASE}/products/:id`, async ({ params, request }) => {
    const idx = products.findIndex(p => p.id === params.id)
    if (idx === -1) return HttpResponse.json({ detail: '제품을 찾을 수 없습니다' }, { status: 404 })
    const body = await request.json() as Record<string, unknown>
    products[idx] = { ...products[idx], ...body }
    return HttpResponse.json(products[idx])
  }),

  http.delete(`${BASE}/products/:id`, ({ params }) => {
    const idx = products.findIndex(p => p.id === params.id)
    if (idx === -1) return HttpResponse.json({ detail: '제품을 찾을 수 없습니다' }, { status: 404 })
    products[idx] = { ...products[idx], is_active: false }
    return HttpResponse.json({ status: 'ok' })
  }),

  // ── Processes ────────────────────────────────────────────────────────────
  http.get(`${BASE}/processes`, ({ request }) => {
    const url = new URL(request.url)
    const q = url.searchParams.get('q')?.toLowerCase()
    const page = Number(url.searchParams.get('page') || 1)
    const size = Number(url.searchParams.get('size') || 50)

    let filtered = [...processes].sort((a, b) => a.sequence - b.sequence)
    if (q) filtered = filtered.filter(p => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))

    const total = filtered.length
    const items = filtered.slice((page - 1) * size, page * size)
    return HttpResponse.json({ items, total, page, size })
  }),

  http.get(`${BASE}/processes/:id`, ({ params }) => {
    const item = processes.find(p => p.id === params.id)
    if (!item) return HttpResponse.json({ detail: '공정을 찾을 수 없습니다' }, { status: 404 })
    return HttpResponse.json(item)
  }),

  http.post(`${BASE}/processes`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const existing = processes.find(p => p.code === body.code)
    if (existing) return HttpResponse.json({ detail: '이미 등록된 코드입니다' }, { status: 400 })
    const newItem = {
      id: `proc-${Date.now()}`,
      is_active: true,
      created_at: new Date().toISOString(),
      cycle_time_sec: null,
      equipment_code: null,
      ...body,
    } as typeof processes[0]
    processes.push(newItem)
    return HttpResponse.json(newItem, { status: 201 })
  }),

  http.put(`${BASE}/processes/:id`, async ({ params, request }) => {
    const idx = processes.findIndex(p => p.id === params.id)
    if (idx === -1) return HttpResponse.json({ detail: '공정을 찾을 수 없습니다' }, { status: 404 })
    const body = await request.json() as Record<string, unknown>
    processes[idx] = { ...processes[idx], ...body }
    return HttpResponse.json(processes[idx])
  }),

  http.delete(`${BASE}/processes/:id`, ({ params }) => {
    const idx = processes.findIndex(p => p.id === params.id)
    if (idx === -1) return HttpResponse.json({ detail: '공정을 찾을 수 없습니다' }, { status: 404 })
    processes[idx] = { ...processes[idx], is_active: false }
    return HttpResponse.json({ status: 'ok' })
  }),

  // ── Equipment ────────────────────────────────────────────────────────────
  http.get(`${BASE}/equipment`, ({ request }) => {
    const url = new URL(request.url)
    const q = url.searchParams.get('q')?.toLowerCase()
    const page = Number(url.searchParams.get('page') || 1)
    const size = Number(url.searchParams.get('size') || 20)

    let filtered = [...equipment]
    if (q) filtered = filtered.filter(e => e.name.toLowerCase().includes(q) || e.code.toLowerCase().includes(q))

    const total = filtered.length
    const items = filtered.slice((page - 1) * size, page * size)
    return HttpResponse.json({ items, total, page, size })
  }),

  http.get(`${BASE}/equipment/:id`, ({ params }) => {
    const item = equipment.find(e => e.id === params.id)
    if (!item) return HttpResponse.json({ detail: '설비를 찾을 수 없습니다' }, { status: 404 })
    return HttpResponse.json(item)
  }),

  http.post(`${BASE}/equipment`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const existing = equipment.find(e => e.code === body.code)
    if (existing) return HttpResponse.json({ detail: '이미 등록된 코드입니다' }, { status: 400 })
    const newItem = {
      id: `eq-${Date.now()}`,
      is_active: true,
      created_at: new Date().toISOString(),
      process_code: null,
      plc_ip: null,
      status: 'idle',
      ...body,
    } as typeof equipment[0]
    equipment.push(newItem)
    return HttpResponse.json(newItem, { status: 201 })
  }),

  http.put(`${BASE}/equipment/:id`, async ({ params, request }) => {
    const idx = equipment.findIndex(e => e.id === params.id)
    if (idx === -1) return HttpResponse.json({ detail: '설비를 찾을 수 없습니다' }, { status: 404 })
    const body = await request.json() as Record<string, unknown>
    equipment[idx] = { ...equipment[idx], ...body }
    return HttpResponse.json(equipment[idx])
  }),

  http.delete(`${BASE}/equipment/:id`, ({ params }) => {
    const idx = equipment.findIndex(e => e.id === params.id)
    if (idx === -1) return HttpResponse.json({ detail: '설비를 찾을 수 없습니다' }, { status: 404 })
    equipment[idx] = { ...equipment[idx], is_active: false }
    return HttpResponse.json({ status: 'ok' })
  }),

  // ── Work Standards ────────────────────────────────────────────────────────
  http.get(`${BASE}/work-standards`, ({ request }) => {
    const url = new URL(request.url)
    const processCode = url.searchParams.get('process_code')
    const isCurrent = url.searchParams.get('is_current')
    const page = Number(url.searchParams.get('page') || 1)
    const size = Number(url.searchParams.get('size') || 20)

    let filtered = [...workStandards]
    if (processCode) filtered = filtered.filter(w => w.process_code === processCode)
    if (isCurrent !== null && isCurrent !== '') {
      const bool = isCurrent === 'true'
      filtered = filtered.filter(w => w.is_current === bool)
    }

    const total = filtered.length
    const items = filtered.slice((page - 1) * size, page * size)
    return HttpResponse.json({ items, total, page, size })
  }),

  http.get(`${BASE}/work-standards/:id`, ({ params }) => {
    const item = workStandards.find(w => w.id === params.id)
    if (!item) return HttpResponse.json({ detail: '작업표준서를 찾을 수 없습니다' }, { status: 404 })
    return HttpResponse.json(item)
  }),

  http.post(`${BASE}/work-standards`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const newItem = {
      id: `ws-${Date.now()}`,
      is_current: false,
      is_active: true,
      created_by: null,
      created_at: new Date().toISOString(),
      ...body,
    } as typeof workStandards[0]
    workStandards.push(newItem)
    return HttpResponse.json(newItem, { status: 201 })
  }),

  http.put(`${BASE}/work-standards/:id`, async ({ params, request }) => {
    const idx = workStandards.findIndex(w => w.id === params.id)
    if (idx === -1) return HttpResponse.json({ detail: '작업표준서를 찾을 수 없습니다' }, { status: 404 })
    const body = await request.json() as Record<string, unknown>
    workStandards[idx] = { ...workStandards[idx], ...body }
    return HttpResponse.json(workStandards[idx])
  }),

  http.delete(`${BASE}/work-standards/:id`, ({ params }) => {
    const idx = workStandards.findIndex(w => w.id === params.id)
    if (idx === -1) return HttpResponse.json({ detail: '작업표준서를 찾을 수 없습니다' }, { status: 404 })
    workStandards[idx] = { ...workStandards[idx], is_active: false }
    return HttpResponse.json({ status: 'ok' })
  }),

  http.post(`${BASE}/work-standards/:id/set-current`, ({ params }) => {
    const std = workStandards.find(w => w.id === params.id)
    if (!std) return HttpResponse.json({ detail: '작업표준서를 찾을 수 없습니다' }, { status: 404 })
    workStandards = workStandards.map(w => ({
      ...w,
      is_current: w.process_code === std.process_code ? w.id === params.id : w.is_current,
    }))
    return HttpResponse.json({ status: 'ok', current_version: std.version, id: params.id })
  }),

  // ── Quality Standards ─────────────────────────────────────────────────────
  http.get(`${BASE}/quality-standards`, ({ request }) => {
    const url = new URL(request.url)
    const targetCode = url.searchParams.get('target_code')
    const targetType = url.searchParams.get('target_type')
    const isCurrent = url.searchParams.get('is_current')
    const page = Number(url.searchParams.get('page') || 1)
    const size = Number(url.searchParams.get('size') || 20)

    let filtered = [...qualityStandards]
    if (targetCode) filtered = filtered.filter(q => q.target_code === targetCode)
    if (targetType) filtered = filtered.filter(q => q.target_type === targetType)
    if (isCurrent !== null && isCurrent !== '') {
      const bool = isCurrent === 'true'
      filtered = filtered.filter(q => q.is_current === bool)
    }

    const total = filtered.length
    const items = filtered.slice((page - 1) * size, page * size)
    return HttpResponse.json({ items, total, page, size })
  }),

  http.get(`${BASE}/quality-standards/:id`, ({ params }) => {
    const item = qualityStandards.find(q => q.id === params.id)
    if (!item) return HttpResponse.json({ detail: '품질기준서를 찾을 수 없습니다' }, { status: 404 })
    return HttpResponse.json(item)
  }),

  http.post(`${BASE}/quality-standards`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    const newItem = {
      id: `qs-${Date.now()}`,
      is_current: false,
      is_active: true,
      created_by: null,
      created_at: new Date().toISOString(),
      target_type: null,
      criteria: null,
      ...body,
    } as typeof qualityStandards[0]
    qualityStandards.push(newItem)
    return HttpResponse.json(newItem, { status: 201 })
  }),

  http.put(`${BASE}/quality-standards/:id`, async ({ params, request }) => {
    const idx = qualityStandards.findIndex(q => q.id === params.id)
    if (idx === -1) return HttpResponse.json({ detail: '품질기준서를 찾을 수 없습니다' }, { status: 404 })
    const body = await request.json() as Record<string, unknown>
    qualityStandards[idx] = { ...qualityStandards[idx], ...body }
    return HttpResponse.json(qualityStandards[idx])
  }),

  http.delete(`${BASE}/quality-standards/:id`, ({ params }) => {
    const idx = qualityStandards.findIndex(q => q.id === params.id)
    if (idx === -1) return HttpResponse.json({ detail: '품질기준서를 찾을 수 없습니다' }, { status: 404 })
    qualityStandards[idx] = { ...qualityStandards[idx], is_active: false }
    return HttpResponse.json({ status: 'ok' })
  }),

  http.post(`${BASE}/quality-standards/:id/set-current`, ({ params }) => {
    const qs = qualityStandards.find(q => q.id === params.id)
    if (!qs) return HttpResponse.json({ detail: '품질기준서를 찾을 수 없습니다' }, { status: 404 })
    qualityStandards = qualityStandards.map(q => ({
      ...q,
      is_current: q.target_code === qs.target_code ? q.id === params.id : q.is_current,
    }))
    return HttpResponse.json({ status: 'ok', current_version: qs.version, id: params.id })
  }),
]
