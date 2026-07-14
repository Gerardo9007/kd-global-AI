'use client'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { ProgressBar } from '@/components/mes/display/ProgressBar'
import { Button } from '@/components/ui/button'
import { getArray, str, num } from '@/lib/mock-data'
import shipmentData from '@/mocks/data/shipment.json'
import type { StatusType } from '@/types/mes'

const rows = getArray(shipmentData, 'shipments').map(s => ({
  order:    str(s.order ?? s.orderNo),
  customer: str(s.customer),
  item:     str(s.item),
  dueDate:  str(s.dueDate ?? s.due_date),
  status:   str(s.status, 'normal'),
  progress: num(s.progress),
}))

const COLUMNS: Column[] = [
  { key: 'order',    header: '수주번호', width: '130px' },
  { key: 'customer', header: '고객사',   sortable: true },
  { key: 'item',     header: '품목' },
  { key: 'dueDate',  header: '납기일',   width: '90px', sortable: true },
  { key: 'status',   header: '상태',     width: '80px', render: (v) => <StatusBadge status={v as StatusType} size="sm" /> },
  { key: 'progress', header: '진행률', render: (v, r) => <ProgressBar value={v as number} status={(r as Record<string, unknown>).status as StatusType} animate={false} /> },
]

export default function ShipmentPage() {
  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader title="출하물류관리" subtitle="출하 현황 및 품질 게이트 관리" actions={<Button size="sm">+ 출하 등록</Button>} />
      <FilterBar onSearch={() => {}} searchPlaceholder="수주번호·고객사 검색..." />
      <DataTable columns={COLUMNS} data={rows} pagination={{ page: 1, pageSize: 10, total: rows.length, onChange: () => {} }} />
    </div>
  )
}
