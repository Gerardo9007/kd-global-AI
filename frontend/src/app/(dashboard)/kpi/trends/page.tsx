'use client'
import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SegmentControl } from '@/components/mes/input/SegmentControl'
import { TrendLineChart } from '@/components/mes/m10/TrendLineChart'
import { useKPITrend } from '@/lib/api/endpoints/kpi'

const KPI_TYPES = [
  { label: '납기준수율', value: 'delivery' },
  { label: '불량률',    value: 'defect' },
  { label: '합격률',    value: 'pass_rate' },
  { label: '생산성',    value: 'productivity' },
]

const MONTH_OPTIONS = [
  { label: '6개월',  value: '6' },
  { label: '12개월', value: '12' },
  { label: '24개월', value: '24' },
]

const COLOR_MAP: Record<string, string> = {
  delivery:    '#3b82f6',
  defect:      '#ef4444',
  pass_rate:   '#22c55e',
  productivity:'#f59e0b',
}

export default function KPITrendsPage() {
  const [kpiType, setKpiType] = useState('delivery')
  const [months, setMonths]   = useState('12')
  const { data, isLoading }   = useKPITrend(kpiType, Number(months))

  return (
    <div className="space-y-6">
      <PageHeader
        title="KPI 추이 분석"
        subtitle="월별 KPI 추이 및 목표 대비 현황"
      />

      <div className="flex flex-wrap gap-4 items-center">
        <SegmentControl
          options={KPI_TYPES}
          value={kpiType}
          onChange={setKpiType}
        />
        <SegmentControl
          options={MONTH_OPTIONS}
          value={months}
          onChange={setMonths}
        />
      </div>

      <div className="bg-card rounded-lg border p-4">
        {isLoading ? (
          <div className="h-72 flex items-center justify-center text-muted-foreground">
            로딩 중...
          </div>
        ) : data ? (
          <TrendLineChart
            series={data.series}
            target={data.target}
            label={data.label}
            unit={kpiType === 'lead_time' ? 'h' : '%'}
            color={COLOR_MAP[kpiType] ?? '#3b82f6'}
            height={320}
          />
        ) : (
          <div className="h-72 flex items-center justify-center text-muted-foreground">
            데이터 없음
          </div>
        )}
      </div>
    </div>
  )
}
