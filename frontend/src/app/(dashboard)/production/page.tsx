'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { dashboardApi } from '@/lib/api/endpoints/dashboard'
import { ProductionChart } from '@/components/mes/m1/ProductionChart'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SegmentControl } from '@/components/mes/input/SegmentControl'
import { cn } from '@/lib/utils'

const PERIOD_OPTIONS = [
  { value: 'today', label: '오늘' },
  { value: 'week',  label: '주' },
  { value: 'month', label: '월' },
]

export default function ProductionPage() {
  const [period, setPeriod] = useState<'today' | 'week' | 'month'>('today')

  const { data, isLoading } = useQuery({
    queryKey:        ['dashboard', 'production-chart', period],
    queryFn:         () => dashboardApi.getProductionChart(period).then((r) => r.data.data),
    refetchInterval: 60_000,
    staleTime:       50_000,
  })

  const chartData = data ?? []
  const totalActual = chartData.reduce((s, d) => s + (d.actual ?? d.value ?? 0), 0)
  const totalTarget = chartData.reduce((s, d) => s + d.target, 0)
  const achievement = totalTarget > 0 ? Math.round((totalActual / totalTarget) * 100) : 0

  return (
    <div className="space-y-6 p-6 max-w-[1400px] mx-auto">
      <PageHeader
        title="공정별 생산현황"
        subtitle="공정별 실적 vs 목표"
        actions={
          <SegmentControl
            options={PERIOD_OPTIONS}
            value={period}
            onChange={(v) => setPeriod(v as 'today' | 'week' | 'month')}
          />
        }
      />

      {/* 달성률 요약 */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: '총 실적', value: totalActual, unit: '건' },
          { label: '총 목표', value: totalTarget, unit: '건' },
          { label: '달성률', value: achievement,  unit: '%',
            color: achievement >= 90 ? 'text-green-600' : achievement >= 70 ? 'text-yellow-600' : 'text-red-600' },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-border bg-card p-4 text-center">
            <p className="text-xs text-muted-foreground mb-1">{item.label}</p>
            <p className={cn('text-2xl font-bold', item.color ?? 'text-foreground')}>
              {isLoading ? '—' : item.value}
              <span className="text-sm font-normal text-muted-foreground ml-1">{item.unit}</span>
            </p>
          </div>
        ))}
      </div>

      {/* 생산량 바차트 */}
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-sm font-medium text-muted-foreground mb-3">공정별 생산량</p>
        <ProductionChart data={chartData} height={280} loading={isLoading} />
      </div>

      {/* 공정별 상세 테이블 */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              {['공정명', '실적', '목표', '달성률', '상태'].map((h) => (
                <th key={h} className="px-4 py-2.5 text-left font-medium text-muted-foreground">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading
              ? Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={5} className="px-4 py-3">
                      <div className="h-4 bg-muted rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              : chartData.map((row, i) => {
                  const actual = row.actual ?? row.value ?? 0
                  const pct    = row.target > 0 ? Math.round((actual / row.target) * 100) : 0
                  const status = pct >= 90 ? '정상' : pct >= 70 ? '주의' : '미달'
                  const statusColor = pct >= 90 ? 'text-green-600' : pct >= 70 ? 'text-yellow-600' : 'text-red-600'
                  return (
                    <tr key={i} className="border-t border-border hover:bg-muted/30">
                      <td className="px-4 py-2.5 font-medium">{row.process_name ?? row.label}</td>
                      <td className="px-4 py-2.5 tabular-nums">{actual}</td>
                      <td className="px-4 py-2.5 tabular-nums text-muted-foreground">{row.target}</td>
                      <td className="px-4 py-2.5 tabular-nums font-semibold">
                        <span className={statusColor}>{pct}%</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={cn('text-xs', statusColor)}>{status}</span>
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
