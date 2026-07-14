import { apiClient } from '@/lib/api/client'

export const inventoryApi = {
  listReceipts: (params?: {
    page?: number
    page_size?: number
    supplier_id?: string
    status?: string
    date_from?: string
    date_to?: string
  }) => apiClient.get('/inventory/receipts', { params }),

  createReceipt: (body: {
    material_id: string
    supplier_id: string
    quantity: number
    unit?: string
    spec?: string
    note?: string
  }) => apiClient.post('/inventory/receipts', body),

  getReceipt: (lotId: string) =>
    apiClient.get(`/inventory/receipts/${lotId}`),

  updateReceipt: (lotId: string, body: {
    status?: string
    insp_result?: string
    note?: string
  }) => apiClient.put(`/inventory/receipts/${lotId}`, body),

  listMaterials: (params?: { category?: string; danger_only?: boolean }) =>
    apiClient.get('/inventory/materials', { params }),

  getMaterial: (id: string) =>
    apiClient.get(`/inventory/materials/${id}`),

  listSuppliers: () =>
    apiClient.get('/inventory/suppliers'),

  getSupplier: (id: string) =>
    apiClient.get(`/inventory/suppliers/${id}`),

  getLotHistory: (lotId: string) =>
    apiClient.get(`/inventory/lot/${lotId}/history`),

  listDataQuality: () =>
    apiClient.get('/inventory/data-quality'),

  resolveDataQuality: (id: string) =>
    apiClient.put(`/inventory/data-quality/${id}`, { status: '처리완료' }),

  getSupplierQuality: (period?: '3m' | '6m' | '12m') =>
    apiClient.get('/inventory/supplier-quality', { params: { period } }),

  aiChat: (body: { message: string; lot_id?: string; session_id?: string }) =>
    apiClient.post('/inventory/ai-chat', body),
}
