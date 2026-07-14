'use client'

import { useState, useEffect } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SegmentControl } from '@/components/mes/input/SegmentControl'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { PerformanceChart } from '@/components/mes/m4/PerformanceChart'
import { shipmentApi } from '@/lib/api/endpoints/m4'

interface PerformanceData {
  period: string
  total_count: number
  on_time_count: number
  on_time_rate: number
  avg_delay_days: number
  target_rate: number
}

interface ShipmentRow {
  id: string
  shipment_no: string
  customer_name: string
  planned_date: string
  actual_date: string | null
  status: string
  is_on_time: boolean | null
}

function calcDelayDays(planned: string, actual: string | null): number {
  if (!actual) return 0
  const p = new Date(planned).getTime()
  const a = new Date(actual).getTime()
  return Math.max(0, Math.round((a - p) / 86400000))
}

const DELAY_COLUMNS: Column<ShipmentRow>[] = [
  {
    key: 'shipment_no', header: '출하번호', width: '160px',
    render: v => <span className="font-mono text-sm">{String(v)}</span>,
  },
  { key: 'customer_name', header: '고객사', sortable: true },
  { key: 'planned_date', header: '계획일', width: '110px' },
  { key: 'actual_date', header: '실제출하일', width: '110px', render: v => v ? String(v) : '—' },
  {
    key: 'is_on_time', header: '지연일수', width: '90px',
    render: (_v, row) => {
      const days = calcDelayDays(row.planned_date, row.actual_date)
      return <span className="text-red-500 font-semibold">{days}일</span>
    },
  },
  { key: 'status', header: '상태', width: '100px' },
]

const PERIOD_OPTIONS = [
  { value: '3m', label: '3개월' },
  { value: '6m', label: '6개월' },
  { value: '12m', label: '12개월' },
]

export default function ShipmentPerformancePage() {
  const [period, setPeriod] = useState<'3m' | '6m' | '12m'>('6m')
  const [perfData, setPerfData] = useState<PerformanceData[]>([])
  const [delayedRows, setDelayedRows] = useState<ShipmentRow[]>([])

  useEffect(() => {
    async function loadData() {
      const [perfRes, listRes] = await Promise.all([
        shipmentApi.getPerformance(period),
        shipmentApi.list({ page_size: 100 }),
      ])
      setPerfData((perfRes.data as PerformanceData[]) ?? [])
      const allItems = ((listRes.data as { items: ShipmentRow[] }).items ?? [])
      setDelayedRows(allItems.filter(s => s.is_on_time === false))
    }
    loadData()
  }, [period])

  const currentRate = perfData.length > 0 ? perfData[perfData.length - 1].on_time_rate : 0

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="납기 실적"
        subtitle="기간별 납기 준수율 및 지연 분석"
        actions={
          <SegmentControl
            options={PERIOD_OPTIONS}
            value={period}
            onChange={v => setPeriod(v as '3m' | '6m' | '12m')}
          />
        }
      />

      <PerformanceChart
        data={perfData}
        currentRate={currentRate}
        targetRate={95}
      />

      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-sm font-medium text-muted-foreground mb-3">
          납기 지연 상세 ({delayedRows.length}건)
        </p>
        <DataTable<ShipmentRow>
          columns={DELAY_COLUMNS}
          data={delayedRows}
          pagination={{ page: 1, pageSize: 20, total: delayedRows.length, onChange: () => {} }}
        />
      </div>
    </div>
  )
}
