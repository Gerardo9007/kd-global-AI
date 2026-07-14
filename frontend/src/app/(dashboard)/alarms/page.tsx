'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { dashboardApi } from '@/lib/api/endpoints/dashboard'
import { AlarmFeed } from '@/components/mes/m1/AlarmFeed'
import { AlertBanner } from '@/components/mes/m1/AlertBanner'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { cn } from '@/lib/utils'

type Filter = 'all' | 'critical' | 'warning' | 'unacked'

const FILTER_OPTIONS: { value: Filter; label: string }[] = [
  { value: 'all',      label: '전체' },
  { value: 'critical', label: '위험' },
  { value: 'warning',  label: '주의' },
  { value: 'unacked',  label: '미확인' },
]

export default function AlarmsPage() {
  const [filter, setFilter] = useState<Filter>('all')
  const qc = useQueryClient()

  const { data: rawAlarms, isLoading } = useQuery({
    queryKey:        ['dashboard', 'alarms'],
    queryFn:         () => dashboardApi.getAlarms().then((r) => r.data.data.alarms),
    refetchInterval: 15_000,
  })

  const ackMutation = useMutation({
    mutationFn: (id: number | string) => dashboardApi.ackAlarm(id),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ['dashboard', 'alarms'] }),
  })

  const alarms = rawAlarms ?? []

  const filtered = alarms.filter((a) => {
    if (filter === 'all')      return true
    if (filter === 'unacked')  return !a.acked
    if (filter === 'critical') return (a as unknown as Record<string, string>)['type'] === 'critical'
    if (filter === 'warning')  return (a as unknown as Record<string, string>)['type'] === 'warning'
    return true
  })

  const criticalUnacked = alarms.filter(
    (a) => (a as unknown as Record<string, string>)['type'] === 'critical' && !a.acked,
  )
  const warningCount = alarms.filter(
    (a) => (a as unknown as Record<string, string>)['type'] === 'warning',
  ).length
  const ackedCount   = alarms.filter((a) => a.acked).length

  // Adapt AlarmEvent to AlarmLike shape
  const adaptedAlarms = filtered.map((a) => ({
    id:        a.id,
    severity:  (a as unknown as Record<string, string>)['type'] ?? 'info',
    type:      (a as unknown as Record<string, string>)['type'],
    message:   a.message,
    equipment: a.equipment,
    acked:     a.acked,
  }))

  const adaptedCritical = criticalUnacked.map((a) => ({
    id:        a.id,
    severity:  'critical' as const,
    type:      'critical' as const,
    message:   a.message,
    equipment: a.equipment,
    acked:     a.acked,
  }))

  return (
    <div className="space-y-6 p-6 max-w-[1400px] mx-auto">
      <PageHeader
        title="알람 관리"
        subtitle="활성 알람 목록 · 15초 자동 갱신"
        meta={
          <span className="text-xs text-muted-foreground flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            실시간
          </span>
        }
      />

      {/* Critical 배너 */}
      <AlertBanner alarms={adaptedCritical} />

      {/* 통계 요약 */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: '전체',   count: alarms.length,         color: 'border-border' },
          { label: '위험',   count: criticalUnacked.length, color: 'border-red-300 bg-red-50    text-red-700' },
          { label: '주의',   count: warningCount,           color: 'border-yellow-300 bg-yellow-50 text-yellow-700' },
          { label: '확인됨', count: ackedCount,             color: 'border-green-300 bg-green-50 text-green-700' },
        ].map((s) => (
          <div key={s.label} className={cn('rounded-lg border p-3 text-center', s.color)}>
            <p className="text-2xl font-bold tabular-nums">{isLoading ? '—' : s.count}</p>
            <p className="text-xs mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {/* 필터 탭 */}
      <div className="flex gap-2 flex-wrap">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => setFilter(opt.value)}
            className={cn(
              'px-3 py-1.5 text-sm rounded-full border transition-colors',
              filter === opt.value
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-white border-border hover:bg-muted',
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* 알람 피드 */}
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-sm font-medium text-muted-foreground mb-3">
          {filter === 'all' ? '전체' : FILTER_OPTIONS.find((o) => o.value === filter)?.label} 알람
          <span className="ml-2 text-xs">({filtered.length}건)</span>
        </p>
        <AlarmFeed
          alarms={adaptedAlarms}
          onAck={(id) => ackMutation.mutate(id)}
          loading={isLoading}
          isPending={ackMutation.isPending}
        />
      </div>

      {/* 알람 이력 테이블 (확인된 알람) */}
      {ackedCount > 0 && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border">
            <p className="text-sm font-medium">확인된 알람 이력</p>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                {['등급', '설비', '내용', '발생시간', '처리'].map((h) => (
                  <th key={h} className="px-4 py-2.5 text-left font-medium text-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {alarms
                .filter((a) => a.acked)
                .map((a, i) => (
                  <tr key={i} className="border-t border-border hover:bg-muted/30 opacity-60">
                    <td className="px-4 py-2.5">
                      <span className={cn(
                        'text-xs px-1.5 py-0.5 rounded-full',
                        (a as unknown as Record<string, string>)['type'] === 'critical'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-yellow-100 text-yellow-700',
                      )}>
                        {(a as unknown as Record<string, string>)['type'] === 'critical' ? '위험' : '주의'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">{a.equipment}</td>
                    <td className="px-4 py-2.5">{a.message}</td>
                    <td className="px-4 py-2.5 tabular-nums text-muted-foreground">{a.time}</td>
                    <td className="px-4 py-2.5 text-green-600 text-xs">확인됨</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
