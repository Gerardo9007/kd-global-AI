'use client'

import { useQuery } from '@tanstack/react-query'
import { dashboardApi } from '@/lib/api/endpoints/dashboard'
import { QualityTrendChart } from '@/components/mes/m1/QualityTrendChart'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { cn } from '@/lib/utils'

export default function QualityPage() {
  const { data, isLoading } = useQuery({
    queryKey:        ['dashboard', 'quality-trend'],
    queryFn:         () => dashboardApi.getQualityTrend().then((r) => r.data.data),
    refetchInterval: 300_000,
    staleTime:       280_000,
  })

  const trend     = data?.trend     ?? []
  const threshold = data?.threshold ?? 3.0

  const latest     = trend.at(-1)
  const latestRate = latest?.defect_rate ?? latest?.value ?? 0
  const latestStatus: 'normal' | 'warning' | 'critical' =
    latestRate >= threshold          ? 'critical' :
    latestRate >= threshold * 0.7    ? 'warning'  : 'normal'

  const statusStyle: Record<string, string> = {
    normal:   'text-green-600 bg-green-50  border-green-200',
    warning:  'text-yellow-600 bg-yellow-50 border-yellow-200',
    critical: 'text-red-600   bg-red-50    border-red-200',
  }

  return (
    <div className="space-y-6 p-6 max-w-[1400px] mx-auto">
      <PageHeader
        title="품질 현황"
        subtitle="불량률 트렌드 (최근 7일)"
      />

      {/* 현재 불량률 */}
      <div className="grid grid-cols-3 gap-4">
        <div className={cn('rounded-lg border p-4 text-center', statusStyle[latestStatus])}>
          <p className="text-xs mb-1">현재 불량률</p>
          <p className="text-2xl font-bold tabular-nums">
            {isLoading ? '—' : `${latestRate.toFixed(2)}%`}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4 text-center">
          <p className="text-xs text-muted-foreground mb-1">불량률 임계값</p>
          <p className="text-2xl font-bold tabular-nums">{threshold}%</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4 text-center">
          <p className="text-xs text-muted-foreground mb-1">7일 평균</p>
          <p className="text-2xl font-bold tabular-nums">
            {isLoading || trend.length === 0
              ? '—'
              : `${(trend.reduce((s, d) => s + (d.defect_rate ?? d.value ?? 0), 0) / trend.length).toFixed(2)}%`}
          </p>
        </div>
      </div>

      {/* 불량 트렌드 꺾은선 */}
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-sm font-medium text-muted-foreground mb-3">불량률 트렌드</p>
        <QualityTrendChart
          data={trend}
          threshold={threshold}
          height={260}
          loading={isLoading}
        />
      </div>

      {/* 일별 데이터 테이블 */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              {['날짜', '불량률', '임계값 대비', '상태'].map((h) => (
                <th key={h} className="px-4 py-2.5 text-left font-medium text-muted-foreground">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading
              ? Array.from({ length: 7 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={4} className="px-4 py-3">
                      <div className="h-4 bg-muted rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              : [...trend].reverse().map((row, i) => {
                  const rate = row.defect_rate ?? row.value ?? 0
                  const diff = rate - threshold
                  const st   = rate >= threshold ? 'critical' : rate >= threshold * 0.7 ? 'warning' : 'normal'
                  const stLabel = st === 'critical' ? '초과' : st === 'warning' ? '주의' : '정상'
                  return (
                    <tr key={i} className="border-t border-border hover:bg-muted/30">
                      <td className="px-4 py-2.5">{row.dt ?? row.label}</td>
                      <td className="px-4 py-2.5 tabular-nums font-medium">{rate.toFixed(2)}%</td>
                      <td className={cn(
                        'px-4 py-2.5 tabular-nums',
                        diff > 0 ? 'text-red-600' : 'text-green-600',
                      )}>
                        {diff > 0 ? '+' : ''}{diff.toFixed(2)}%
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={cn(
                          'text-xs px-1.5 py-0.5 rounded-full',
                          statusStyle[st],
                        )}>
                          {stLabel}
                        </span>
                      </td>
                    </tr>
                  )
                })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
