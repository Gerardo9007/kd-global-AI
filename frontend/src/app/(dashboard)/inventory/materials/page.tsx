'use client'

import { useState, useEffect, useMemo } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { StockLevelBar } from '@/components/mes/inventory/StockLevelBar'
import { inventoryApi } from '@/lib/api/endpoints/inventory'

interface MaterialRow {
  id: string
  code: string
  name: string
  category: string
  unit: string
  safety_stock: number
  current_stock: number
  stock_ratio: number
  location: string | null
}

const CATEGORY_OPTIONS = [
  { value: 'all', label: '전체 분류' },
  { value: '강판',  label: '강판' },
  { value: '환봉',  label: '환봉' },
  { value: '배관',  label: '배관' },
  { value: '소모품', label: '소모품' },
  { value: '볼트',  label: '볼트' },
]

const COLUMNS: Column<MaterialRow>[] = [
  { key: 'code',     header: '자재코드', width: '140px' },
  { key: 'name',     header: '자재명',   sortable: true },
  { key: 'category', header: '분류',     width: '80px' },
  {
    key: 'current_stock',
    header: '재고현황',
    width: '200px',
    render: (_, row) => (
      <StockLevelBar current={row.current_stock} safety={row.safety_stock} unit={row.unit} />
    ),
  },
  {
    key: 'stock_ratio',
    header: '충족률',
    width: '80px',
    sortable: true,
    render: v => {
      const ratio = Number(v)
      const color = ratio >= 1.5 ? 'text-green-600' : ratio >= 1.0 ? 'text-amber-600' : 'text-red-600'
      return <span className={`font-medium ${color}`}>{(ratio * 100).toFixed(0)}%</span>
    },
  },
  { key: 'location', header: '위치', render: v => v ? String(v) : '—' },
]

export default function InventoryMaterialsPage() {
  const [rows, setRows] = useState<MaterialRow[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [dangerOnly, setDangerOnly] = useState(false)

  useEffect(() => {
    inventoryApi.listMaterials().then(res => {
      setRows((res.data as { data: MaterialRow[] }).data ?? [])
    })
  }, [])

  const filtered = useMemo(() => {
    return rows.filter(r => {
      const q = searchQuery.toLowerCase()
      const matchSearch = !q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q)
      const matchCat = categoryFilter === 'all' || r.category === categoryFilter
      const matchDanger = !dangerOnly || r.stock_ratio < 1.0
      return matchSearch && matchCat && matchDanger
    })
  }, [rows, searchQuery, categoryFilter, dangerOnly])

  const dangerCount = rows.filter(r => r.stock_ratio < 1.0).length

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="원자재재고"
        subtitle={`전체 ${rows.length}종 · 안전재고 미달 ${dangerCount}종`}
      />

      <FilterBar
        onSearch={setSearchQuery}
        searchPlaceholder="자재코드·자재명 검색..."
        filters={[
          { key: 'category', label: '분류', placeholder: '전체 분류', options: CATEGORY_OPTIONS, onChange: setCategoryFilter },
        ]}
        actions={
          <label className="flex items-center gap-1.5 text-sm cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dangerOnly}
              onChange={e => setDangerOnly(e.target.checked)}
              className="rounded"
            />
            안전재고 미달만
          </label>
        }
      />

      <DataTable<MaterialRow>
        columns={COLUMNS}
        data={filtered}
        rowClassName={row => row.stock_ratio < 1.0 ? 'bg-red-50/50' : undefined}
        pagination={{ page: 1, pageSize: 20, total: filtered.length, onChange: () => {} }}
      />
    </div>
  )
}
