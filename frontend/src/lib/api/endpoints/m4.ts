import { apiClient } from '@/lib/api/client'

export const shipmentApi = {
  // 출하 목록
  list: (params?: {
    status?: string
    customer_id?: string
    date_from?: string
    date_to?: string
    page?: number
    page_size?: number
  }) => apiClient.get('/shipments', { params }),

  // 출하 등록
  create: (body: {
    order_id?: string
    customer_id: string
    planned_date: string
    destination: string
    carrier?: string
    note?: string
    items?: Array<{
      item_name: string
      quantity: number
      unit?: string
      lot_id?: string
      weight_kg?: number
    }>
  }) => apiClient.post('/shipments', body),

  // 출하 단건 조회 (items + quality_checks 포함)
  get: (id: string) => apiClient.get(`/shipments/${id}`),

  // 출하 수정
  update: (id: string, body: {
    planned_date?: string
    destination?: string
    carrier?: string
    tracking_no?: string
    note?: string
  }) => apiClient.put(`/shipments/${id}`, body),

  // 출하 품목 목록
  listItems: (id: string) => apiClient.get(`/shipments/${id}/items`),

  // 출하 품목 추가
  addItem: (id: string, body: {
    item_name: string
    quantity: number
    unit?: string
    lot_id?: string
    weight_kg?: number
  }) => apiClient.post(`/shipments/${id}/items`, body),

  // 출하 실행 (품질 게이트 통과 후)
  dispatch: (id: string) => apiClient.post(`/shipments/${id}/dispatch`),

  // 배송 완료 처리
  complete: (id: string) => apiClient.post(`/shipments/${id}/complete`),

  // 품질 게이트 검사 결과 조회
  getQuality: (id: string) => apiClient.get(`/shipments/${id}/quality-check`),

  // 품질 게이트 검사 항목 제출
  submitQuality: (id: string, body: {
    check_type: string
    item_name: string
    standard?: string
    result: string
    note?: string
  }) => apiClient.post(`/shipments/${id}/quality-check`, body),

  // 배송 추적 이력 조회
  getTracking: (id: string) => apiClient.get(`/shipments/${id}/tracking`),

  // 납기 준수율 통계
  getPerformance: (period?: '3m' | '6m' | '12m') =>
    apiClient.get('/shipments/performance', { params: { period } }),

  // 출하 현황 요약 KPI
  getSummary: () => apiClient.get('/shipments/summary'),

  // AI 물류 최적화 질의
  aiChat: (body: {
    message: string
    shipment_id?: string
    session_id?: string
  }) => apiClient.post('/shipments/ai-chat', body),
}
