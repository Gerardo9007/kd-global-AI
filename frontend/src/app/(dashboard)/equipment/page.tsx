'use client'

import { useQuery } from '@tanstack/react-query'
import { dashboardApi } from '@/lib/api/endpoints/dashboard'
import { EquipmentGrid } from '@/components/mes/m1/EquipmentGrid'
import { RealtimeGauge } from '@/components/mes/m1/RealtimeGauge'
import { PageHeader } from '@/components/mes/layout/PageHeader'

export default function EquipmentPage() {
  const { data: equipment, isLoading } = useQuery({
    queryKey:        ['dashboard', 'equipment-status'],
    queryFn:         () => dashboardApi.getEquipmentStatus().then((r) => r.data.data),
    refetchInterval: 15_000,
  })

  const items        = equipment ?? []
  const runningCount = items.filter((e) => e.status === 'running').length
  const warningCount = items.filter((e) => e.status === 'warning').length
  const criticalCount= items.filter((e) => e.status === 'critical').length
  const offlineCount = items.filter((e) => e.status === 'offline').length

  return (
    <div className="space-y-6 p-6 max-w-[1400px] mx-auto">
      <PageHeader
        title="설비 가동 현황"
        subtitle={`전체 ${items.length}대 · 15초 자동 갱신`}
        meta={
          <span className="text-xs text-muted-foreground flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            실시간
          </span>
        }
      />

      {/* 상태 요약 */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: '정상가동',   count: runningCount,  color: 'text-green-600 bg-green-50  border-green-200' },
          { label: '주의',      count: warningCount,  color: 'text-yellow-600 bg-yellow-50 border-yellow-200' },
          { label: '위험',      count: criticalCount, color: 'text-red-600   bg-red-50    border-red-200' },
          { label: '오프라인',   count: offlineCount,  color: 'text-gray-600  bg-gray-50   border-gray-200' },
        ].map((s) => (
          <div key={s.label} className={`rounded-lg border p-3 text-center ${s.color}`}>
            <p className="text-2xl font-bold tabular-nums">{isLoading ? '—' : s.count}</p>
            <p className="text-xs mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {/* 설비 그리드 */}
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-sm font-medium text-muted-foreground mb-3">설비 현황판</p>
        <EquipmentGrid equipment={items} loading={isLoading} />
      </div>

      {/* 가동률 RadialBar 8개 */}
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-sm font-medium text-muted-foreground mb-3">설비별 가동률</p>
        {isLoading ? (
          <div className="grid grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-28 bg-muted rounded-lg animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-4">
            {items.map((eq) => (
              <div key={eq.equipment_id} className="rounded-lg border border-border p-2">
                <RealtimeGauge
                  value={eq.utilization ?? eq.uptime ?? 0}
                  label={eq.equipment_name ?? eq.name ?? eq.equipment_id}
                  height={110}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
