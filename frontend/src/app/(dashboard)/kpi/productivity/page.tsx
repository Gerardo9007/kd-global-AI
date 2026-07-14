'use client'
import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { KPIGauge } from '@/components/mes/m10/KPIGauge'
import { KPITable, kpiRowColor } from '@/components/mes/m10/KPITable'
import { useKPIProductivity, useKPISummary } from '@/lib/api/endpoints/kpi'
import type { ProductivityRow } from '@/lib/api/endpoints/kpi'

const PROCESS_OPTIONS = [
  { label: '전체 공정', value: '' },
  { label: '용접',     value: '용접' },
  { label: '가공',     value: '가공' },
  { label: '조립',     value: '조립' },
  { label: '도장',     value: '도장' },
]

export default function ProductivityKPIPage() {
  const [processType, setProcessType] = useState('')
  const { data: summary } = useKPISummary()
  const { data, isLoading } = useKPIProductivity({
    process_type: processType || undefined,
  })

  const leadTimeCat = summary?.categories?.find(c => c.type === 'lead_time')
  const rows = data?.rows ?? []
  const lastRow = rows[rows.length - 1]
  const totalLots = rows.reduce((s, r) => s + r.total_records, 0)

  const columns: Array<{
    key: keyof ProductivityRow
    header: string
    align?: 'left' | 'center' | 'right'
    render?: (v: ProductivityRow[keyof ProductivityRow], row: ProductivityRow) => React.ReactNode
  }> = [
    { key: 'month',                header: '기간',           align: 'center' },
    { key: 'process_type',         header: '공정',           align: 'center' },
    { key: 'total_records',        header: '총 LOT',         align: 'right'  },
    {
      key: 'avg_lead_time_hours',
      header: '평균 리드타임(h)',
      align: 'right',
      render: (v) => (
        <span className={Number(v) > 1100 ? 'text-amber-600 font-medium' : 'text-green-600'}>
          {Number(v).toLocaleString()}h
        </span>
      ),
    },
    {
      key: 'completion_rate_pct',
      header: '완료율',
      align: 'right',
      render: (v) => `${Number(v).toFixed(1)}%`,
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="생산성 KPI"
        subtitle="리드타임 · 완료율 · 가동률 현황"
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="flex justify-center items-center bg-card rounded-lg border p-4">
          <KPIGauge
            label="평균 제조 리드타임"
            value={leadTimeCat?.value ?? 0}
            target={leadTimeCat?.target ?? 1100}
            unit="h"
            inverse
          />
        </div>
        <SummaryCard
          title="이번달 완료율"
          value={lastRow ? `${Number(lastRow.completion_rate_pct).toFixed(1)}%` : '—'}
          status="normal"
        />
        <SummaryCard
          title="집계 LOT 수"
          value={String(totalLots)}
          unit="건"
          status="info"
        />
      </div>

      <FilterBar
        filters={[{
          key: 'process_type',
          label: '공정',
          options: PROCESS_OPTIONS,
          onChange: (v) => setProcessType(v),
        }]}
      />

      <KPITable
        data={rows as unknown as Record<string, unknown>[]}
        columns={columns as any}
        rowClassName={(row: any) =>
          kpiRowColor(Number(row.avg_lead_time_hours), 1100, true)
        }
        emptyText={isLoading ? '로딩 중...' : '데이터 없음'}
      />
    </div>
  )
}
