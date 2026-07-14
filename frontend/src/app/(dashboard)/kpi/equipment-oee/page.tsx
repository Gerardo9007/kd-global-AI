'use client'
import { useRouter } from 'next/navigation'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { KPITable, kpiRowColor } from '@/components/mes/m10/KPITable'
import { useKPIEquipmentOEE } from '@/lib/api/endpoints/kpi'
import type { OEERow } from '@/lib/api/endpoints/kpi'

export default function EquipmentOEEPage() {
  const router = useRouter()
  const { data, isLoading } = useKPIEquipmentOEE({})
  const rows = data?.rows ?? []

  const avgOEE = rows.length
    ? (rows.reduce((s, r) => s + r.oee_pct, 0) / rows.length).toFixed(1)
    : '—'

  const aboveTarget = rows.filter(r => r.oee_pct >= 85).length

  const columns: Array<{
    key: keyof OEERow
    header: string
    align?: 'left' | 'center' | 'right'
    render?: (v: OEERow[keyof OEERow], row: OEERow) => React.ReactNode
  }> = [
    { key: 'equipment_name',   header: '설비명',    align: 'left'   },
    { key: 'month',            header: '기간',      align: 'center' },
    {
      key: 'availability_pct',
      header: '가용률(%)',
      align: 'right',
      render: (v) => `${Number(v).toFixed(1)}%`,
    },
    {
      key: 'performance_pct',
      header: '성능률(%)',
      align: 'right',
      render: (v) => `${Number(v).toFixed(1)}%`,
    },
    {
      key: 'quality_pct',
      header: '품질률(%)',
      align: 'right',
      render: (v) => `${Number(v).toFixed(1)}%`,
    },
    {
      key: 'oee_pct',
      header: 'OEE(%)',
      align: 'right',
      render: (v) => (
        <span className={`font-bold ${
          Number(v) >= 85 ? 'text-green-600'
          : Number(v) >= 70 ? 'text-amber-600'
          : 'text-red-600'
        }`}>
          {Number(v).toFixed(1)}%
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="설비 OEE"
        subtitle="가용률 × 성능률 × 품질률 (목표: 85%)"
      />

      <div className="grid grid-cols-2 gap-4">
        <SummaryCard
          title="평균 OEE"
          value={avgOEE === '—' ? avgOEE : `${avgOEE}%`}
          status={Number(avgOEE) >= 85 ? 'normal' : Number(avgOEE) >= 70 ? 'warning' : 'critical'}
        />
        <SummaryCard
          title="목표 달성 설비"
          value={`${aboveTarget} / ${rows.length}`}
          unit="대"
          status={aboveTarget === rows.length ? 'normal' : 'warning'}
        />
      </div>

      <KPITable
        data={rows as unknown as Record<string, unknown>[]}
        columns={columns as any}
        rowClassName={(row: any) => kpiRowColor(Number(row.oee_pct), 70)}
        onRowClick={(row: any) =>
          router.push(`/process/equipment/${row.equipment_id}`)
        }
        emptyText={isLoading ? '로딩 중...' : '데이터 없음'}
      />
    </div>
  )
}
