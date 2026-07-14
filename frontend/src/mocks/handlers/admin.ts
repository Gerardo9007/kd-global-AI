import { http, HttpResponse, delay } from 'msw'
import adminJson from '@/mocks/data/admin.json'

const BASE = 'http://localhost:8000/api/v1/admin'

const meta = () => ({
  timestamp: new Date().toISOString(),
  request_id: crypto.randomUUID(),
})

// In-memory mutable copies so mutations within a session are reflected
let users = [...adminJson.users] as Array<Record<string, unknown>>
let roles = [...adminJson.roles] as Array<Record<string, unknown>>
let auditLogs = [...adminJson.auditLogs] as Array<Record<string, unknown>>
let systemSettings = [...adminJson.systemSettings] as Array<Record<string, unknown>>
let notificationSettings = [...adminJson.notificationSettings] as Array<Record<string, unknown>>

export const adminHandlers = [
  // ── Users ──────────────────────────────────────────────────────────────────

  http.get(`${BASE}/users`, async ({ request }) => {
    await delay(250)
    const url = new URL(request.url)
    const page = parseInt(url.searchParams.get('page') ?? '1', 10)
    const size = parseInt(url.searchParams.get('size') ?? '20', 10)
    const start = (page - 1) * size
    const items = users.slice(start, start + size)
    return HttpResponse.json({
      data: {
        items,
        total: users.length,
        page,
        size,
        totalPages: Math.ceil(users.length / size),
      },
      meta: meta(),
    })
  }),

  http.post(`${BASE}/users`, async ({ request }) => {
    await delay(300)
    const body = await request.json() as Record<string, unknown>
    const newUser = {
      id: `usr-${String(users.length + 1).padStart(3, '0')}`,
      loginFailures: 0,
      isForceChangePassword: true,
      status: 'active',
      lastLogin: null,
      ...body,
    }
    users = [...users, newUser]
    return HttpResponse.json(
      { data: { user: newUser, temp_password: 'TempPw1!' }, meta: meta() },
      { status: 201 }
    )
  }),

  http.put(`${BASE}/users/:id`, async ({ params, request }) => {
    await delay(250)
    const body = await request.json() as Record<string, unknown>
    users = users.map(u => (u.id === params.id ? { ...u, ...body } : u))
    const updated = users.find(u => u.id === params.id)
    return HttpResponse.json({ data: { user: updated }, meta: meta() })
  }),

  http.delete(`${BASE}/users/:id`, async ({ params }) => {
    await delay(200)
    users = users.filter(u => u.id !== params.id)
    return HttpResponse.json({ data: { success: true }, meta: meta() })
  }),

  http.patch(`${BASE}/users/:id/password`, async ({ params }) => {
    await delay(200)
    users = users.map(u =>
      u.id === params.id ? { ...u, isForceChangePassword: true } : u
    )
    return HttpResponse.json(
      { data: { temp_password: 'TempPw1!' }, meta: meta() }
    )
  }),

  http.patch(`${BASE}/users/:id/lock`, async ({ params }) => {
    await delay(200)
    let toggled: Record<string, unknown> | undefined
    users = users.map(u => {
      if (u.id !== params.id) return u
      toggled = { ...u, status: u.status === 'locked' ? 'active' : 'locked', loginFailures: 0 }
      return toggled
    })
    return HttpResponse.json({ data: { user: toggled }, meta: meta() })
  }),

  // ── Roles ──────────────────────────────────────────────────────────────────

  http.get(`${BASE}/roles`, async () => {
    await delay(150)
    const summary = roles.map(({ id, code, name }) => ({ id, code, name }))
    return HttpResponse.json({ data: { items: summary }, meta: meta() })
  }),

  http.get(`${BASE}/roles/permissions`, async () => {
    await delay(150)
    return HttpResponse.json({ data: { items: roles }, meta: meta() })
  }),

  http.put(`${BASE}/roles/:id/permissions`, async ({ params, request }) => {
    await delay(300)
    const body = await request.json() as Record<string, unknown>
    roles = roles.map(r =>
      r.id === params.id ? { ...r, permissions: body.permissions ?? r.permissions } : r
    )
    const updated = roles.find(r => r.id === params.id)
    return HttpResponse.json({ data: { role: updated }, meta: meta() })
  }),

  // ── Audit Logs ─────────────────────────────────────────────────────────────

  http.get(`${BASE}/audit-logs`, async ({ request }) => {
    await delay(300)
    const url = new URL(request.url)
    const page = parseInt(url.searchParams.get('page') ?? '1', 10)
    const size = parseInt(url.searchParams.get('size') ?? '20', 10)
    const severity = url.searchParams.get('severity')
    const eventType = url.searchParams.get('eventType')
    let filtered = [...auditLogs]
    if (severity) filtered = filtered.filter(l => l.severity === severity)
    if (eventType) filtered = filtered.filter(l => l.eventType === eventType)
    const start = (page - 1) * size
    const items = filtered.slice(start, start + size)
    return HttpResponse.json({
      data: {
        items,
        total: filtered.length,
        page,
        size,
        totalPages: Math.ceil(filtered.length / size),
      },
      meta: meta(),
    })
  }),

  // ── Notification Settings ──────────────────────────────────────────────────

  http.get(`${BASE}/notifications/settings`, async () => {
    await delay(150)
    return HttpResponse.json({ data: { items: notificationSettings }, meta: meta() })
  }),

  http.put(`${BASE}/notifications/settings/:id`, async ({ params, request }) => {
    await delay(200)
    const body = await request.json() as Record<string, unknown>
    notificationSettings = notificationSettings.map(n =>
      n.id === params.id ? { ...n, ...body } : n
    )
    const updated = notificationSettings.find(n => n.id === params.id)
    return HttpResponse.json({ data: { setting: updated }, meta: meta() })
  }),

  // ── System Settings ────────────────────────────────────────────────────────

  http.get(`${BASE}/system/settings`, async () => {
    await delay(150)
    return HttpResponse.json({ data: { items: systemSettings }, meta: meta() })
  }),

  http.put(`${BASE}/system/settings/:key`, async ({ params, request }) => {
    await delay(200)
    const body = await request.json() as Record<string, unknown>
    systemSettings = systemSettings.map(s =>
      s.key === params.key ? { ...s, value: body.value ?? s.value } : s
    )
    const updated = systemSettings.find(s => s.key === params.key)
    return HttpResponse.json({ data: { setting: updated }, meta: meta() })
  }),
]
