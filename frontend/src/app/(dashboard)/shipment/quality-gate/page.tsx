'use client'

import { useState, useEffect } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { QualityGateForm } from '@/components/mes/m4/QualityGateForm'
import { Button } from '@/components/ui/button'
import { shipmentApi } from '@/lib/api/endpoints/m4'
import type { StatusType } from '@/types/mes'

interface ShipmentRow {
  id: string
  shipment_no: string
  customer_name: string
  planned_date: string
  item_count: number
  status: string
}

interface QualityCheckItem {
  id: string
  check_type: string
  item_name: string
  standard?: string | null
  result: string
  inspector_name?: string | null
  checked_at?: string | null
  note?: string | null
}

const STATUS_TYPE_MAP: Record<string, StatusType> = {
  quality_pending: 'info',
  quality_pass: 'approved',
}

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: '전체' },
  { value: 'quality_pending', label: '품질 검사 대기' },
  { value: 'quality_pass', label: '품질 통과' },
]

export default function QualityGatePage() {
  const [rows, setRows] = useState<ShipmentRow[]>([])
  const [checks, setChecks] = useState<QualityCheckItem[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [isDispatching, setIsDispatching] = useState(false)

  async function loadShipments() {
    const res = await shipmentApi.list({ page_size: 100 })
    const items = ((res.data as { items: ShipmentRow[] }).items ?? [])
    setRows(items.filter(s => s.status === 'quality_pending' || s.status === 'quality_pass'))
  }

  async function loadChecks(id: string) {
    const res = await shipmentApi.getQuality(id)
    setChecks((res.data as QualityCheckItem[]) ?? [])
  }

  useEffect(() => { loadShipments() }, [])

  useEffect(() => {
    if (selectedId) loadChecks(selectedId)
    else setChecks([])
  }, [selectedId])

  const filtered = rows.filter(r => {
    const q = searchQuery.toLowerCase()
    const matchSearch = !q || r.shipment_no.toLowerCase().includes(q)
    const matchStatus = statusFilter === 'all' || r.status === statusFilter
    return matchSearch && matchStatus
  })

  async function handleUpdate(checkId: string, result: 'pass' | 'fail', note?: string) {
    if (!selectedId) return
    const check = checks.find(c => c.id === checkId)
    if (!check) return
    await shipmentApi.submitQuality(selectedId, {
      check_type: check.check_type,
      item_name: check.item_name,
      result,
      note,
    })
    await loadChecks(selectedId)
  }

  async function handleDispatch() {
    if (!selectedId) return
    setIsDispatching(true)
    try {
      await shipmentApi.dispatch(selectedId)
      await loadShipments()
      setSelectedId(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '출하 실행 중 오류가 발생했습니다.'
      alert(msg)
    } finally {
      setIsDispatching(false)
    }
  }

  const columns: Column<ShipmentRow>[] = [
    {
      key: 'shipment_no', header: '출하번호', width: '160px',
      render: v => <span className="font-mono text-sm">{String(v)}</span>,
    },
    { key: 'customer_name', header: '고객사', sortable: true },
    { key: 'planned_date', header: '계획출하일', width: '110px' },
    { key: 'item_count', header: '품목수', width: '80px', render: v => `${v}건` },
    {
      key: 'status', header: '검사상태', width: '130px',
      render: v => {
        const s = String(v)
        return <StatusBadge status={STATUS_TYPE_MAP[s] ?? 'pending'} label={s} size="sm" />
      },
    },
    {
      key: 'id', header: '검사', width: '90px',
      render: (_v, row) => (
        <Button
          size="sm"
          variant={selectedId === row.id ? 'default' : 'outline'}
          className="h-7 text-xs"
          onClick={() => setSelectedId(selectedId === row.id ? null : row.id)}
        >
          {selectedId === row.id ? '닫기' : '검사하기'}
        </Button>
      ),
    },
  ]

  const selectedShipment = rows.find(r => r.id === selectedId)

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="출하 전 품질 게이트"
        subtitle="출하 전 필수 품질 검사 항목 확인 및 게이트 통과 판정"
      />

      <FilterBar
        onSearch={setSearchQuery}
        searchPlaceholder="출하번호 검색..."
        filters={[
          {
            key: 'status',
            label: '상태',
            placeholder: '전체',
            options: STATUS_FILTER_OPTIONS,
            onChange: setStatusFilter,
          },
        ]}
      />

      <DataTable<ShipmentRow>
        columns={columns}
        data={filtered}
        pagination={{ page: 1, pageSize: 20, total: filtered.length, onChange: () => {} }}
      />

      {selectedId && selectedShipment && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-4">
            <p className="text-sm font-semibold">{selectedShipment.shipment_no} 품질 게이트</p>
            <p className="text-xs text-muted-foreground">
              {selectedShipment.customer_name} · 계획출하일 {selectedShipment.planned_date}
            </p>
          </div>
          <QualityGateForm
            shipmentId={selectedId}
            checks={checks}
            onUpdate={handleUpdate}
            onDispatch={handleDispatch}
            isDispatching={isDispatching}
          />
        </div>
      )}
    </div>
  )
}
