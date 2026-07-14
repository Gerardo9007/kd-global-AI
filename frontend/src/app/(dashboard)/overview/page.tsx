'use client'

import { useQuery } from '@tanstack/react-query'
import { dashboardApi } from '@/lib/api/endpoints/dashboard'
import { KPICard } from '@/components/mes/m1/KPICard'
import { AlertBanner } from '@/components/mes/m1/AlertBanner'
import { PageHeader } from '@/components/mes/layout/PageHeader'

export default function OverviewPage() {
  const { data: summary, isLoading } = useQuery({
    queryKey:        ['dashboard', 'kpi-summary'],
    queryFn:         () => dashboardApi.getKpiSummary().then((r) => r.data.data),
    refetchInterval: 30_000,
    staleTime:       25_000,
  })

  const { data: alarms } = useQuery({
    queryKey:        ['dashboard', 'alarms'],
    queryFn:         () => dashboardApi.getAlarms().then((r) => r.data.data.alarms),
    refetchInterval: 15_000,
  })

  const variants = ['production', 'quality', 'equipment', 'shipment'] as const

  return (
    <div className="space-y-6 p-6 max-w-[1400px] mx-auto">
      <PageHeader title="전체 현황 개요" subtitle="4대 핵심 KPI 요약" />

      <AlertBanner alarms={alarms ?? []} />

      {/* 4대 KPI 카드 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {variants.map((v) =>
          summary ? (
            <KPICard
              key={v}
              variant={v}
              value={summary[v].value}
              unit={summary[v].unit}
              status={summary[v].status}
              trend={summary[v].trend}
              asOf={summary[v].as_of}
            />
          ) : (
            <KPICard
              key={v}
              variant={v}
              value={0}
              unit=""
              status="normal"
              trend={0}
              loading
            />
          ),
        )}
      </div>

      {/* 요약 정보 */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h2 className="text-sm font-semibold mb-4 text-muted-foreground">현황 요약</h2>
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-8 bg-muted rounded animate-pulse" />
            ))}
          </div>
        ) : summary ? (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
            <div className="flex justify-between border-b pb-2">
              <dt className="text-muted-foreground">오늘 생산건수</dt>
              <dd className="font-semibold">{summary.production.value} {summary.production.unit}</dd>
            </div>
            <div className="flex justify-between border-b pb-2">
              <dt className="text-muted-foreground">현재 불량률</dt>
              <dd className="font-semibold">{summary.quality.value} {summary.quality.unit}</dd>
            </div>
            <div className="flex justify-between border-b pb-2">
              <dt className="text-muted-foreground">설비 가동률</dt>
              <dd className="font-semibold">{summary.equipment.value} {summary.equipment.unit}</dd>
            </div>
            <div className="flex justify-between border-b pb-2">
              <dt className="text-muted-foreground">출하 지연건</dt>
              <dd className="font-semibold">{summary.shipment.value} {summary.shipment.unit}</dd>
            </div>
          </dl>
        ) : null}
      </div>
    </div>
  )
}
