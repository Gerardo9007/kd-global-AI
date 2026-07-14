'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { Button } from '@/components/ui/button'
import { m3Api } from '@/lib/api/endpoints/m3'
import m3Data from '@/mocks/data/m3.json'

interface JobRow {
  id: string
  drawing_id: string
  filename: string
  status: string
  overall_progress: number
  started_at: string | null
  completed_at: string | null
  error_message: string | null
}

const STATUS_LABELS: Record<string, string> = {
  queued:    '대기',
  running:   '분석중',
  completed: '완료',
  failed:    '실패',
}

const STATUS_COLORS: Record<string, string> = {
  queued:    'bg-gray-100 text-gray-700',
  running:   'bg-blue-100 text-blue-700',
  completed: 'bg-green-100 text-green-700',
  failed:    'bg-red-100 text-red-700',
}

function buildRows(): JobRow[] {
  return m3Data.analysisJobs.map(job => {
    const drawing = m3Data.drawings.find(d => d.id === job.drawing_id)
    return {
      ...job,
      filename: drawing?.filename ?? '—',
    }
  })
}

const COLUMNS: Column<JobRow>[] = [
  { key: 'filename', header: '도면 파일명', sortable: true },
  { key: 'drawing_id', header: '도면 ID', width: '120px', render: v => <span className="font-mono text-xs text-muted-foreground">{String(v).slice(0, 8)}</span> },
  {
    key: 'status',
    header: '상태',
    width: '90px',
    render: v => (
      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[String(v)] ?? 'bg-gray-100'}`}>
        {STATUS_LABELS[String(v)] ?? String(v)}
      </span>
    ),
  },
  {
    key: 'overall_progress',
    header: '진행률',
    width: '120px',
    render: v => (
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
          <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${v}%` }} />
        </div>
        <span className="text-xs tabular-nums w-8 text-right">{String(v)}%</span>
      </div>
    ),
  },
  {
    key: 'started_at',
    header: '시작',
    width: '130px',
    render: v => v ? new Date(String(v)).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—',
  },
  {
    key: 'completed_at',
    header: '완료',
    width: '130px',
    render: v => v ? new Date(String(v)).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—',
  },
  { key: 'error_message', header: '오류', render: v => v ? <span className="text-xs text-destructive">{String(v)}</span> : '—' },
]

export default function CADAnalysisPage() {
  const [rows] = useState<JobRow[]>(buildRows)
  const [startingId, setStartingId] = useState<string | null>(null)

  const completed = rows.filter(r => r.status === 'completed').length
  const running   = rows.filter(r => r.status === 'running').length
  const failed    = rows.filter(r => r.status === 'failed').length

  async function handleStartAnalysis(drawingId: string) {
    setStartingId(drawingId)
    try {
      await m3Api.startAnalysis(drawingId)
    } finally {
      setStartingId(null)
    }
  }

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="CAD도면분석"
        subtitle="DWG/PDF 도면에서 객체·치수·형상 정보 자동 추출 (YOLO v8 + Autodesk API)"
        actions={
          <Button size="sm" onClick={() => handleStartAnalysis('drw-004')} disabled={!!startingId}>
            {startingId ? '분석 요청중...' : '+ 분석 시작'}
          </Button>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard title="전체 작업"  value={rows.length}  unit="건" status="normal" />
        <SummaryCard title="완료"        value={completed}    unit="건" status="normal" />
        <SummaryCard title="진행중"      value={running}      unit="건" status={running > 0 ? 'warning' : 'normal'} />
        <SummaryCard title="실패"        value={failed}       unit="건" status={failed > 0 ? 'critical' : 'normal'} />
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <h2 className="text-sm font-semibold">분석 작업 목록</h2>
        <DataTable<JobRow>
          columns={COLUMNS}
          data={rows}
          pagination={{ page: 1, pageSize: 20, total: rows.length, onChange: () => {} }}
        />
      </div>
    </div>
  )
}
