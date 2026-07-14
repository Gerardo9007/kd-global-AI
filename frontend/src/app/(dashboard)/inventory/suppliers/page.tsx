'use client'

import { useState, useEffect } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { SupplierScoreCard } from '@/components/mes/inventory/SupplierScoreCard'
import { LotBadge } from '@/components/mes/inventory/LotBadge'
import { inventoryApi } from '@/lib/api/endpoints/inventory'

interface SupplierRow {
  id: string
  code: string
  name: string
  contact: string | null
  score: number
  status: string
}

interface ReceiptRow {
  id: string
  lot_id: string
  material_name: string
  quantity: number
  unit: string
  status: string
  insp_result: string | null
  received_at: string
}

const RECEIPT_COLS: Column<ReceiptRow>[] = [
  {
    key: 'lot_id',
    header: 'LOT 번호',
    width: '190px',
    render: (v, row) => <LotBadge lot={String(v)} status={row.insp_result ?? row.status} />,
  },
  { key: 'material_name', header: '자재명' },
  { key: 'quantity', header: '수량', width: '90px', render: (v, row) => `${v} ${row.unit}` },
  {
    key: 'received_at',
    header: '입고일',
    width: '130px',
    render: v => {
      try { return new Date(String(v)).toLocaleDateString('ko-KR') }
      catch { return String(v) }
    },
  },
]

export default function InventorySuppliersPage() {
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([])
  const [selected, setSelected] = useState<SupplierRow | null>(null)
  const [recentReceipts, setRecentReceipts] = useState<ReceiptRow[]>([])

  useEffect(() => {
    inventoryApi.listSuppliers().then(res => {
      const data = (res.data as { data: SupplierRow[] }).data ?? []
      setSuppliers(data)
      if (data.length > 0) handleSelect(data[0])
    })
  }, [])

  async function handleSelect(sup: SupplierRow) {
    setSelected(sup)
    const res = await inventoryApi.getSupplier(sup.id)
    const detail = (res.data as { data: { recent_receipts: ReceiptRow[] } }).data
    setRecentReceipts(detail.recent_receipts ?? [])
  }

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="공급처관리"
        subtitle={`등록 공급처 ${suppliers.length}곳`}
      />

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {suppliers.map(sup => (
          <SupplierScoreCard
            key={sup.id}
            supplier={sup}
            selected={selected?.id === sup.id}
            onClick={() => handleSelect(sup)}
          />
        ))}
      </div>

      {selected && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-muted-foreground">
            {selected.name} — 최근 납품 이력
          </h3>
          <DataTable<ReceiptRow>
            columns={RECEIPT_COLS}
            data={recentReceipts}
            pagination={{ page: 1, pageSize: 10, total: recentReceipts.length, onChange: () => {} }}
          />
        </div>
      )}
    </div>
  )
}
