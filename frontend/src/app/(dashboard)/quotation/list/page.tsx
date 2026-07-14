'use client'

import { useState, useEffect, useMemo } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { AlertBanner } from '@/components/mes/feedback/AlertBanner'
import { Button } from '@/components/ui/button'
import { m3Api } from '@/lib/api/endpoints/m3'
import m3Data from '@/mocks/data/m3.json'

interface QuoteRow {
  id: string
  quote_no: string
  customer_name: string
  quantity: number
  status: string
  profit_rate: number
  total: number
  accuracy: number | null
  accuracy_status: string | null
  bom_status: string
  delivery_date: string | null
  created_at: string
}

const STATUS_OPTIONS = [
  { value: 'all',       label: '전체 상태' },
  { value: 'draft',     label: '초안' },
  { value: 'submitted', label: '검토중' },
  { value: 'approved',  label: '승인' },
  { value: 'rejected',  label: '반려' },
]

const STATUS_COLORS: Record<string, string> = {
  draft:     'bg-gray-100 text-gray-700',
  submitted: 'bg-blue-100 text-blue-700',
  approved:  'bg-green-100 text-green-700',
  rejected:  'bg-red-100 text-red-700',
}
const STATUS_LABELS: Record<string, string> = {
  draft: '초안', submitted: '검토중', approved: '승인', rejected: '반려',
}

const COLUMNS: Column<QuoteRow>[] = [
  { key: 'quote_no', header: '견적번호', width: '170px', render: v => <span className="font-mono text-xs">{String(v)}</span> },
  { key: 'customer_name', header: '고객사', sortable: true },
  { key: 'quantity',      header: '수량',   width: '70px', render: v => `${v}개` },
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
    key: 'total',
    header: '견적금액',
    width: '140px',
    sortable: true,
    render: v => Number(v) > 0 ? Number(v).toLocaleString('ko-KR') + '원' : '—',
  },
  {
    key: 'accuracy',
    header: 'AI 정확도',
    width: '100px',
    render: (v, row) => {
      if (v === null) return '—'
      const color = row.accuracy_status === 'high' ? 'text-green-600' : row.accuracy_status === 'medium' ? 'text-yellow-600' : 'text-red-600'
      return <span className={`font-medium tabular-nums ${color}`}>{String(v)}%</span>
    },
  },
  {
    key: 'bom_status',
    header: 'BOM',
    width: '90px',
    render: v => (
      <span className={`text-xs px-2 py-0.5 rounded-full ${String(v) === 'generated' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>
        {String(v) === 'generated' ? '생성완료' : '미생성'}
      </span>
    ),
  },
  {
    key: 'delivery_date',
    header: '납기일',
    width: '100px',
    render: v => v ? String(v) : '—',
  },
  {
    key: 'created_at',
    header: '작성일',
    width: '130px',
    sortable: true,
    render: v => {
      try { return new Date(String(v)).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) }
      catch { return String(v) }
    },
  },
]

export default function QuotationListPage() {
  const [rows, setRows] = useState<QuoteRow[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 20

  async function loadQuotes() {
    setLoading(true)
    try {
      const res = await m3Api.listQuotations({ page_size: 100 })
      const data = res.data as { data: QuoteRow[] }
      setRows(data.data ?? [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadQuotes() }, [])

  const filtered = useMemo(() => {
    return rows.filter(r => {
      const q = search.toLowerCase()
      const matchSearch = !q || r.quote_no.toLowerCase().includes(q) || r.customer_name.toLowerCase().includes(q)
      const matchStatus = statusFilter === 'all' || r.status === statusFilter
      return matchSearch && matchStatus
    })
  }, [rows, search, statusFilter])

  async function handleNewQuote() {
    const customerName = prompt('고객사명을 입력하세요:')
    if (!customerName) return
    await m3Api.createQuotation({ customer_name: customerName })
    setSuccessMsg('새 견적이 생성되었습니다.')
    await loadQuotes()
    setTimeout(() => setSuccessMsg(null), 3000)
  }

  const summary = m3Data.summary

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="견적목록/작성"
        subtitle="수주 견적 목록 및 신규 견적 작성"
        actions={<Button size="sm" onClick={handleNewQuote}>+ 새 견적</Button>}
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard title="전체 견적"    value={summary.totalQuotes.value}      unit={summary.totalQuotes.unit}      status="normal" />
        <SummaryCard title="승인 대기"    value={summary.pendingApproval.value}   unit={summary.pendingApproval.unit}  status="warning" />
        <SummaryCard title="이달 승인"    value={summary.approvedThisMonth.value} unit={summary.approvedThisMonth.unit} status="normal" />
        <SummaryCard title="평균 정확도"  value={summary.avgAccuracy.value}       unit={summary.avgAccuracy.unit}      status="normal" />
      </div>

      {successMsg && <AlertBanner message={successMsg} />}

      <FilterBar
        onSearch={setSearch}
        searchPlaceholder="견적번호·고객사명 검색..."
        filters={[
          { key: 'status', label: '상태', placeholder: '전체 상태', options: STATUS_OPTIONS, onChange: setStatusFilter },
        ]}
      />

      <DataTable<QuoteRow>
        columns={COLUMNS}
        data={filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
        loading={loading}
        pagination={{ page, pageSize: PAGE_SIZE, total: filtered.length, onChange: setPage }}
      />
    </div>
  )
}
