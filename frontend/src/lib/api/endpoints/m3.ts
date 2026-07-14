import { apiClient } from '@/lib/api/client'

export const m3Api = {
  // ── 도면 ──────────────────────────────────────────────────────────────────
  listDrawings: (params?: { page?: number; page_size?: number; status?: string }) =>
    apiClient.get('/quotation/drawings', { params }),

  getDrawing: (drawingId: string) =>
    apiClient.get(`/quotation/drawings/${drawingId}`),

  registerDrawing: (body: {
    file_key: string
    filename: string
    file_size: number
    mime_type: string
    drawing_no?: string
    customer_id?: string
  }) => apiClient.post('/quotation/drawings', body),

  startAnalysis: (drawingId: string) =>
    apiClient.post(`/quotation/drawings/${drawingId}/analyze`),

  getAnalysisJob: (drawingId: string) =>
    apiClient.get(`/quotation/drawings/${drawingId}/analysis-job`),

  getAnalysisResult: (drawingId: string) =>
    apiClient.get(`/quotation/drawings/${drawingId}/analysis-result`),

  // ── 견적 ──────────────────────────────────────────────────────────────────
  listQuotations: (params?: {
    page?: number
    page_size?: number
    status?: string
    customer_name?: string
    date_from?: string
    date_to?: string
  }) => apiClient.get('/quotation/quotes', { params }),

  createQuotation: (body: {
    customer_name: string
    quantity?: number
    drawing_id?: string
    profit_rate?: number
    notes?: string
    delivery_date?: string
  }) => apiClient.post('/quotation/quotes', body),

  getQuotation: (quoteId: string) =>
    apiClient.get(`/quotation/quotes/${quoteId}`),

  updateQuotation: (quoteId: string, body: {
    customer_name?: string
    quantity?: number
    profit_rate?: number
    notes?: string
    delivery_date?: string
  }) => apiClient.put(`/quotation/quotes/${quoteId}`, body),

  deleteQuotation: (quoteId: string) =>
    apiClient.delete(`/quotation/quotes/${quoteId}`),

  // ── 원가 항목 ──────────────────────────────────────────────────────────────
  updateCostLine: (quoteId: string, lineId: string, body: {
    unit_price?: number
    quantity?: number
    correction_reason?: string
  }) => apiClient.put(`/quotation/quotes/${quoteId}/cost-lines/${lineId}`, body),

  // ── BOM ───────────────────────────────────────────────────────────────────
  listBomItems: (quoteId: string) =>
    apiClient.get(`/quotation/quotes/${quoteId}/bom`),

  addBomItem: (quoteId: string, body: {
    part_no: string
    part_name: string
    material?: string
    process?: string
    quantity?: number
    unit?: string
    unit_price?: number
  }) => apiClient.post(`/quotation/quotes/${quoteId}/bom`, body),

  updateBomItem: (quoteId: string, itemId: string, body: {
    part_name?: string
    material?: string
    process?: string
    quantity?: number
    unit_price?: number
  }) => apiClient.put(`/quotation/quotes/${quoteId}/bom/${itemId}`, body),

  deleteBomItem: (quoteId: string, itemId: string) =>
    apiClient.delete(`/quotation/quotes/${quoteId}/bom/${itemId}`),

  // ── 승인 ──────────────────────────────────────────────────────────────────
  approvalAction: (quoteId: string, body: {
    action: 'submit' | 'approve' | 'reject' | 'withdraw'
    comment?: string
  }) => apiClient.post(`/quotation/quotes/${quoteId}/approval`, body),

  getApprovalHistory: (quoteId: string) =>
    apiClient.get(`/quotation/quotes/${quoteId}/approval/history`),

  // ── AI ────────────────────────────────────────────────────────────────────
  autoQuote: (quoteId: string) =>
    apiClient.post(`/quotation/quotes/${quoteId}/auto-quote`),

  aiChat: (body: { message: string; quotation_id?: string; session_id?: string }) =>
    apiClient.post('/quotation/ai-chat', body),
}
