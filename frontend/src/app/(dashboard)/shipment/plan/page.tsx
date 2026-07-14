'use client'

import { useState, useEffect, useMemo } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { Button } from '@/components/ui/button'
import { ShipmentForm } from '@/components/mes/m4/ShipmentForm'
import { shipmentApi } from '@/lib/api/endpoints/m4'
import type { StatusType } from '@/types/mes'

interface ShipmentRow {
  id: string
  shipment_no: string
  customer_name: string
  item_count: number
  planned_date: string
  actual_date: string | null
  status: string
  is_on_time: boolean | null
  carrier: string | null
  destination: string
  note: string | null
}

interface SummaryData {
  today_planned: number
  delayed_count: number
  in_transit_count: number
  monthly_on_time_rate: number
}

const STATUS_TYPE_MAP: Record<string, StatusType> = {
  planned: 'pending', quality_pending: 'info', quality_pass: 'approved',
  dispatched: 'warning', in_transit: 'info', delivered: 'approved', cancelled: 'critical',
}
const STATUS_LABEL_MAP: Record<string, string> = {
  planned: '출하계획', quality_pending: '품질검사대기', quality_pass: '품질통과',
  dispatched: '출하완료', in_transit: '운송중', delivered: '납품완료', cancelled: '취소',
}

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: '전체 상태' },
  { value: 'planned', label: '출하 계획' },
  { value: 'quality_pending', label: '품질 검사 대기' },
  { value: 'quality_pass', label: '품질 통과' },
  { value: 'dispatched', label: '출하 완료' },
  { value: 'in_transit', label: '운송 중' },
  { value: 'delivered', label: '납품 완료' },
]

const COLUMNS: Column<ShipmentRow>[] = [
  { key: 'shipment_no', header: '출하번호', width: '160px',
    render: v => <span className="font-mono text-sm">{String(v)}</span> },
  { key: 'customer_name', header: '고객사', sortable: true },
  { key: 'item_count', header: '품목수', width: '80px', render: v => `${v}건` },
  { key: 'planned_date', header: '계획일', width: '110px', sortable: true },
  { key: 'actual_date', header: '실제출하일', width: '110px', render: v => v ? String(v) : '—' },
  { key: 'status', header: '상태', width: '130px',
    render: v => {
      const s = String(v)
      return <StatusBadge status={STATUS_TYPE_MAP[s] ?? 'pending'} label={STATUS_LABEL_MAP[s] ?? s} size="sm" />
    }
  },
  { key: 'is_on_time', header: '납기준수', width: '90px',
    render: v => v === true
      ? <span className="text-green-600 font-semibold text-sm">✓ 준수</span>
      : v === false
        ? <span className="text-red-500 font-semibold text-sm">✗ 지연</span>
        : <span className="text-muted-foreground text-sm">—</span>
  },
]

export default function ShipmentPlanPage() {
  const [rows, setRows] = useState<ShipmentRow[]>([])
  const [summary, setSummary] = useState<SummaryData | null>(null)
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [selectedShipment, setSelectedShipment] = useState<ShipmentRow | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  async function loadData() {
    setLoading(true)
    try {
      const [listRes, summaryRes] = await Promise.all([
        shipmentApi.list({ page_size: 50 }),
        shipmentApi.getSummary(),
      ])
      const listData = listRes.data as { items: ShipmentRow[] }
      const summaryData = summaryRes.data as SummaryData
      setRows(listData.items ?? [])
      setSummary(summaryData)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadData() }, [])

  const filtered = useMemo(() => {
    return rows.filter(r => {
      const q = searchQuery.toLowerCase()
      const matchSearch = !q ||
        r.shipment_no.toLowerCase().includes(q) ||
        r.customer_name.toLowerCase().includes(q)
      const matchStatus = statusFilter === 'all' || r.status === statusFilter
      return matchSearch && matchStatus
    })
  }, [rows, searchQuery, statusFilter])

  const columnsWithAction: Column<ShipmentRow>[] = [
    ...COLUMNS,
    {
      key: 'id',
      header: '액션',
      width: '80px',
      render: (_v, row) => (
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => { setSelectedShipment(row); setFormOpen(true) }}
        >
          상세
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="출하 계획"
        subtitle="납기별 출하 계획 수립 및 조회"
        actions={
          <Button size="sm" onClick={() => { setSelectedShipment(null); setFormOpen(true) }}>
            + 출하 등록
          </Button>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard title="오늘 출하 예정" value={summary?.today_planned ?? '—'} unit="건" status="normal" />
        <SummaryCard title="지연 건수" value={summary?.delayed_count ?? '—'} unit="건" status="critical" />
        <SummaryCard title="운송 중" value={summary?.in_transit_count ?? '—'} unit="건" status="info" />
        <SummaryCard title="이번 달 납기준수율" value={summary?.monthly_on_time_rate ?? '—'} unit="%" status={
          (summary?.monthly_on_time_rate ?? 0) >= 95 ? 'approved' :
          (summary?.monthly_on_time_rate ?? 0) >= 80 ? 'warning' : 'critical'
        } />
      </div>

      <FilterBar
        onSearch={setSearchQuery}
        searchPlaceholder="출하번호·고객사 검색..."
        filters={[
          {
            key: 'status',
            label: '상태',
            placeholder: '전체 상태',
            options: STATUS_FILTER_OPTIONS,
            onChange: setStatusFilter,
          },
        ]}
      />

      <DataTable<ShipmentRow>
        columns={columnsWithAction}
        data={filtered}
        pagination={{ page: 1, pageSize: 20, total: filtered.length, onChange: () => {} }}
      />

      <ShipmentForm
        open={formOpen}
        onClose={() => { setFormOpen(false); setSelectedShipment(null) }}
        mode={selectedShipment ? 'edit' : 'create'}
        initialData={selectedShipment ?? undefined}
        onSave={async (data) => {
          if (selectedShipment) {
            await shipmentApi.update(selectedShipment.id, data)
          } else {
            await shipmentApi.create({ ...data, customer_id: data.customer_id })
          }
          await loadData()
        }}
      />
    </div>
  )
}
