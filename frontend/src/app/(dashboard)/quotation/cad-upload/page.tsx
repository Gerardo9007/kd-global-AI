'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { AlertBanner } from '@/components/mes/feedback/AlertBanner'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { CADUploader } from '@/components/mes/m3/CADUploader'
import { m3Api } from '@/lib/api/endpoints/m3'
import m3Data from '@/mocks/data/m3.json'

interface DrawingRow {
  id: string
  drawing_no: string | null
  filename: string
  file_size: number
  mime_type: string
  status: string
  created_at: string
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const STATUS_LABELS: Record<string, string> = {
  uploaded:  '업로드완료',
  analyzing: '분석중',
  analyzed:  '분석완료',
  error:     '오류',
}

const STATUS_COLORS: Record<string, string> = {
  uploaded:  'bg-gray-100 text-gray-700',
  analyzing: 'bg-blue-100 text-blue-700',
  analyzed:  'bg-green-100 text-green-700',
  error:     'bg-red-100 text-red-700',
}

const COLUMNS: Column<DrawingRow>[] = [
  { key: 'drawing_no', header: '도면번호', width: '140px', render: v => v ? String(v) : '—' },
  { key: 'filename', header: '파일명', sortable: true },
  { key: 'file_size', header: '크기', width: '90px', render: v => formatBytes(Number(v)) },
  { key: 'mime_type', header: '형식', width: '80px', render: v => String(v).includes('pdf') ? 'PDF' : 'DWG' },
  {
    key: 'status',
    header: '상태',
    width: '100px',
    render: v => (
      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[String(v)] ?? 'bg-gray-100 text-gray-700'}`}>
        {STATUS_LABELS[String(v)] ?? String(v)}
      </span>
    ),
  },
  {
    key: 'created_at',
    header: '업로드일시',
    width: '150px',
    sortable: true,
    render: v => {
      try { return new Date(String(v)).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) }
      catch { return String(v) }
    },
  },
]

export default function QuotationCadUploadPage() {
  const [rows] = useState<DrawingRow[]>(m3Data.drawings as DrawingRow[])
  const [uploadMsg, setUploadMsg] = useState<string | null>(null)

  const analyzed = rows.filter(d => d.status === 'analyzed').length
  const analyzing = rows.filter(d => d.status === 'analyzing').length

  async function handleUpload(file: File) {
    const result = await m3Api.registerDrawing({
      file_key: `uploads/${Date.now()}_${file.name}`,
      filename: file.name,
      file_size: file.size,
      mime_type: file.type || 'application/octet-stream',
    })
    const data = (result.data as { data: { id: string } }).data
    setUploadMsg(`도면이 등록되었습니다. (ID: ${data.id})`)
    return { drawing_id: data.id }
  }

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="도면업로드/분석"
        subtitle="DWG·PDF 도면 업로드 및 AI 자동 분석"
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard title="전체 도면"    value={rows.length}  unit="건" status="normal" />
        <SummaryCard title="분석완료"     value={analyzed}      unit="건" status="normal" />
        <SummaryCard title="분석중"       value={analyzing}     unit="건" status={analyzing > 0 ? 'warning' : 'normal'} />
        <SummaryCard title="미분석"       value={rows.length - analyzed - analyzing} unit="건" status="info" />
      </div>

      {uploadMsg && (
        <AlertBanner message={uploadMsg} />
      )}

      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <h2 className="text-sm font-semibold">도면 파일 업로드</h2>
        <CADUploader onUpload={handleUpload} />
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <h2 className="text-sm font-semibold">업로드된 도면 목록</h2>
        <DataTable<DrawingRow>
          columns={COLUMNS}
          data={rows}
          pagination={{ page: 1, pageSize: 20, total: rows.length, onChange: () => {} }}
        />
      </div>
    </div>
  )
}
