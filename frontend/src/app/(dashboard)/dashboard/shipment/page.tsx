'use client'

import { PageHeader } from '@/components/mes/layout/PageHeader'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { ProgressBar } from '@/components/mes/display/ProgressBar'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { useDashboardSummary, useShipmentSchedule } from '@/hooks/use-dashboard'
import type { StatusType } from '@/types/mes'
import type { ShipmentScheduleItem } from '@/lib/api/endpoints/dashboard'

type ShipmentRow = ShipmentScheduleItem & { progress: number; status: StatusType }

const SHIPMENT_COLUMNS: Column<ShipmentRow>[] = [
  {
    key: 'order', header: '수주번호', width: '150px',
    render: (v, row) => (
      <span className="font-mono text-xs">{String((row as ShipmentRow).order ?? (row as ShipmentRow).order_no ?? v ?? '—')}</span>
    ),
  },
  {
    key: 'customer', header: '고객사', width: '110px',
    render: (v, row) => String(v ?? (row as ShipmentRow).customer_name ?? '—'),
  },
  { key: 'item', header: '품목' },
  {
    key: 'dueDate', header: '납기일', width: '90px',
    render: (v, row) => String(v ?? (row as ShipmentRow).planned_date ?? '—'),
  },
  {
    key: 'status', header: '상태', width: '80px',
    render: (v) => <StatusBadge status={v as StatusType} size="sm" />,
  },
  {
    key: 'progress', header: '진행률', width: '180px',
    render: (v, row) => (
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <ProgressBar
            value={v as number}
            status={(row as ShipmentRow).status}
            size="sm"
            animate={false}
            showLabel={false}
          />
        </div>
        <span className="text-xs w-8 text-right shrink-0">{v as number}%</span>
      </div>
    ),
  },
]

export default function DashboardShipmentPage() {
  const { data: summary,  isLoading: loadSummary  } = useDashboardSummary()
  const { data: schedule, isLoading: loadSchedule } = useShipmentSchedule()

  const ship = summary?.shipment

  const rows: ShipmentRow[] = (schedule ?? []).map(item => ({
    ...item,
    progress: (item.progress ?? item.production_progress ?? 0) as number,
    status:   (item.status as StatusType) ?? 'normal',
  }))

  const total   = rows.length
  const onTime  = rows.filter(r => r.status === 'normal').length
  const delayed = rows.filter(r => r.status === 'critical' || r.status === 'warning').length
  const avgProg = total > 0
    ? Math.round(rows.reduce((s, r) => s + r.progress, 0) / total)
    : 0

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader title="출하현황" subtitle="납기 및 출하 진행 현황" />

      {/* 요약 카드 */}
      <div className="grid grid-cols-4 gap-4">
        {loadSummary || loadSchedule ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-xl border bg-card p-5 h-24 animate-pulse bg-muted" />
          ))
        ) : (
          <>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground mb-1">총 출하 예정</p>
              <p className="text-3xl font-bold">
                {total}
                <span className="text-sm font-normal text-muted-foreground ml-1">건</span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground mb-1">정상</p>
              <p className="text-3xl font-bold text-mes-normal">
                {onTime}
                <span className="text-sm font-normal text-muted-foreground ml-1">건</span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground mb-1">지연/위험</p>
              <div className="flex items-center gap-2">
                <p className="text-3xl font-bold text-mes-critical">
                  {delayed}
                  <span className="text-sm font-normal text-muted-foreground ml-1">건</span>
                </p>
                {delayed > 0 && <StatusBadge status="critical" size="sm" />}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground mb-1">평균 진행률</p>
              <p className="text-3xl font-bold">
                {avgProg}
                <span className="text-sm font-normal text-muted-foreground ml-1">%</span>
              </p>
              {ship?.trend && (
                <p className="text-xs text-muted-foreground mt-1">전일 대비 {ship.trend}</p>
              )}
            </div>
          </>
        )}
      </div>

      {/* 출하 일정 테이블 */}
      <div>
        <h2 className="text-sm font-semibold mb-2">출하 일정 상세</h2>
        <DataTable
          columns={SHIPMENT_COLUMNS as unknown as Column<Record<string, unknown>>[]}
          data={rows as unknown as Record<string, unknown>[]}
          loading={loadSchedule}
          emptyMessage="출하 예정 데이터가 없습니다."
        />
      </div>
    </div>
  )
}
