import { http, HttpResponse, delay } from 'msw'

const BASE = 'http://localhost:8000/api/v1'
const meta = () => ({ timestamp: new Date().toISOString(), request_id: crypto.randomUUID() })

export const authHandlers = [
  http.post(`${BASE}/auth/login`, async ({ request }) => {
    await delay(400)
    const body = await request.json() as { employee_no?: string; password?: string }
    if (!body.employee_no || !body.password || body.password.length < 8) {
      return HttpResponse.json(
        { error: { code: 'UNAUTHORIZED', message: '사번 또는 비밀번호가 올바르지 않습니다.' }, meta: meta() },
        { status: 401 }
      )
    }
    return HttpResponse.json({
      data: {
        access_token: 'mock-access-token',
        refresh_token: 'mock-refresh-token',
        token_type: 'Bearer',
        expires_in: 3600,
        user: { user_id: '1', employee_no: body.employee_no, name: '관리자', roles: ['system_admin'] },
      },
      meta: meta(),
    })
  }),

  http.post(`${BASE}/auth/logout`, async () => {
    await delay(100)
    return new HttpResponse(null, { status: 204 })
  }),
]
