'use client'

import { useState } from 'react'
import {
  useDashboardSummary, useProductionChart, useEquipment,
  useQualityTrend, useShipmentSchedule, useAlarms, useAckAlarm,
} from '@/hooks/use-dashboard'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { AlertBanner } from '@/components/mes/feedback/AlertBanner'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { SegmentControl } from '@/components/mes/input/SegmentControl'
import { BarChart } from '@/components/mes/data/BarChart'
import { LineChart } from '@/components/mes/data/LineChart'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { ProgressBar } from '@/components/mes/display/ProgressBar'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { StatusType } from '@/types/mes'
import type { ShipmentItem } from '@/lib/api/endpoints/dashboard'

const PERIOD_OPTIONS = [
  { value: 'today', label: '오늘' },
  { value: 'week',  label: '주' },
  { value: 'month', label: '월' },
]

const EQUIP_STATUS_STYLE: Record<string, string> = {
  normal:   'border-mes-normal bg-mes-normal/5',
  warning:  'border-mes-warning bg-mes-warning/5',
  critical: 'border-mes-critical bg-mes-critical/5 animate-pulse-alarm',
  stopped:  'border-border bg-muted',
}

const SHIPMENT_COLUMNS: Column<ShipmentItem>[] = [
  { key: 'order',    header: '수주번호',   width: '140px' },
  { key: 'customer', header: '고객사',     width: '100px' },
  { key: 'item',     header: '품목',       sortable: true },
  { key: 'dueDate',  header: '납기일',     width: '80px', sortable: true },
  {
    key: 'status', header: '상태',  width: '80px',
    render: (v) => <StatusBadge status={v as StatusType} size="sm" />,
  },
  {
    key: 'progress', header: '진행률', width: '160px',
    render: (v, row) => <ProgressBar value={v as number} status={row.status as StatusType} animate={false} />,
  },
]

