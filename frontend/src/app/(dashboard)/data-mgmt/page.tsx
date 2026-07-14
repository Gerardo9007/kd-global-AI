'use client'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { ProgressBar } from '@/components/mes/display/ProgressBar'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { Button } from '@/components/ui/button'
import dataMgmtData from '@/mocks/data/data-mgmt.json'
import type { StatusType } from '@/types/mes'

export default function DataMgmtPage() {
  const d = dataMgmtData as Record<string, unknown>
  const stats = (d.stats ?? {}) as Record<string, unknown>
  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader title="데이터관리" subtitle="백업·복원 및 이카운트 ERP 연동 현황" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: '데이터 품질 점수', value: Number(stats.qualityScore ?? 94), status: 'normal' },
          { label: 'ERP 동기화율',    value: Number(stats.erpSyncRate ?? 87),   status: 'warning' },
          { label: '백업 완료율',     value: Number(stats.backupRate ?? 100),    status: 'normal' },
        ].map(item => (
          <div key={item.label} className="rounded-xl border border-border bg-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-muted-foreground">{item.label}</p>
              <StatusBadge status={item.status as StatusType} size="sm" />
            </div>
            <p className="text-3xl font-bold">{item.value}%</p>
            <ProgressBar value={item.value} status={item.status as StatusType} animate />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-sm">이카운트 ERP 연동</h3>
          <StatusBadge status="warning" label="부분 연동" />
        </div>
        <p className="text-sm text-muted-foreground">ERP API 스펙 확정 후 완전 연동 예정 (M2·M4·M7·M8 연동 항목 대기)</p>
        <Button variant="outline" size="sm">연동 설정</Button>
      </div>
    </div>
  )
}
