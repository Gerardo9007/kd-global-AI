import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { dashboardApi } from '@/lib/api/endpoints/dashboard'

export const DASHBOARD_KEYS = {
  summary:    ['dashboard', 'summary']    as const,
  production: (p: string) => ['dashboard', 'production', p] as const,
  equipment:  ['dashboard', 'equipment']  as const,
  quality:    ['dashboard', 'quality']    as const,
  shipment:   ['dashboard', 'shipment']   as const,
  alarms:     ['dashboard', 'alarms']     as const,
}

export function useDashboardSummary() {
  return useQuery({
    queryKey: DASHBOARD_KEYS.summary,
    queryFn:  () => dashboardApi.getSummary().then(r => r.data.data),
    refetchInterval: 30_000,
  })
}

export function useProductionChart(period: 'today' | 'week' | 'month') {
  return useQuery({
    queryKey: DASHBOARD_KEYS.production(period),
    queryFn:  () => dashboardApi.getProduction(period).then(r => r.data.data.chart),
    refetchInterval: 30_000,
  })
}

export function useEquipment() {
  return useQuery({
    queryKey: DASHBOARD_KEYS.equipment,
    queryFn:  () => dashboardApi.getEquipment().then(r => r.data.data.items),
    refetchInterval: 15_000,
  })
}

export function useQualityTrend() {
  return useQuery({
    queryKey: DASHBOARD_KEYS.quality,
    queryFn:  () => dashboardApi.getQuality().then(r => r.data.data),
    refetchInterval: 60_000,
  })
}

export function useShipmentSchedule() {
  return useQuery({
    queryKey: DASHBOARD_KEYS.shipment,
    queryFn:  () => dashboardApi.getShipment().then(r => r.data.data.schedule),
    refetchInterval: 60_000,
  })
}

export function useAlarms() {
  return useQuery({
    queryKey: DASHBOARD_KEYS.alarms,
    queryFn:  () => dashboardApi.getAlarms().then(r => r.data.data.alarms),
    refetchInterval: 15_000,
  })
}

export function useAckAlarm() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => dashboardApi.ackAlarm(id),
    onSuccess:  () => qc.invalidateQueries({ queryKey: DASHBOARD_KEYS.alarms }),
  })
}
