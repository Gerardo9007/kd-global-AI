'use client'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { Button } from '@/components/ui/button'
import { getArray, str, num } from '@/lib/mock-data'
import inventoryData from '@/mocks/data/inventory.json'
import type { StatusType } from '@/types/mes'

type Row = { itemCode: string; itemName: string; qty: number; unit: string; status: string; location: string; updatedAt: string }

const rows: Row[] = getArray(inventoryData, 'stocks').map((s) => ({
  itemCode:  str(s.itemCode  ?? s.id),
  itemName:  str(s.itemName  ?? s.name),
  qty:       num(s.qty       ?? s.stock),
  unit:      str(s.unit,  'EA'),
  status:    str(s.status, 'normal'),
  location:  str(s.location  ?? s.warehouse),
  updatedAt: str(s.updatedAt ?? s.updated_at),
}))

const COLUMNS: Column[] = [
  { key: 'itemCode',  header: '품목코드', width: '130px' },
  { key: 'itemName',  header: '품목명',   sortable: true },
  { key: 'qty',       header: '재고수량', width: '90px', render: (v, r) => `${v} ${(r as Row).unit}` },
  { key: 'status',    header: '상태',     width: '80px', render: (v) => <StatusBadge status={v as StatusType} size="sm" /> },
  { key: 'location',  header: '보관위치' },
  { key: 'updatedAt', header: '최종갱신', sortable: true },
]

export default function InventoryPage() {
  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader title="입고재고관리" subtitle="원자재·부품 입고 및 재고 현황" actions={<Button size="sm">+ 입고 등록</Button>} />
      <FilterBar onSearch={() => {}} searchPlaceholder="품목코드·품목명 검색..."
        filters={[{ key: 'status', label: '상태', placeholder: '전체 상태',
          options: [{ value: 'normal', label: '정상' }, { value: 'warning', label: '부족' }, { value: 'critical', label: '위험' }],
          onChange: () => {} }]}
      />
      <DataTable columns={COLUMNS} data={rows as unknown as Record<string, unknown>[]}
        pagination={{ page: 1, pageSize: 10, total: rows.length, onChange: () => {} }} />
    </div>
  )
}
