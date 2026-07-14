import { apiClient } from '../client'
import type { SingleResponse, AlarmEvent } from '../types'

// ── 공유 타입 ──────────────────────────────────────────────────────────────────

export interface DashboardSummaryItem {
  value: number | string
  unit: string
  status: string
  trend?: string
  progress?: number
  target?: number
  alarms?: number
  total?: number
  running?: number
  delayed?: number
  ontime?: number
  topDefect?: string
  label: string
}

export interface DashboardSummary {
  production: DashboardSummaryItem
  quality:    DashboardSummaryItem
  equipment:  DashboardSummaryItem
  shipment:   DashboardSummaryItem
  asOf: string
}

export interface KPICardData {
  value:  number
  unit:   string
  status: 'normal' | 'warning' | 'critical'
  trend:  number
  as_of:  string
}

export interface KPISummary {
  production: KPICardData
  quality:    KPICardData
  equipment:  KPICardData
  shipment:   KPICardData
  as_of:      string
}

export interface ProductionChartItem {
  label:        string
  process_name?: string
  value:        number
  actual:       number
  target:       number
}

export interface EquipmentStatusItem {
  equipment_id:    string
  equipment_name:  string
  /** running / warning / critical / offline */
  status:          string
  utilization:     number
  last_updated:    string
  // legacy compat fields
  name?:    string
  line?:    string
  uptime?:  number
}

export interface QualityTrendItem {
  dt?:          string
  label?:       string
  value?:       number
  defect_rate?: number
}

export interface QualityTrendResponse {
  trend:     QualityTrendItem[]
  threshold: number
}

export interface ShipmentScheduleItem {
  id?:                  string
  order?:               string
  order_no?:            string
  customer?:            string
  customer_name?:       string
  item?:                string
  dueDate?:             string
  planned_date?:        string
  status:               string
  progress?:            number
  production_progress?: number
}

export interface DashboardSettingItem {
  key:          string
  value:        number
  unit?:        string
  description?: string
}

// Legacy alias
export type { EquipmentStatusItem as EquipmentStatus }
export type { ShipmentScheduleItem as ShipmentItem }

// ── API 함수 ───────────────────────────────────────────────────────────────────

export const dashboardApi = {
  // ── 레거시 (기존 dashboard.py 라우터) ─────────────────────────────────────
  getSummary: () =>
    apiClient.get<SingleResponse<DashboardSummary>>('/dashboard/summary'),

  getProduction: (period: 'today' | 'week' | 'month') =>
    apiClient.get<SingleResponse<{ chart: ProductionChartItem[] }>>(
      '/dashboard/production',
      { params: { period } }
    ),

  getEquipment: () =>
    apiClient.get<SingleResponse<{ items: EquipmentStatusItem[] }>>(
      '/dashboard/equipment'
    ),

  getQuality: () =>
    apiClient.get<SingleResponse<QualityTrendResponse>>('/dashboard/quality'),

  getShipment: () =>
    apiClient.get<SingleResponse<{ schedule: ShipmentScheduleItem[] }>>(
      '/dashboard/shipment'
    ),

  getAlarms: () =>
    apiClient.get<SingleResponse<{ alarms: AlarmEvent[] }>>('/dashboard/alarms'),

  ackAlarm: (id: number | string) =>
    apiClient.post(`/dashboard/alarms/${id}/ack`),

  // ── 새 엔드포인트 (dashboard_router.py v2) ─────────────────────────────────
  getKpiSummary: () =>
    apiClient.get<{ data: KPISummary }>('/dashboard/kpi-summary'),

  getProductionChart: (period: 'today' | 'week' | 'month' = 'today') =>
    apiClient.get<{ data: ProductionChartItem[] }>(
      '/dashboard/production-chart',
      { params: { period } }
    ),

  getEquipmentStatus: () =>
    apiClient.get<{ data: EquipmentStatusItem[] }>('/dashboard/equipment-status'),

  getQualityTrend: () =>
    apiClient.get<{ data: QualityTrendResponse }>('/dashboard/quality-trend'),

  getShipmentSchedule: () =>
    apiClient.get<{ data: ShipmentScheduleItem[] }>('/dashboard/shipment-schedule'),

  getSettings: () =>
    apiClient.get<{ data: DashboardSettingItem[] }>('/dashboard/settings'),

  updateSettings: (settings: DashboardSettingItem[]) =>
    apiClient.put('/dashboard/settings', { settings }),

  ackAlarmV2: (alarmId: string, note?: string) =>
    apiClient.patch(`/dashboard/alarms/${alarmId}/ack`, { note }),
}
