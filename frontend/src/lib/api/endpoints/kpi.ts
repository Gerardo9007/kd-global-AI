import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'

const BASE = '/api/v1/kpi'

// ── Types ──────────────────────────────────────────────────────────────────

export interface KPICategory {
  type: string
  label: string
  value: number
  target: number
  unit: string
  achievement_pct: number | null
}

export interface KPISummary {
  period: string
  categories: KPICategory[]
}

export interface ProductivityRow {
  month: string
  process_type: string
  avg_lead_time_hours: number
  completion_rate_pct: number
  total_records: number
}

export interface QualityRow {
  month: string
  process_type: string
  total_lots: number
  defect_count: number
  defect_rate_pct: number
  pass_rate_pct: number
}

export interface DeliveryRow {
  month: string
  customer_name: string
  total_orders: number
  on_time_count: number
  delivery_rate_pct: number
}

export interface OEERow {
  equipment_id: number
  equipment_name: string
  month: string
  availability_pct: number
  performance_pct: number
  quality_pct: number
  oee_pct: number
}

export interface TrendPoint {
  month: string
  value: number
}

export interface KPITrend {
  kpi_type: string
  label: string
  months: number
  target: number | null
  series: TrendPoint[]
}

export interface KPITarget {
  id: number
  kpi_type: string
  kpi_metric: string
  period_type: string
  target_value: number
  unit: string | null
  effective_from: string
  effective_to: string | null
  description: string | null
}

// ── API Calls ──────────────────────────────────────────────────────────────

export const kpiApi = {
  summary: (period?: string) =>
    axios.get<KPISummary>(`${BASE}/summary`, { params: { period } }).then(r => r.data),
  productivity: (p: { period_from?: string; period_to?: string; process_type?: string }) =>
    axios.get<{ rows: ProductivityRow[] }>(`${BASE}/productivity`, { params: p }).then(r => r.data),
  quality: (p: { period_from?: string; period_to?: string; process_type?: string }) =>
    axios.get<{ rows: QualityRow[] }>(`${BASE}/quality`, { params: p }).then(r => r.data),
  delivery: (p: { period_from?: string; period_to?: string; customer_name?: string }) =>
    axios.get<{ rows: DeliveryRow[] }>(`${BASE}/delivery`, { params: p }).then(r => r.data),
  equipmentOee: (p: { period_from?: string; period_to?: string }) =>
    axios.get<{ rows: OEERow[] }>(`${BASE}/equipment-oee`, { params: p }).then(r => r.data),
  trend: (kpi_type: string, months = 12) =>
    axios.get<KPITrend>(`${BASE}/trend`, { params: { kpi_type, months } }).then(r => r.data),
  targets: () =>
    axios.get<KPITarget[]>(`${BASE}/targets`).then(r => r.data),
  createTarget: (payload: Omit<KPITarget, 'id'>) =>
    axios.post<KPITarget>(`${BASE}/targets`, payload).then(r => r.data),
  updateTarget: (id: number, payload: Omit<KPITarget, 'id'>) =>
    axios.put<KPITarget>(`${BASE}/targets/${id}`, payload).then(r => r.data),
}

// ── React Query Hooks ──────────────────────────────────────────────────────

export function useKPISummary(period?: string) {
  return useQuery({
    queryKey: ['kpi', 'summary', period],
    queryFn: () => kpiApi.summary(period),
    staleTime: 5 * 60 * 1000,
  })
}

export function useKPIProductivity(params: Parameters<typeof kpiApi.productivity>[0]) {
  return useQuery({
    queryKey: ['kpi', 'productivity', params],
    queryFn: () => kpiApi.productivity(params),
    staleTime: 5 * 60 * 1000,
  })
}

export function useKPIQuality(params: Parameters<typeof kpiApi.quality>[0]) {
  return useQuery({
    queryKey: ['kpi', 'quality', params],
    queryFn: () => kpiApi.quality(params),
    staleTime: 5 * 60 * 1000,
  })
}

export function useKPIDelivery(params: Parameters<typeof kpiApi.delivery>[0]) {
  return useQuery({
    queryKey: ['kpi', 'delivery', params],
    queryFn: () => kpiApi.delivery(params),
    staleTime: 5 * 60 * 1000,
  })
}

export function useKPIEquipmentOEE(params: Parameters<typeof kpiApi.equipmentOee>[0]) {
  return useQuery({
    queryKey: ['kpi', 'oee', params],
    queryFn: () => kpiApi.equipmentOee(params),
    staleTime: 5 * 60 * 1000,
  })
}

export function useKPITrend(kpiType: string, months = 12) {
  return useQuery({
    queryKey: ['kpi', 'trend', kpiType, months],
    queryFn: () => kpiApi.trend(kpiType, months),
    staleTime: 5 * 60 * 1000,
  })
}

export function useKPITargets() {
  return useQuery({
    queryKey: ['kpi', 'targets'],
    queryFn: kpiApi.targets,
    staleTime: 10 * 60 * 1000,
  })
}

export function useUpsertKPITarget() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: KPITarget) => {
      const { id, ...rest } = payload
      return id ? kpiApi.updateTarget(id, rest) : kpiApi.createTarget(rest)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['kpi'] }),
  })
}
