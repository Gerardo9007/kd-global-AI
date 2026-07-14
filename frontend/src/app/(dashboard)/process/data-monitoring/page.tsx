'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { AlertBanner } from '@/components/mes/feedback/AlertBanner'
import { AlarmList, type AlarmItem } from '@/components/mes/m5/AlarmList'
import { ProcessGauge } from '@/components/mes/m5/ProcessGauge'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { SegmentControl } from '@/components/mes/input/SegmentControl'
import { processApi } from '@/lib/api/endpoints/m5'
import type { StatusType } from '@/types/mes'

interface EquipmentOEE {
  availability: number
  performance: number
  quality: number
  oee: number
  target_not_set: boolean
}

interface EquipmentItem {
  id: string
  code: string
  name: string
  line_id: string
  type: string
  status: string
  last_seen_at: string | null
  is_online: boolean
  latest_metrics: Record<string, number>
  oee: EquipmentOEE | null
}

const STATUS_MAP: Record<string, StatusType> = {
  running:     'normal',
  idle:        'pending',
  fault:       'critical',
  maintenance: 'warning',
}

const LINE_OPTIONS = [
  { value: 'all',    label: '전체' },
  { value: 'LINE-A', label: 'LINE-A' },
  { value: 'LINE-B', label: 'LINE-B' },
]

function EquipmentCard({
  equipment,
  onClick,
}: {
  equipment: EquipmentItem
  onClick?: () => void
}) {
  const { name, status, is_online, latest_metrics, oee } = equipment
  const statusType = STATUS_MAP[status] ?? 'info'
  const oeeVal = oee ? Math.round(oee.oee * 100) : null

  return (
    <div
      className={`relative rounded-xl border bg-card p-4 flex flex-col gap-3 cursor-pointer hover:shadow-md transition-shadow ${!is_online ? 'opacity-50' : ''}`}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={e => e.key === 'Enter' && onClick?.()}
    >
      {!is_online && (
        <span className="absolute top-2 right-2 text-xs bg-gray-200 text-gray-600 rounded-full px-2 py-0.5">
          오프라인
        </span>
      )}
      <div className="flex items-center justify-between">
        <p className="font-semibold text-sm text-foreground">{name}</p>
        <StatusBadge status={statusType} size="sm" />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <ProcessGauge metricType="temperature" value={latest_metrics.temperature ?? 0} size="sm" />
        <ProcessGauge metricType="pressure"    value={latest_metrics.pressure ?? 0}    size="sm" />
        <ProcessGauge metricType="current"     value={latest_metrics.current ?? 0}     size="sm" />
      </div>

      {oeeVal !== null && (
        <div className="text-xs text-muted-foreground text-right">
          OEE: <span className={`font-bold ${oeeVal >= 85 ? 'text-green-600' : oeeVal >= 60 ? 'text-amber-600' : 'text-red-600'}`}>
            {oeeVal}%
          </span>
        </div>
      )}
    </div>
  )
}

