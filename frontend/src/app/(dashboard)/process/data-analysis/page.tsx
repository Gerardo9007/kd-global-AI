'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { SegmentControl } from '@/components/mes/input/SegmentControl'
import { ProcessTrendChart, type TrendPoint } from '@/components/mes/m5/ProcessTrendChart'
import { Button } from '@/components/ui/button'
import { processApi } from '@/lib/api/endpoints/m5'
import { cn } from '@/lib/utils'

interface ProcessRecord {
  id: string
  lot_id: string
  process_code: string
  line_id: string
  equipment_code: string | null
  operator_name: string
  qty_total: number
  qty_defect: number
  defect_rate: number | null
  status: string
  started_at: string
  ended_at: string | null
  note: string | null
  defect_warning: boolean
}

interface ProcessSummary {
  process_code: string
  qty_target: number
  qty_actual: number
  achievement_rate: number
  defect_rate: number
  period: string
}

interface EquipmentOption {
  id: string
  code: string
  name: string
}

const PERIOD_OPTIONS = [
  { value: 'today', label: '오늘' },
  { value: 'week',  label: '이번 주' },
  { value: 'month', label: '이번 달' },
]

const METRIC_OPTIONS = [
  { value: 'temperature', label: '온도' },
  { value: 'pressure',    label: '압력' },
  { value: 'current',     label: '전류' },
]

const PROCESS_OPTIONS = [
  { value: 'all',       label: '전체 공정' },
  { value: 'PROC-WLD',  label: '용접' },
  { value: 'PROC-CUT',  label: '절단' },
  { value: 'PROC-ASSY', label: '조립' },
]

const STATUS_OPTIONS = [
  { value: 'all',         label: '전체 상태' },
  { value: 'in_progress', label: '진행중' },
  { value: 'completed',   label: '완료' },
  { value: 'hold',        label: '보류' },
]

const RECORD_COLUMNS: Column<ProcessRecord>[] = [
  { key: 'lot_id',        header: 'LOT',   width: '160px' },
  { key: 'process_code',  header: '공정',   width: '100px' },
  { key: 'line_id',       header: '라인',   width: '80px' },
  { key: 'equipment_code', header: '설비',  width: '90px', render: v => v ? String(v) : '—' },
  { key: 'operator_name', header: '작업자', width: '90px' },
  { key: 'qty_total',     header: '총수량', width: '80px' },
  { key: 'qty_defect',    header: '불량',   width: '70px' },
  {
    key: 'defect_rate',
    header: '불량률',
    width: '80px',
    render: (v, row) => (
      <span className={cn('font-medium', (row as ProcessRecord).defect_warning ? 'text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded' : '')}>
        {v != null ? `${Number(v).toFixed(1)}%` : '—'}
      </span>
    ),
  },
  {
    key: 'status',
    header: '상태',
    width: '90px',
    render: v => {
      const map: Record<string, string> = { in_progress: '진행중', completed: '완료', hold: '보류' }
      return map[String(v)] ?? String(v)
    },
  },
  {
    key: 'started_at',
    header: '시작',
    width: '130px',
    sortable: true,
    render: v => {
      try { return new Date(String(v)).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) }
      catch { return String(v) }
    },
  },
]

