import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/lib/api/client'

// ── Types ──────────────────────────────────────────────────────────────────────

export interface SearchFilters {
  q?: string
  lot?: string
  module?: string
  dateFrom?: string
  dateTo?: string
  page?: number
  size?: number
}

export interface SearchResultItem {
  source: string
  id: string
  code?: string
  description?: string
  lot_id?: string
  created_at?: string
}

export interface SearchResponse {
  items: SearchResultItem[]
  total: number
  page: number
}

export interface TimelineStep {
  step: string
  source: string
  data: Record<string, unknown>
  timestamp: string
}

export interface DigitalThreadResponse {
  lot_id: string
  timeline: TimelineStep[]
}

export interface ERPSyncLog {
  id: string
  synced_at: string
  total_count: number
  success_count: number
  error_count: number
  status: string
  triggered_by: string
  duration_sec?: number
}

export interface ERPSyncError {
  id: string
  sync_id: string
  record_id?: string
  field_name?: string
  error_type?: string
  raw_value?: string
  created_at: string
}

export interface ERPStatusResponse {
  last_sync: ERPSyncLog | null
  errors: ERPSyncError[]
}

export interface ExportRequest {
  query_params: Record<string, unknown>
  format: 'xlsx' | 'csv'
  columns?: string[]
}

export interface ExportJobResponse {
  export_id: string
  status: string
  file_url?: string
  row_count?: number
  expires_at?: string
}

export interface VisualizationPoint {
  label: string
  value: number
}

export interface VisualizationResponse {
  metric: string
  period: string
  aggregation: string
  data: VisualizationPoint[]
}

export interface AIDataset {
  id: string
  name: string
  version: string
  module_scope?: string[]
  date_from?: string
  date_to?: string
  accuracy?: number
  consistency?: number
  linkage?: number
  row_count?: number
  status: string
  created_by?: string
  created_at: string
}

export interface DatasetCreate {
  name: string
  version: string
  module_scope?: string[]
  date_from?: string
  date_to?: string
  row_count?: number
}

export interface DatasetValidateResponse {
  dataset_id: string
  accuracy: number
  consistency: number
  linkage: number
  status: string
  message: string
}

// ── API functions ──────────────────────────────────────────────────────────────

export const dataMgmtApi = {
  search: (filters: SearchFilters): Promise<SearchResponse> =>
    apiClient.get('/data/search', {
      params: {
        q: filters.q,
        lot: filters.lot,
        module: filters.module,
        date_from: filters.dateFrom,
        date_to: filters.dateTo,
        page: filters.page ?? 1,
        size: filters.size ?? 20,
      },
    }),

  getDigitalThread: (lotId: string): Promise<DigitalThreadResponse> =>
    apiClient.get(`/data/digital-thread/${encodeURIComponent(lotId)}`),

  triggerErpSync: (): Promise<{ status: string; message: string }> =>
    apiClient.post('/data/erp/sync'),

  getErpStatus: (): Promise<ERPStatusResponse> =>
    apiClient.get('/data/erp/status'),

  createExport: (params: ExportRequest): Promise<ExportJobResponse> =>
    apiClient.post('/data/export', params),

  getVisualization: (params: {
    metric: string
    period?: string
    aggregation?: string
  }): Promise<VisualizationResponse> =>
    apiClient.get('/data/visualization', { params }),

  listDatasets: (): Promise<AIDataset[]> =>
    apiClient.get('/data/ai-training/datasets'),

  createDataset: (body: DatasetCreate): Promise<AIDataset> =>
    apiClient.post('/data/ai-training/datasets', body),

  validateDataset: (datasetId: string): Promise<DatasetValidateResponse> =>
    apiClient.post(`/data/ai-training/datasets/${datasetId}/validate`),
}

// ── React Query hooks ──────────────────────────────────────────────────────────

export function useDataSearch(filters: SearchFilters) {
  const hasFilter = Object.values(filters).some(v => v !== undefined && v !== '')
  return useQuery({
    queryKey: ['data-search', filters],
    queryFn: () => dataMgmtApi.search(filters),
    enabled: hasFilter,
    staleTime: 5 * 60 * 1000, // 5분
  })
}

export function useDigitalThread(lotId: string | null) {
  return useQuery({
    queryKey: ['digital-thread', lotId],
    queryFn: () => dataMgmtApi.getDigitalThread(lotId!),
    enabled: !!lotId,
    staleTime: 5 * 60 * 1000,
  })
}

export function useErpStatus() {
  return useQuery({
    queryKey: ['erp-status'],
    queryFn: dataMgmtApi.getErpStatus,
    staleTime: 5 * 60 * 1000,
    refetchInterval: 60 * 1000, // 1분마다 폴링
  })
}

export function useVisualization(params: {
  metric: string
  period?: string
  aggregation?: string
}) {
  return useQuery({
    queryKey: ['visualization', params],
    queryFn: () => dataMgmtApi.getVisualization(params),
    staleTime: 5 * 60 * 1000,
  })
}

export function useDatasets() {
  return useQuery({
    queryKey: ['ai-datasets'],
    queryFn: dataMgmtApi.listDatasets,
    staleTime: 10 * 60 * 1000, // 마스터: 10분
  })
}

export function useCreateDataset() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: dataMgmtApi.createDataset,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ai-datasets'] })
    },
  })
}

export function useValidateDataset() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: dataMgmtApi.validateDataset,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ai-datasets'] })
    },
  })
}

export function useTriggerErpSync() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: dataMgmtApi.triggerErpSync,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp-status'] })
    },
  })
}

export function useCreateExport() {
  return useMutation({
    mutationFn: dataMgmtApi.createExport,
  })
}
