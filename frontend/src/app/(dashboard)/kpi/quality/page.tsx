'use client'
import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { KPITable, kpiRowColor } from '@/components/mes/m10/KPITable'
import { useKPIQuality } from '@/lib/api/endpoints/kpi'
import type { QualityRow } from '@/lib/api/endpoints/kpi'

const PROCESS_OPTIONS = [
  { label: '전체', value: '' },
  { label: '용접', value: '용접' },
  { label: '가공', value: '가공' },
  { label: '조립', value: '조립' },
]

export default function QualityKPIPage() {
  const [processType, setProcessType] = useState('')
  const { data, isLoading } = useKPIQuality({
    process_type: processType || undefined,
  })

  const rows = data?.rows ?? []

  const avgDefect = rows.length
    ? (rows.reduce((s, r) => s + r.defect_rate_pct, 0) / rows.length).toFixed(2)
    : '0.00'
  const avgPass = rows.length
    ? (rows.reduce((s, r) => s + r.pass_rate_pct, 0) / rows.length).toFixed(1)
    : '0.0'

  const columns: Array<{
    key: keyof QualityRow
    header: string
    align?: 'left' | 'center' | 'right'
    render?: (v: QualityRow[keyof QualityRow], row: QualityRow) => React.ReactNode
  }> = [
    { key: 'month',          header: '기간',    align: 'center' },
    { key: 'process_type',   header: '공정',    align: 'center' },
    { key: 'total_lots',     header: '총 LOT',  align: 'right'  },
    { key: 'defect_count',   header: '불량 수', align: 'right'  },
    {
      key: 'defect_rate_pct',
      header: '불량률(%)',
      align: 'right',
      render: (v) => `${Number(v).toFixed(2)}%`,
    },
    {
      key: 'pass_rate_pct',
      header: '합격률(%)',
      align: 'right',
      render: (v) => (
        <span className={
          Number(v) >= 98 ? 'text-green-600'
          : Number(v) >= 95 ? 'text-amber-600'
          : 'text-red-600'
        }>
          {Number(v).toFixed(2)}%
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="품질 KPI"
        subtitle="공정별 불량률 · 합격률 현황"
      />

      <div className="grid grid-cols-2 gap-4">
        <SummaryCard
          title="평균 불량률"
          value={`${avgDefect}%`}
          status={Number(avgDefect) > 2 ? 'warning' : 'normal'}
        />
        <SummaryCard
          title="평균 합격률"
          value={`${avgPass}%`}
          status={Number(avgPass) >= 98 ? 'normal' : 'warning'}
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
          kpiRowColor(Number(row.defect_rate_pct), 2, true)
        }
        emptyText={isLoading ? '로딩 중...' : '데이터 없음'}
      />
    </div>
  )
}