export default function ProcessDataAnalysisPage() {
  const [period, setPeriod] = useState<'today' | 'week' | 'month'>('today')
  const [records, setRecords] = useState<ProcessRecord[]>([])
  const [summary, setSummary] = useState<ProcessSummary[]>([])
  const [equipmentList, setEquipmentList] = useState<EquipmentOption[]>([])
  const [selectedEqId, setSelectedEqId] = useState<string>('')
  const [selectedMetric, setSelectedMetric] = useState('temperature')
  const [trendPoints, setTrendPoints] = useState<TrendPoint[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [processFilter, setProcessFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(false)

  // Load initial data
  useEffect(() => {
    Promise.all([
      processApi.listProcessRecords({ limit: 100 }),
      processApi.listEquipment(),
    ]).then(([recRes, eqRes]) => {
      const recData = recRes.data as { items: ProcessRecord[] }
      setRecords(recData.items ?? [])
      const eqs = (eqRes.data as EquipmentOption[]) ?? []
      setEquipmentList(eqs)
      if (eqs.length > 0) setSelectedEqId(eqs[0].id)
    }).catch(() => {})
  }, [])

  // Load summary when period changes
  useEffect(() => {
    processApi.getProcessRecordsSummary(period)
      .then(res => setSummary((res.data as ProcessSummary[]) ?? []))
      .catch(() => {})
  }, [period])

  // Load trend when equipment or metric changes
  const loadTrend = useCallback(async () => {
    if (!selectedEqId) return
    setLoading(true)
    try {
      const res = await processApi.getEquipmentMetrics(selectedEqId, { metric_type: selectedMetric, max_points: 60 })
      const data = res.data as { points: TrendPoint[] }
      setTrendPoints(data.points ?? [])
    } finally {
      setLoading(false)
    }
  }, [selectedEqId, selectedMetric])

  useEffect(() => { loadTrend() }, [loadTrend])

  const filteredRecords = useMemo(() => {
    return records.filter(r => {
      const q = searchQuery.toLowerCase()
      const matchSearch = !q || r.lot_id.toLowerCase().includes(q) ||
        r.operator_name.toLowerCase().includes(q)
      const matchProcess = processFilter === 'all' || r.process_code === processFilter
      const matchStatus  = statusFilter === 'all'  || r.status === statusFilter
      return matchSearch && matchProcess && matchStatus
    })
  }, [records, searchQuery, processFilter, statusFilter])

  const avgDefectRate = summary.length > 0
    ? (summary.reduce((s, x) => s + x.defect_rate, 0) / summary.length).toFixed(1)
    : '0.0'

  const EQUIPMENT_OPTIONS = [
    { value: 'all', label: '설비 선택' },
    ...equipmentList.map(e => ({ value: e.id, label: e.name ?? e.code })),
  ]

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="공정 KPI 분석"
        subtitle="공정 조건·생산 실적·품질 결과 통합 분석"
        actions={
          <SegmentControl options={PERIOD_OPTIONS} value={period} onChange={v => setPeriod(v as typeof period)} />
        }
      />

      {/* OEE 요약 카드 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {summary.slice(0, 3).map(s => (
          <SummaryCard
            key={s.process_code}
            title={s.process_code}
            value={s.achievement_rate}
            unit="%"
            status={s.achievement_rate >= 90 ? 'normal' : s.achievement_rate >= 70 ? 'warning' : 'critical'}
          />
        ))}
        <SummaryCard
          title="평균 불량률"
          value={avgDefectRate}
          unit="%"
          status={Number(avgDefectRate) <= 3 ? 'normal' : Number(avgDefectRate) <= 7 ? 'warning' : 'critical'}
        />
      </div>

      {/* 센서 추이 */}
      <div className="rounded-xl border bg-card p-4">
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <h2 className="text-sm font-semibold text-foreground">설비 센서 추이</h2>
          <select
            className="h-8 rounded-md border border-input bg-background px-2 text-sm"
            value={selectedEqId}
            onChange={e => setSelectedEqId(e.target.value)}
          >
            {EQUIPMENT_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <SegmentControl
            options={METRIC_OPTIONS}
            value={selectedMetric}
            onChange={setSelectedMetric}
          />
          {loading && <span className="text-xs text-muted-foreground animate-pulse">로드 중...</span>}
        </div>
        <ProcessTrendChart
          points={trendPoints}
          metricType={selectedMetric}
          warnMax={selectedMetric === 'temperature' ? 80 : selectedMetric === 'pressure' ? 8 : 45}
          critMax={selectedMetric === 'temperature' ? 100 : selectedMetric === 'pressure' ? 10 : 50}
          height={180}
        />
      </div>

      {/* 공정실적 테이블 */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">공정실적 조회</h2>
        </div>
        <FilterBar
          onSearch={setSearchQuery}
          searchPlaceholder="LOT번호·작업자 검색..."
          filters={[
            {
              key: 'process',
              label: '공정',
              placeholder: '전체 공정',
              options: PROCESS_OPTIONS,
              onChange: setProcessFilter,
            },
            {
              key: 'status',
              label: '상태',
              placeholder: '전체 상태',
              options: STATUS_OPTIONS,
              onChange: setStatusFilter,
            },
          ]}
        />
        <DataTable<ProcessRecord>
          columns={RECORD_COLUMNS}
          data={filteredRecords}
          pagination={{ page: 1, pageSize: 20, total: filteredRecords.length, onChange: () => {} }}
        />
      </div>
    </div>
  )
}