export default function DashboardPage() {
  const [period, setPeriod] = useState<'today' | 'week' | 'month'>('today')

  const { data: summary,    isLoading: loadSummary }    = useDashboardSummary()
  const { data: production, isLoading: loadProduction } = useProductionChart(period)
  const { data: equipment,  isLoading: loadEquipment }  = useEquipment()
  const { data: quality,    isLoading: loadQuality }    = useQualityTrend()
  const { data: shipment,   isLoading: loadShipment }   = useShipmentSchedule()
  const { data: alarms,     isLoading: loadAlarms }     = useAlarms()
  const ackAlarm = useAckAlarm()

  const criticalAlarms = alarms?.filter(a => a.type === 'critical' && !a.acked) ?? []

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      {/* 페이지 헤더 */}
      <PageHeader
        title="AI 대시보드"
        subtitle={summary ? `${summary.asOf} 기준` : '데이터 로드 중...'}
        meta={
          <span className="text-xs text-muted-foreground flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-mes-normal animate-pulse" />
            30초 자동 갱신
          </span>
        }
        actions={
          <SegmentControl
            options={PERIOD_OPTIONS}
            value={period}
            onChange={(v) => setPeriod(v as 'today' | 'week' | 'month')}
          />
        }
      />

      {/* critical 알람 배너 (BR-4: 강제 노출) */}
      {criticalAlarms.map(alarm => (
        <AlertBanner
          key={alarm.id}
          message={`[${alarm.equipment}] ${alarm.message}`}
          detail={alarm.lot ? `LOT: ${alarm.lot}` : undefined}
          timestamp={alarm.time}
          actions={[{
            label: '확인',
            onClick: () => ackAlarm.mutate(alarm.id),
          }]}
        />
      ))}

      {/* 4대 요약 카드 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {loadSummary ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-lg border bg-card p-5 h-28 animate-pulse bg-muted" />
          ))
        ) : summary ? (
          <>
            <SummaryCard
              title={summary.production.label} status={summary.production.status as StatusType}
              value={summary.production.value} unit={summary.production.unit}
              delta={{ value: Number(summary.production.trend?.replace('+','') ?? 0), label: '전일 대비' }}
              icon="🏭"
            />
            <SummaryCard
              title={summary.quality.label} status={summary.quality.status as StatusType}
              value={summary.quality.value} unit={summary.quality.unit}
              delta={{ value: Number(summary.quality.trend?.replace('+','') ?? 0), label: '전일 대비' }}
              icon="🔬"
            />
            <SummaryCard
              title={summary.equipment.label} status={summary.equipment.status as StatusType}
              value={summary.equipment.value} unit={summary.equipment.unit}
              delta={{ value: summary.equipment.alarms ?? 0, label: '위험알람' }}
              icon="⚙️"
            />
            <SummaryCard
              title={summary.shipment.label} status={summary.shipment.status as StatusType}
              value={summary.shipment.value} unit={summary.shipment.unit}
              delta={{ value: -(summary.shipment.delayed ?? 0), label: '지연' }}
              icon="🚚"
            />
          </>
        ) : null}
      </div>

      {/* 차트 2×2 그리드 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 공정별 생산량 */}
        {loadProduction ? (
          <div className="rounded-xl border bg-card p-4 h-52 animate-pulse bg-muted" />
        ) : (
          <BarChart
            data={production?.map(d => ({ label: d.label, value: d.value })) ?? []}
            title="공정별 생산량"
            unit="건"
            height={180}
          />
        )}

        {/* 설비 현황판 */}
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-sm font-medium text-muted-foreground mb-3">설비 현황</p>
          {loadEquipment ? (
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-20 rounded-lg bg-muted animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {equipment?.map((eq) => (
                <div
                  key={eq.name}
                  className={cn(
                    'flex flex-col items-center gap-1 p-2 rounded-lg border text-center cursor-pointer hover:shadow-md transition-shadow',
                    EQUIP_STATUS_STYLE[eq.status] ?? EQUIP_STATUS_STYLE.stopped
                  )}
                >
                  <StatusBadge status={eq.status as StatusType} showIcon size="sm" label={eq.status === 'normal' ? '정상' : eq.status === 'warning' ? '주의' : eq.status === 'critical' ? '위험' : '정지'} />
                  <p className="text-[10px] font-medium leading-tight">{eq.name}</p>
                  <p className="text-[10px] text-muted-foreground">{eq.line}</p>
                  <p className="text-xs font-bold">{eq.uptime}%</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 불량률 트렌드 */}
        {loadQuality ? (
          <div className="rounded-xl border bg-card p-4 h-52 animate-pulse bg-muted" />
        ) : (
          <LineChart
            data={quality?.trend ?? []}
            threshold={quality?.threshold}
            unit="%"
            title="불량률 트렌드"
            height={180}
            color="var(--color-mes-warning)"
          />
        )}

        {/* 출하 일정 */}
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-sm font-medium text-muted-foreground mb-3">출하 예정</p>
          {loadShipment ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-10 rounded bg-muted animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {shipment?.map((s) => (
                <div key={s.order} className="flex items-center gap-3 text-sm">
                  <StatusBadge status={s.status as StatusType} size="sm" />
                  <span className="flex-1 min-w-0 truncate font-medium">{s.customer} · {s.item}</span>
                  <span className="text-xs text-muted-foreground shrink-0">{s.dueDate}</span>
                  <div className="w-20 shrink-0">
                    <ProgressBar value={s.progress} status={s.status as StatusType} size="sm" animate={false} showLabel={false} />
                  </div>
                  <span className="text-xs w-8 text-right shrink-0">{s.progress}%</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 활성 알람 테이블 */}
      <div>
        <h2 className="text-sm font-semibold mb-2">활성 알람</h2>
        <DataTable
          columns={[
            { key: 'type',      header: '등급',     width: '70px',  render: (v) => <StatusBadge status={v === 'critical' ? 'critical' : 'warning'} size="sm" /> },
            { key: 'equipment', header: '설비',     width: '120px', sortable: true },
            { key: 'lot',       header: 'LOT',      width: '160px', render: (v) => v ? String(v) : '—' },
            { key: 'message',   header: '내용' },
            { key: 'time',      header: '발생시간', width: '80px' },
            {
              key: 'acked', header: '처리', width: '70px',
              render: (v, row) => v ? (
                <span className="text-xs text-muted-foreground">확인됨</span>
              ) : (
                <Button
                  size="sm" variant="outline" className="h-6 text-xs"
                  onClick={() => ackAlarm.mutate((row as { id: number }).id)}
                  disabled={ackAlarm.isPending}
                >
                  확인
                </Button>
              ),
            },
          ]}
          data={(alarms ?? []) as unknown as Record<string, unknown>[]}
          loading={loadAlarms}
          emptyMessage="활성 알람이 없습니다."
        />
      </div>
    </div>
  )
}
