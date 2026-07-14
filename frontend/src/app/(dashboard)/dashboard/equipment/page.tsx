'use client'

import { PageHeader } from '@/components/mes/layout/PageHeader'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { ProgressBar } from '@/components/mes/display/ProgressBar'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { Button } from '@/components/ui/button'
import { useEquipment, useAlarms, useAckAlarm } from '@/hooks/use-dashboard'
import { cn } from '@/lib/utils'
import type { StatusType } from '@/types/mes'
import type { AlarmEvent } from '@/lib/api/types'

const STATUS_CARD: Record<string, string> = {
  normal:   'border-mes-normal bg-mes-normal/5',
  running:  'border-mes-normal bg-mes-normal/5',
  warning:  'border-mes-warning bg-mes-warning/5',
  critical: 'border-mes-critical bg-mes-critical/5 animate-pulse-alarm',
  offline:  'border-border bg-muted',
  stopped:  'border-border bg-muted',
}

const STATUS_LABEL: Record<string, string> = {
  normal:  '정상', running: '정상가동',
  warning: '주의', critical: '위험',
  offline: '오프라인', stopped: '정지',
}

const ALARM_COLUMNS: Column<AlarmEvent>[] = [
  {
    key: 'type', header: '등급', width: '70px',
    render: (v) => <StatusBadge status={v as StatusType} size="sm" />,
  },
  { key: 'equipment', header: '설비',   width: '140px' },
  { key: 'message',   header: '내용' },
  { key: 'time',      header: '발생시간', width: '80px' },
  {
    key: 'acked', header: '처리', width: '70px',
    render: (v, row) => v ? (
      <span className="text-xs text-muted-foreground">확인됨</span>
    ) : (
      <AckButton id={(row as unknown as AlarmEvent).id} />
    ),
  },
]

function AckButton({ id }: { id: number }) {
  const ackAlarm = useAckAlarm()
  return (
    <Button
      size="sm" variant="outline" className="h-6 text-xs"
      onClick={() => ackAlarm.mutate(id)}
      disabled={ackAlarm.isPending}
    >
      확인
    </Button>
  )
}

export default function DashboardEquipmentPage() {
  const { data: equipment, isLoading: loadEquip  } = useEquipment()
  const { data: alarms,    isLoading: loadAlarms  } = useAlarms()

  const running  = (equipment ?? []).filter(e => e.status === 'running' || e.status === 'normal').length
  const warning  = (equipment ?? []).filter(e => e.status === 'warning').length
  const critical = (equipment ?? []).filter(e => e.status === 'critical').length
  const offline  = (equipment ?? []).filter(e => e.status === 'offline' || e.status === 'stopped').length

  const avgUtil = equipment && equipment.length > 0
    ? Math.round(equipment.reduce((s, e) => s + (e.uptime ?? e.utilization ?? 0), 0) / equipment.length)
    : 0

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader title="설비현황" subtitle="설비별 가동률 및 알람 현황" />

      {/* 요약 카드 */}
      <div className="grid grid-cols-4 gap-4">
        {loadEquip ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-xl border bg-card p-5 h-20 animate-pulse bg-muted" />
          ))
        ) : (
          <>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground mb-1">정상가동</p>
              <p className="text-3xl font-bold text-mes-normal">{running}
                <span className="text-sm font-normal text-muted-foreground ml-1">대</span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground mb-1">주의</p>
              <p className="text-3xl font-bold text-mes-warning">{warning}
                <span className="text-sm font-normal text-muted-foreground ml-1">대</span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground mb-1">위험/오프라인</p>
              <p className="text-3xl font-bold text-mes-critical">{critical + offline}
                <span className="text-sm font-normal text-muted-foreground ml-1">대</span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground mb-1">평균 가동률</p>
              <p className="text-3xl font-bold">{avgUtil}
                <span className="text-sm font-normal text-muted-foreground ml-1">%</span>
              </p>
            </div>
          </>
        )}
      </div>

      {/* 설비 그리드 */}
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-sm font-medium text-muted-foreground mb-4">설비별 현황</p>
        {loadEquip ? (
          <div className="grid grid-cols-4 gap-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-28 rounded-lg bg-muted animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-3">
            {(equipment ?? []).map((eq) => {
              const utilization = eq.uptime ?? eq.utilization ?? 0
              const status = eq.status as StatusType
              return (
                <div
                  key={eq.equipment_id}
                  className={cn(
                    'rounded-lg border-2 p-3 flex flex-col gap-2 transition-shadow hover:shadow-md cursor-pointer',
                    STATUS_CARD[eq.status] ?? STATUS_CARD.stopped
                  )}
                >
                  <div className="flex items-start justify-between gap-1">
                    <p className="text-xs font-semibold leading-tight">{eq.equipment_name}</p>
                    <StatusBadge status={status} size="sm" showIcon />
                  </div>
                  {eq.line && (
                    <p className="text-[10px] text-muted-foreground">{eq.line}</p>
                  )}
                  <div>
                    <div className="flex justify-between text-[10px] mb-1">
                      <span className="text-muted-foreground">가동률</span>
                      <span className="font-bold">{utilization}%</span>
                    </div>
                    <ProgressBar value={utilization} status={status} size="sm" animate={false} showLabel={false} />
                  </div>
                  <p className="text-[10px] text-center font-medium">{STATUS_LABEL[eq.status] ?? eq.status}</p>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* 활성 알람 */}
      <div>
        <h2 className="text-sm font-semibold mb-2">
          활성 알람
          {alarms && alarms.length > 0 && (
            <span className="ml-2 text-xs font-normal text-muted-foreground">({alarms.length}건)</span>
          )}
        </h2>
        <DataTable
          columns={ALARM_COLUMNS as unknown as Column<Record<string, unknown>>[]}
          data={(alarms ?? []) as unknown as Record<string, unknown>[]}
          loading={loadAlarms}
          emptyMessage="활성 알람이 없습니다."
        />
      </div>
    </div>
  )
}