export default function ProcessDataMonitoringPage() {
  const [lineFilter, setLineFilter] = useState('all')
  const [equipmentList, setEquipmentList] = useState<EquipmentItem[]>([])
  const [alarms, setAlarms] = useState<AlarmItem[]>([])
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'fallback'>('connecting')
  const [dismissedBanner, setDismissedBanner] = useState(false)
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const fetchEquipment = useCallback(async () => {
    try {
      const res = await processApi.listEquipment()
      setEquipmentList((res.data as EquipmentItem[]) ?? [])
    } catch {
      // silently ignore fetch errors
    }
  }, [])

  const fetchAlarms = useCallback(async () => {
    try {
      const res = await processApi.listAlarms({ is_active: true })
      setAlarms((res.data as AlarmItem[]) ?? [])
    } catch {
      // silently ignore fetch errors
    }
  }, [])

  // Initial load
  useEffect(() => {
    fetchEquipment()
    fetchAlarms()
  }, [fetchEquipment, fetchAlarms])

  // WebSocket with fallback polling
  useEffect(() => {
    let ws: WebSocket | null = null
    try {
      const wsUrl = (process.env.NEXT_PUBLIC_WS_URL ?? 'ws://localhost:8000') + '/ws/equipment/all'
      ws = new WebSocket(wsUrl)
      ws.onopen = () => {
        setWsStatus('connected')
        if (pollingRef.current) {
          clearInterval(pollingRef.current)
          pollingRef.current = null
        }
      }
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as { equipment_id: string; metrics: Record<string, number> }
          setEquipmentList(prev =>
            prev.map(eq =>
              eq.id === msg.equipment_id
                ? { ...eq, latest_metrics: { ...eq.latest_metrics, ...msg.metrics } }
                : eq
            )
          )
        } catch { /* ignore parse errors */ }
      }
      ws.onerror = () => {
        setWsStatus('fallback')
        pollingRef.current = setInterval(fetchEquipment, 5_000)
      }
      ws.onclose = () => {
        if (wsStatus === 'connected') {
          setWsStatus('fallback')
          pollingRef.current = setInterval(fetchEquipment, 5_000)
        }
      }
    } catch {
      setWsStatus('fallback')
      pollingRef.current = setInterval(fetchEquipment, 5_000)
    }

    return () => {
      ws?.close()
      if (pollingRef.current) clearInterval(pollingRef.current)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filtered = lineFilter === 'all'
    ? equipmentList
    : equipmentList.filter(e => e.line_id === lineFilter)

  const runningCount  = equipmentList.filter(e => e.status === 'running').length
  const faultCount    = equipmentList.filter(e => e.status === 'fault' || e.status === 'idle').length
  const activeAlarms  = alarms.filter(a => a.is_active).length
  const oeeValues     = equipmentList.map(e => e.oee?.oee).filter((v): v is number => v !== null && v !== undefined)
  const avgOee        = oeeValues.length > 0 ? Math.round(oeeValues.reduce((a, b) => a + b, 0) / oeeValues.length * 100) : 0

  const criticalAlarm = alarms.find(a => a.is_active && a.severity === 'critical')

  async function handleAck(alarmId: string) {
    await processApi.ackAlarm(alarmId)
    setAlarms(prev => prev.map(a => a.id === alarmId ? { ...a, is_active: false, acked_at: new Date().toISOString(), acked_by_name: '현재 사용자' } : a))
  }

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="실시간 설비 모니터링"
        subtitle="LINE-A / LINE-B — 8대 설비 실시간 현황"
        actions={
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">
              {wsStatus === 'connected' ? '🟢 실시간' : wsStatus === 'fallback' ? '🟡 폴링' : '🔴 연결중'}
            </span>
            <SegmentControl
              options={LINE_OPTIONS}
              value={lineFilter}
              onChange={setLineFilter}
            />
          </div>
        }
      />

      {/* KPI 카드 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard title="가동 설비"   value={runningCount}  unit="대"  status="normal"   />
        <SummaryCard title="정지/고장"   value={faultCount}    unit="대"  status="warning"  />
        <SummaryCard title="활성 알람"   value={activeAlarms}  unit="건"  status={activeAlarms > 0 ? 'critical' : 'normal'} />
        <SummaryCard title="평균 OEE"    value={avgOee}        unit="%"   status={avgOee >= 85 ? 'normal' : avgOee >= 60 ? 'warning' : 'critical'} />
      </div>

      {/* AlertBanner */}
      {criticalAlarm && !dismissedBanner && (
        <AlertBanner
          message={criticalAlarm.message}
          detail={`${criticalAlarm.equipment_name} — ${criticalAlarm.triggered_at}`}
          onDismiss={() => setDismissedBanner(true)}
          actions={[{ label: '알람 확인', onClick: () => handleAck(criticalAlarm.id) }]}
        />
      )}

      {/* 2열 레이아웃 */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5">
        {/* 좌: 설비 그리드 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(eq => (
            <EquipmentCard
              key={eq.id}
              equipment={eq}
              onClick={() => {
                window.location.href = `/process/data-analysis?equipment_id=${eq.id}`
              }}
            />
          ))}
          {filtered.length === 0 && (
            <p className="col-span-full text-center text-muted-foreground py-12 text-sm">
              해당 라인의 설비가 없습니다.
            </p>
          )}
        </div>

        {/* 우: 알람 패널 */}
        <div id="alarms" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">알람 현황</h2>
            <span className="text-xs text-muted-foreground">{alarms.length}건</span>
          </div>
          <AlarmList
            alarms={alarms}
            onAck={handleAck}
            compact={false}
            maxHeight="600px"
          />
        </div>
      </div>
    </div>
  )
}
