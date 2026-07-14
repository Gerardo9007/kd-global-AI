'use client'

import { useState, useEffect, useMemo } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { Button } from '@/components/ui/button'
import { LotBadge } from '@/components/mes/inventory/LotBadge'
import { ReceivingForm } from '@/components/mes/inventory/ReceivingForm'
import { inventoryApi } from '@/lib/api/endpoints/inventory'
import inventoryData from '@/mocks/data/inventory.json'

interface ReceiptRow {
  id: string
  lot_id: string
  material_code: string
  material_name: string
  supplier_name: string
  quantity: number
  unit: string
  spec: string | null
  status: string
  insp_result: string | null
  received_at: string
}

const SUPPLIER_OPTIONS = [
  { value: 'all', label: '전체 공급처' },
  ...inventoryData.suppliers.map(s => ({ value: s.id, label: s.name })),
]

const STATUS_OPTIONS = [
  { value: 'all', label: '전체 상태' },
  { value: 'pass', label: '합격' },
  { value: 'fail', label: '불합격' },
  { value: 'conditional', label: '조건부합격' },
  { value: 'inspecting', label: '검사중' },
  { value: 'pending', label: '대기' },
]

const COLUMNS: Column<ReceiptRow>[] = [
  {
    key: 'lot_id',
    header: 'LOT 번호',
    width: '200px',
    render: (v, row) => <LotBadge lot={String(v)} status={row.insp_result ?? row.status} />,
  },
  { key: 'material_name', header: '자재명', sortable: true },
  { key: 'material_code', header: '자재코드', width: '130px' },
  { key: 'supplier_name', header: '공급처', sortable: true },
  {
    key: 'quantity',
    header: '수량',
    width: '90px',
    render: (v, row) => `${v} ${row.unit}`,
  },
  { key: 'spec', header: '규격', render: v => v ? String(v) : '—' },
  {
    key: 'received_at',
    header: '입고일시',
    width: '150px',
    sortable: true,
    render: v => {
      try { return new Date(String(v)).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) }
      catch { return String(v) }
    },
  },
]

export default function InventoryReceivingPage() {
  const [rows, setRows] = useState<ReceiptRow[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [supplierFilter, setSupplierFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [formOpen, setFormOpen] = useState(false)
  const [loading, setLoading] = useState(true)

  async function loadReceipts() {
    setLoading(true)
    try {
      const res = await inventoryApi.listReceipts({ page_size: 50 })
      setRows((res.data as { data: ReceiptRow[] }).data ?? [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadReceipts() }, [])

  const filtered = useMemo(() => {
    return rows.filter(r => {
      const q = searchQuery.toLowerCase()
      const matchSearch = !q || r.lot_id.toLowerCase().includes(q) ||
        r.material_name.toLowerCase().includes(q) || r.supplier_name.toLowerCase().includes(q)
      const matchSupplier = supplierFilter === 'all' ||
        inventoryData.suppliers.find(s => s.id === supplierFilter)?.name === r.supplier_name
      const matchStatus = statusFilter === 'all' || r.status === statusFilter || r.insp_result === statusFilter
      return matchSearch && matchSupplier && matchStatus
    })
  }, [rows, searchQuery, supplierFilter, statusFilter])

  const summary = inventoryData.summary

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="입고현황"
        subtitle="원자재·부품 입고 처리 현황"
        actions={<Button size="sm" onClick={() => setFormOpen(true)}>+ 입고 등록</Button>}
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard title="오늘 입고건수" value={summary.todayInbound.value} unit={summary.todayInbound.unit} status="normal" />
        <SummaryCard title="총 재고품목"   value={summary.totalStock.value}   unit={summary.totalStock.unit}   status="normal" />
        <SummaryCard title="안전재고 미달" value={summary.dangerStock.value}   unit={summary.dangerStock.unit}  status="critical" />
        <SummaryCard title="불합격 대기"   value={summary.defectStock.value}   unit={summary.defectStock.unit}  status="warning" />
      </div>

      <FilterBar
        onSearch={setSearchQuery}
        searchPlaceholder="LOT번호·자재명·공급처 검색..."
        filters={[
          { key: 'supplier', label: '공급처', placeholder: '전체 공급처', options: SUPPLIER_OPTIONS, onChange: setSupplierFilter },
          { key: 'status',   label: '상태',   placeholder: '전체 상태',   options: STATUS_OPTIONS,   onChange: setStatusFilter },
        ]}
      />

      <DataTable<ReceiptRow>
        columns={COLUMNS}
        data={filtered}
        pagination={{ page: 1, pageSize: 20, total: filtered.length, onChange: () => {} }}
      />

      <ReceivingForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        materials={inventoryData.materials.map(m => ({ id: m.id, code: m.code, name: m.name, unit: m.unit }))}
        suppliers={inventoryData.suppliers.filter(s => s.status === 'active').map(s => ({ id: s.id, code: s.code, name: s.name }))}
        onSave={async (data) => {
          await inventoryApi.createReceipt(data)
          await loadReceipts()
        }}
      />
    </div>
  )
}
