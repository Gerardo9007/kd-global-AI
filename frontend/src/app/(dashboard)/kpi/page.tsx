'use client'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { ProgressBar } from '@/components/mes/display/ProgressBar'
import kpiData from '@/mocks/data/kpi.json'
import type { StatusType } from '@/types/mes'

type KPIItem = { id: string; name: string; unit: string; current: number; target: number; achievementRate: number; status: string; trendValue: number }

export default function KPIPage() {
  const kpis = kpiData.kpis as KPIItem[]
  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader title="KPI 관리" subtitle={`${kpiData.summary.period} 핵심 성과지표 현황 (달성률 ${kpiData.summary.overallAchievement}%)`} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.slice(0, 4).map(k => (
          <SummaryCard
            key={k.id}
            title={k.name}
            value={k.current.toLocaleString('ko-KR')}
            unit={k.unit}
            status={k.status as StatusType}
            delta={{ value: k.trendValue, label: '전월 대비' }}
          />
        ))}
      </div>
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <h2 className="text-sm font-semibold">KPI 목표 달성률</h2>
        {kpis.map(k => (
          <div key={k.id} className="flex items-center gap-4">
            <span className="text-sm w-40 shrink-0">{k.name}</span>
            <div className="flex-1">
              <ProgressBar value={k.achievementRate} status={k.status as StatusType} animate size="md" />
            </div>
            <span className="text-xs text-muted-foreground w-12 text-right">{k.achievementRate}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}
