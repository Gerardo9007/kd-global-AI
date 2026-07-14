'use client'

import { useState, useEffect } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SegmentControl } from '@/components/mes/input/SegmentControl'
import { BarChart } from '@/components/mes/data/BarChart'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { inventoryApi } from '@/lib/api/endpoints/inventory'

interface QualityRow {
  supplier_id: string
  supplier_name: string
  defect_rate: number
  delivery_count: number
  on_time_rate: number
  qty_accuracy: number
  score: number
}

const PERIOD_OPTIONS = [
  { value: '3m',  label: '3개월' },
  { value: '6m',  label: '6개월' },
  { value: '12m', label: '12개월' },
]

const scoreColor = (s: number) =>
  s >= 80 ? 'text-green-600' : s >= 60 ? 'text-amber-600' : 'text-red-600'

const COLUMNS: Column<QualityRow>[] = [
  { key: 'supplier_name', header: '공급처', sortable: true },
  {
    key: 'defect_rate',
    header: '불량률',
    width: '90px',
    sortable: true,
    render: v => (
      <span className={Number(v) > 5 ? 'text-red-600 font-semibold' : ''}>
        {Number(v).toFixed(1)}%
      </span>
    ),
  },
  {
    key: 'delivery_count',
    header: '납품건수',
    width: '90px',
    render: v => `${v}건`,
  },
  {
    key: 'on_time_rate',
    header: '납기준수율',
    width: '100px',
    render: v => `${Number(v).toFixed(1)}%`,
  },
  {
    key: 'qty_accuracy',
    header: '수량정확도',
    width: '100px',
    render: v => `${Number(v).toFixed(1)}%`,
  },
  {
    key: 'score',
    header: '종합점수',
    width: '90px',
    sortable: true,
    render: v => (
      <span className={`font-bold ${scoreColor(Number(v))}`}>
        {Number(v).toFixed(1)}
      </span>
    ),
  },
]

export default function SupplierQualityPage() {
  const [period, setPeriod] = useState('3m')
  const [data, setData] = useState<QualityRow[]>([])

  useEffect(() => {
    inventoryApi.getSupplierQuality(period as '3m' | '6m' | '12m').then(res => {
      setData((res.data as { data: QualityRow[] }).data ?? [])
    })
  }, [period])

  const chartData = data.map(d => ({ label: d.supplier_name, value: d.defect_rate }))

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="공급처품질분석"
        subtitle="공급처별 불량률·납기준수율·종합점수 분석"
        actions={
          <SegmentControl
            options={PERIOD_OPTIONS}
            value={period}
            onChange={setPeriod}
          />
        }
      />

      <div className="rounded-xl border bg-card p-4">
        <p className="text-sm font-medium mb-3 text-muted-foreground">공급처별 불량률 (%)</p>
        <BarChart
          data={chartData}
          height={220}
          unit="%"
        />
      </div>

      <DataTable<QualityRow>
        columns={COLUMNS}
        data={data}
        rowClassName={row => row.defect_rate > 5 ? 'bg-red-50/40' : undefined}
        pagination={{ page: 1, pageSize: 10, total: data.length, onChange: () => {} }}
      />
    </div>
  )
}
