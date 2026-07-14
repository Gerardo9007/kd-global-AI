'use client'

import { PageHeader } from '@/components/mes/layout/PageHeader'
import { LineChart } from '@/components/mes/data/LineChart'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { useDashboardSummary, useQualityTrend } from '@/hooks/use-dashboard'
import type { StatusType } from '@/types/mes'

const DEFECT_COLUMNS: Column<{ dt: string; label: string; defect_rate: number; status: StatusType }>[] = [
  { key: 'label',       header: '날짜',    width: '100px' },
  { key: 'defect_rate', header: '불량률(%)', width: '100px',
    render: (v) => <span className="font-mono text-sm">{(v as number).toFixed(1)}%</span> },
  {
    key: 'status', header: '상태', width: '90px',
    render: (v) => <StatusBadge status={v as StatusType} size="sm" />,
  },
]

export default function DashboardQualityPage() {
  const { data: summary, isLoading: loadSummary } = useDashboardSummary()
  const { data: quality, isLoading: loadQuality } = useQualityTrend()

  const qual = summary?.quality
  const threshold = quality?.threshold ?? 3.0

  const trendData = (quality?.trend ?? []).map(item => ({
    label: item.label ?? item.dt ?? '',
    value: item.defect_rate ?? item.value ?? 0,
  }))

  const tableData = (quality?.trend ?? []).map(item => {
    const rate = item.defect_rate ?? item.value ?? 0
    return {
      dt:          item.dt ?? '',
      label:       item.label ?? item.dt ?? '',
      defect_rate: rate,
      status: (rate >= threshold ? 'critical' : rate >= threshold * 0.8 ? 'warning' : 'normal') as StatusType,
    }
  })

  const latestRate   = trendData.length > 0 ? trendData[trendData.length - 1].value : 0
  const latestStatus: StatusType =
    latestRate >= threshold ? 'critical' : latestRate >= threshold * 0.8 ? 'warning' : 'normal'

  const overThreshold = tableData.filter(d => d.defect_rate >= threshold).length
  const avgRate = trendData.length > 0
    ? (trendData.reduce((s, d) => s + d.value, 0) / trendData.length).toFixed(2)
    : '0.00'

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader title="품질현황" subtitle="불량률 및 품질 지표 현황" />

      {/* 요약 카드 */}
      <div className="grid grid-cols-3 gap-4">
        {loadSummary || loadQuality ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-xl border bg-card p-5 h-24 animate-pulse bg-muted" />
          ))
        ) : (
          <>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground mb-1">최근 불량률</p>
              <div className="flex items-center gap-2 mt-1">
                <p className="text-3xl font-bold">
                  {latestRate.toFixed(1)}
                  <span className="text-sm font-normal text-muted-foreground ml-1">%</span>
                </p>
                <StatusBadge status={latestStatus} size="sm" />
              </div>
              {qual?.trend && (
                <p className="text-xs text-muted-foreground mt-1">전일 대비 {qual.trend}</p>
              )}
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground mb-1">7일 평균 불량률</p>
              <p className="text-3xl font-bold">
                {avgRate}
                <span className="text-sm font-normal text-muted-foreground ml-1">%</span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground mb-1">임계 초과일 수</p>
              <div className="flex items-center gap-2 mt-1">
                <p className="text-3xl font-bold">
                  {overThreshold}
                  <span className="text-sm font-normal text-muted-foreground ml-1">일</span>
                </p>
                {overThreshold > 0 && <StatusBadge status="critical" size="sm" />}
              </div>
              <p className="text-xs text-muted-foreground mt-1">임계값: {threshold}%</p>
            </div>
          </>
        )}
      </div>

      {/* 불량률 트렌드 차트 */}
      {loadQuality ? (
        <div className="rounded-xl border bg-card p-4 h-56 animate-pulse bg-muted" />
      ) : (
        <LineChart
          data={trendData}
          threshold={threshold}
          unit="%"
          title="불량률 트렌드 (최근 7일)"
          height={200}
          color="var(--color-mes-warning)"
        />
      )}

      {/* 일별 불량률 테이블 */}
      <div>
        <h2 className="text-sm font-semibold mb-2">일별 불량률 상세</h2>
        <DataTable
          columns={DEFECT_COLUMNS as Column<Record<string, unknown>>[]}
          data={tableData as unknown as Record<string, unknown>[]}
          loading={loadQuality}
          emptyMessage="품질 데이터가 없습니다."
        />
      </div>
    </div>
  )
}
