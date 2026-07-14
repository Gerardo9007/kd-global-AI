'use client'

import { useState, useEffect } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { DeliveryTracker } from '@/components/mes/m4/DeliveryTracker'
import { Button } from '@/components/ui/button'
import { shipmentApi } from '@/lib/api/endpoints/m4'
import { cn } from '@/lib/utils'
import type { StatusType } from '@/types/mes'

interface ShipmentRow {
  id: string
  shipment_no: string
  customer_name: string
  planned_date: string
  status: string
  carrier: string | null
  tracking_no: string | null
  destination: string
}

interface TrackingEvent {
  stage: string
  label: string
  location: string
  occurred_at: string
  note?: string | null
}

interface TrackingData {
  shipment_id: string
  events: TrackingEvent[]
  current_location: string | null
  estimated_arrival: string | null
}

const STATUS_TYPE_MAP: Record<string, StatusType> = {
  dispatched: 'warning',
  in_transit: 'info',
}

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: '전체' },
  { value: 'dispatched', label: '출하 완료' },
  { value: 'in_transit', label: '운송 중' },
]

export default function TrackingPage() {
  const [shipments, setShipments] = useState<ShipmentRow[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [trackingData, setTrackingData] = useState<TrackingData | null>(null)
  const [statusFilter, setStatusFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    async function loadShipments() {
      const res = await shipmentApi.list({ page_size: 100 })
      const items = ((res.data as { items: ShipmentRow[] }).items ?? [])
      setShipments(items.filter(s => s.status === 'dispatched' || s.status === 'in_transit'))
    }
    loadShipments()
  }, [])

  useEffect(() => {
    if (!selectedId) { setTrackingData(null); return }
    shipmentApi.getTracking(selectedId).then(res => {
      setTrackingData(res.data as TrackingData)
    })
  }, [selectedId])

  const filtered = shipments.filter(s => {
    const q = searchQuery.toLowerCase()
    const matchSearch = !q || s.shipment_no.toLowerCase().includes(q) || s.customer_name.toLowerCase().includes(q)
    const matchStatus = statusFilter === 'all' || s.status === statusFilter
    return matchSearch && matchStatus
  })

  const selectedShipment = shipments.find(s => s.id === selectedId)

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="배송 추적"
        subtitle="출하 완료 및 운송 중인 건의 실시간 배송 현황"
      />

      <FilterBar
        onSearch={setSearchQuery}
        searchPlaceholder="출하번호·고객사 검색..."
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

      <div className={cn(
        'grid gap-4',
        selectedId ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
      )}>
        <div className={cn('space-y-3', selectedId && 'lg:max-h-[600px] lg:overflow-y-auto')}>
          {filtered.length === 0 && (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              운송 중인 출하 건이 없습니다.
            </div>
          )}
          {filtered.map(s => (
            <div
              key={s.id}
              className={cn(
                'rounded-xl border bg-card p-4 cursor-pointer transition-shadow hover:shadow-md',
                selectedId === s.id ? 'border-blue-400 shadow-md' : 'border-border'
              )}
              onClick={() => setSelectedId(s.id === selectedId ? null : s.id)}
            >
              <div className="flex items-start justify-between mb-2">
                <span className="text-sm font-semibold font-mono">{s.shipment_no}</span>
                <StatusBadge
                  status={STATUS_TYPE_MAP[s.status] ?? 'pending'}
                  label={s.status === 'in_transit' ? '운송 중' : '출하 완료'}
                  size="sm"
                />
              </div>
              <p className="text-sm font-medium mb-2">{s.customer_name}</p>
              <div className="text-xs text-muted-foreground space-y-0.5">
                <p>계획일: {s.planned_date}</p>
                {s.carrier && <p>운송사: {s.carrier}</p>}
                {s.tracking_no && <p>운송장: {s.tracking_no}</p>}
                <p className="truncate">배송지: {s.destination}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="mt-3 h-7 text-xs w-full"
                onClick={e => { e.stopPropagation(); setSelectedId(s.id === selectedId ? null : s.id) }}
              >
                {selectedId === s.id ? '추적 닫기' : '추적 상세'}
              </Button>
            </div>
          ))}
        </div>

        {selectedId && trackingData && selectedShipment && (
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="mb-4">
              <p className="text-sm font-semibold">{selectedShipment.shipment_no} 배송 추적</p>
              <p className="text-xs text-muted-foreground">
                {selectedShipment.customer_name} · {selectedShipment.destination}
              </p>
              {trackingData.current_location && (
                <p className="text-xs text-blue-600 mt-1">현재 위치: {trackingData.current_location}</p>
              )}
            </div>
            <DeliveryTracker
              events={trackingData.events}
              shipmentStatus={selectedShipment.status}
            />
          </div>
        )}
      </div>
    </div>
  )
}
