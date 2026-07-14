'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SegmentControl } from '@/components/mes/input/SegmentControl'
import { BarChart } from '@/components/mes/data/BarChart'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { ProgressBar } from '@/components/mes/display/ProgressBar'
import { useDashboardSummary, useProductionChart } from '@/hooks/use-dashboard'
import type { StatusType } from '@/types/mes'
import type { ProductionChartItem } from '@/lib/api/endpoints/dashboard'

const PERIOD_OPTIONS = [
  { value: 'today', label: '오늘' },
  { value: 'week',  label: '이번 주' },
  { value: 'month', label: '이번 달' },
]

function achievementStatus(actual: number, target: number): StatusType {
  if (target === 0) return 'normal'
  const rate = actual / target
  if (rate >= 1.0) return 'normal'
  if (rate >= 0.8) return 'warning'
  return 'critical'
}

const PROCESS_COLUMNS: Column<ProductionChartItem & { rate: number }>[] = [
  { key: 'process_name', header: '공정', width: '120px' },
  { key: 'target',       header: '목표(건)', width: '90px' },
  { key: 'actual',       header: '실적(건)', width: '90px' },
  {
    key: 'rate', header: '달성률', width: '160px',
    render: (v, row) => (
      <ProgressBar
        value={Math.min(v as number, 100)}
        status={achievementStatus(row.actual, row.target)}
        size="sm"
        animate={false}
      />
    ),
  },
  {
    key: 'rate', header: '달성%', width: '70px',
    render: (v) => <span className="text-xs font-semibold">{v as number}%</span>,
  },
]

export default function DashboardProductionPage() {
  const [period, setPeriod] = useState<'today' | 'week' | 'month'>('today')

  const { data: summary, isLoading: loadSummary } = useDashboardSummary()
  const { data: chart,   isLoading: loadChart   } = useProductionChart(period)

  const prod = summary?.production

  const tableData = (chart ?? []).map(item => ({
    ...item,
    process_name: item.process_name ?? item.label,
    rate: item.target > 0 ? Math.round((item.actual / item.target) * 100) : 0,
  }))

  const totalActual = tableData.reduce((s, r) => s + r.actual, 0)
  const totalTarget = tableData.reduce((s, r) => s + r.target, 0)
  const overallRate = totalTarget > 0 ? Math.round((totalActual / totalTarget) * 100) : 0

  const chartData = (chart ?? []).map(item => ({
    label: item.process_name ?? item.label,
    value: item.actual,
    color: item.target > 0
      ? (item.actual / item.target >= 1.0
          ? 'var(--color-mes-normal)'
          : item.actual / item.target >= 0.8
          ? 'var(--color-mes-warning)'
          : 'var(--color-mes-critical)')
      : undefined,
  }))

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="생산현황"
        subtitle="공정별 실시간 생산 현황"
        actions={
          <SegmentControl
            options={PERIOD_OPTIONS}
            value={period}
            onChange={(v) => setPeriod(v as 'today' | 'week' | 'month')}
          />
        }
      />

      {/* 요약 카드 */}
      <div className="grid grid-cols-3 gap-4">
        {loadSummary ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-xl border bg-card p-5 h-24 animate-pulse bg-muted" />
          ))
        ) : (
          <>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground mb-1">총 생산(실적)</p>
              <p className="text-3xl font-bold">
                {totalActual}
                <span className="text-sm font-normal text-muted-foreground ml-1">건</span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground mb-1">총 목표</p>
              <p className="text-3xl font-bold">
                {totalTarget}
                <span className="text-sm font-normal text-muted-foreground ml-1">건</span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground mb-1">전체 달성률</p>
              <div className="flex items-center gap-2 mt-1">
                <p className="text-3xl font-bold">{overallRate}%</p>
                <StatusBadge
                  status={achievementStatus(totalActual, totalTarget)}
                  size="sm"
                />
              </div>
              {prod?.trend && (
                <p className="text-xs text-muted-foreground mt-1">전일 대비 {prod.trend}</p>
              )}
            </div>
          </>
        )}
      </div>

      {/* 공정별 생산량 차트 */}
      {loadChart ? (
        <div className="rounded-xl border bg-card p-4 h-56 animate-pulse bg-muted" />
      ) : (
        <BarChart
          data={chartData}
          title="공정별 생산 실적"
          unit="건"
          height={200}
        />
      )}

      {/* 공정별 상세 테이블 */}
      <div>
        <h2 className="text-sm font-semibold mb-2">공정별 목표 대비 실적</h2>
        <DataTable
          columns={PROCESS_COLUMNS as Column<Record<string, unknown>>[]}
          data={tableData as unknown as Record<string, unknown>[]}
          loading={loadChart}
          emptyMessage="생산 데이터가 없습니다."
        />
      </div>
    </div>
  )
}
