'use client'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { TargetActualBar } from '@/components/mes/m10/TargetActualBar'
import { KPITable } from '@/components/mes/m10/KPITable'
import { useKPIDelivery } from '@/lib/api/endpoints/kpi'
import type { DeliveryRow } from '@/lib/api/endpoints/kpi'

export default function DeliveryKPIPage() {
  const { data, isLoading } = useKPIDelivery({})
  const rows = data?.rows ?? []

  const latest = rows[rows.length - 1]
  const prevMonth = rows[rows.length - 2]
  const delta =
    latest && prevMonth
      ? (latest.delivery_rate_pct - prevMonth.delivery_rate_pct).toFixed(1)
      : null

  const columns: Array<{
    key: keyof DeliveryRow
    header: string
    align?: 'left' | 'center' | 'right'
    render?: (v: DeliveryRow[keyof DeliveryRow], row: DeliveryRow) => React.ReactNode
  }> = [
    { key: 'month',             header: '기간',      align: 'center' },
    { key: 'customer_name',     header: '고객사',    align: 'left'   },
    { key: 'total_orders',      header: '총 수주',   align: 'right'  },
    { key: 'on_time_count',     header: '납기 준수', align: 'right'  },
    {
      key: 'delivery_rate_pct',
      header: '납기준수율',
      align: 'right',
      render: (v) => (
        <span className={
          Number(v) >= 80 ? 'text-green-600 font-semibold'
          : Number(v) >= 70 ? 'text-amber-600'
          : 'text-red-600'
        }>
          {Number(v).toFixed(1)}%
        </span>
      ),
    },
  ]

  const subtitleDelta = delta
    ? `전월 대비 ${Number(delta) >= 0 ? '+' : ''}${delta}%p`
    : '납기준수율 월별 현황'

  return (
    <div className="space-y-6">
      <PageHeader title="납기준수율 KPI" subtitle={subtitleDelta} />

      {latest && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 bg-card rounded-lg border col-span-1 md:col-span-2">
            <TargetActualBar
              label={`${latest.month} 납기준수율`}
              actual={latest.delivery_rate_pct}
              target={80}
            />
          </div>
          <SummaryCard
            title="이번달 납기준수율"
            value={`${latest.delivery_rate_pct.toFixed(1)}%`}
            status={latest.delivery_rate_pct >= 80 ? 'normal' : latest.delivery_rate_pct >= 70 ? 'warning' : 'critical'}
            delta={delta ? { value: Number(delta), label: '전월 대비' } : undefined}
          />
          <SummaryCard
            title="이번달 총 수주"
            value={String(latest.total_orders)}
            unit="건"
            status="info"
          />
        </div>
      )}

      <KPITable
        data={rows as unknown as Record<string, unknown>[]}
        columns={columns as any}
        emptyText={isLoading ? '로딩 중...' : '데이터 없음'}
      />
    </div>
  )
}
