import { apiClient } from '@/lib/api/client'

interface LoginRequest {
  employee_no: string
  password: string
}

interface UserBrief {
  user_id: string
  employee_no: string
  name: string
  roles: string[]
}

interface LoginResponse {
  access_token: string
  refresh_token: string
  token_type: string
  expires_in: number
  user: UserBrief
}

export const authApi = {
  login: (body: LoginRequest) =>
    apiClient.post<{ data: LoginResponse }>('/auth/login', body),

  refresh: (refresh_token: string) =>
    apiClient.post<{ data: LoginResponse }>('/auth/refresh', { refresh_token }),

  logout: () =>
    apiClient.post('/auth/logout'),
}
