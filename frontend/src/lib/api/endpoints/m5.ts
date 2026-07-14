import { apiClient } from '@/lib/api/client'

export const processApi = {
  // 설비
  listEquipment: (params?: { line_id?: string; status?: string; type?: string }) =>
    apiClient.get('/equipment', { params }),

  getEquipment: (id: string) =>
    apiClient.get(`/equipment/${id}`),

  getEquipmentMetrics: (id: string, params: {
    metric_type: string
    from_ts?: string
    to_ts?: string
    max_points?: number
  }) => apiClient.get(`/equipment/${id}/metrics`, { params }),

  getEquipmentEvents: (id: string, params?: { limit?: number; cursor?: string }) =>
    apiClient.get(`/equipment/${id}/events`, { params }),

  updateThresholds: (id: string, metricType: string, body: {
    warn_min?: number
    warn_max?: number
    crit_min?: number
    crit_max?: number
  }) => apiClient.patch(`/equipment/${id}/thresholds`, body, { params: { metric_type: metricType } }),

  // 공정실적
  listProcessRecords: (params?: {
    cursor?: string
    limit?: number
    process_code?: string
    operator_id?: string
    lot_id?: string
    status?: string
    date_from?: string
    date_to?: string
  }) => apiClient.get('/process-records', { params }),

  createProcessRecord: (body: {
    lot_id: string
    process_code: string
    line_id: string
    equipment_id?: string
    qty_total: number
    qty_defect?: number
    note?: string
    client_request_id?: string
  }) => apiClient.post('/process-records', body),

  getProcessRecordsSummary: (period?: 'today' | 'week' | 'month') =>
    apiClient.get('/process-records/summary', { params: { period } }),

  // 알람
  listAlarms: (params?: {
    severity?: string
    is_active?: boolean
    equipment_id?: string
    date_from?: string
    date_to?: string
    limit?: number
    cursor?: string
  }) => apiClient.get('/alarms', { params }),

  ackAlarm: (alarmId: string) =>
    apiClient.patch(`/alarms/${alarmId}/ack`),

  // 대시보드 + AI
  getDashboard: () =>
    apiClient.get('/process/dashboard'),

  aiOptimize: (body: {
    message: string
    equipment_id?: string
    process_code?: string
    session_id?: string
  }) => apiClient.post('/process/ai-optimize', body),
}

// WebSocket 유틸
export function createEquipmentWebSocket(
  equipmentId: string,
  onMessage: (data: { metrics: Record<string, number>; timestamp: string }) => void,
  onError?: () => void
): WebSocket {
  const wsUrl = process.env.NEXT_PUBLIC_WS_URL ?? 'ws://localhost:8000'
  const ws = new WebSocket(`${wsUrl}/ws/equipment/${equipmentId}`)
  ws.onmessage = (event) => onMessage(JSON.parse(event.data as string))
  ws.onerror = () => onError?.()
  return ws
}
