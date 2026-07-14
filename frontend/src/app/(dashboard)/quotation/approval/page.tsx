'use client'

import { useState, useEffect, useMemo } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { AlertBanner } from '@/components/mes/feedback/AlertBanner'
import { ApprovalFlow, type ApprovalHistoryEntry, type ApprovalAction } from '@/components/mes/m3/ApprovalFlow'
import { QuoteResultCard, type QuoteResultData } from '@/components/mes/m3/QuoteResultCard'
import { m3Api } from '@/lib/api/endpoints/m3'
import m3Data from '@/mocks/data/m3.json'

type Quotation = typeof m3Data.quotations[number]

const STATUS_OPTIONS = [
  { value: 'all',       label: '전체 상태' },
  { value: 'draft',     label: '초안' },
  { value: 'submitted', label: '검토중' },
  { value: 'approved',  label: '승인' },
  { value: 'rejected',  label: '반려' },
]

const STATUS_LABELS: Record<string, string> = {
  draft: '초안', submitted: '검토중', approved: '승인', rejected: '반려',
}
const STATUS_COLORS: Record<string, string> = {
  draft:     'bg-gray-100 text-gray-700',
  submitted: 'bg-blue-100 text-blue-700',
  approved:  'bg-green-100 text-green-700',
  rejected:  'bg-red-100 text-red-700',
}

export default function QuotationApprovalPage() {
  const [quotes, setQuotes] = useState<Quotation[]>(m3Data.quotations as Quotation[])
  const [selectedId, setSelectedId] = useState<string>(
    m3Data.quotations.find(q => q.status === 'submitted')?.id ?? m3Data.quotations[0]?.id ?? ''
  )
  const [history, setHistory] = useState<ApprovalHistoryEntry[]>([])
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const selectedQuote = quotes.find(q => q.id === selectedId)

  async function loadHistory(quoteId: string) {
    const res = await m3Api.getApprovalHistory(quoteId)
    setHistory((res.data as { data: ApprovalHistoryEntry[] }).data ?? [])
  }

  useEffect(() => {
    if (selectedId) loadHistory(selectedId)
  }, [selectedId])

  async function handleAction(action: ApprovalAction, comment?: string) {
    if (!selectedId) return
    setActionLoading(true)
    try {
      const res = await m3Api.approvalAction(selectedId, { action, comment })
      const updated = (res.data as { data: Quotation }).data
      setQuotes(prev => prev.map(q => q.id === selectedId ? { ...q, ...updated } : q))
      setSuccessMsg(`견적 ${STATUS_LABELS[updated.status] ?? action} 처리되었습니다.`)
      await loadHistory(selectedId)
      setTimeout(() => setSuccessMsg(null), 3000)
    } finally {
      setActionLoading(false)
    }
  }

  const filtered = useMemo(() => {
    return quotes.filter(q => {
      const matchStatus = statusFilter === 'all' || q.status === statusFilter
      const matchSearch = !search || q.quote_no.toLowerCase().includes(search.toLowerCase()) || q.customer_name.toLowerCase().includes(search.toLowerCase())
      return matchStatus && matchSearch
    })
  }, [quotes, statusFilter, search])

  const pendingCount  = quotes.filter(q => q.status === 'submitted').length
  const approvedCount = quotes.filter(q => q.status === 'approved').length
  const rejectedCount = quotes.filter(q => q.status === 'rejected').length

  const quoteAsResult: QuoteResultData | null = selectedQuote
    ? {
        quote_no: selectedQuote.quote_no,
        customer_name: selectedQuote.customer_name,
        quantity: selectedQuote.quantity,
        subtotal: selectedQuote.subtotal,
        profit_rate: selectedQuote.profit_rate,
        total: selectedQuote.total,
        accuracy: selectedQuote.accuracy,
        accuracy_status: selectedQuote.accuracy_status,
        bom_status: selectedQuote.bom_status,
        bom_version: selectedQuote.bom_version,
        cost_lines: (m3Data.costLines as Record<string, QuoteResultData['cost_lines']>)[selectedQuote.id] ?? [],
      }
    : null

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader title="견적승인현황" subtitle="견적 승인 요청 및 결재 현황" />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard title="전체 견적"  value={quotes.length}  unit="건" status="normal" />
        <SummaryCard title="승인 대기"  value={pendingCount}   unit="건" status={pendingCount > 0 ? 'warning' : 'normal'} />
        <SummaryCard title="승인 완료"  value={approvedCount}  unit="건" status="normal" />
        <SummaryCard title="반려"       value={rejectedCount}  unit="건" status={rejectedCount > 0 ? 'critical' : 'normal'} />
      </div>

      {successMsg && <AlertBanner message={successMsg} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left: list */}
        <div className="space-y-3">
          <FilterBar
            onSearch={setSearch}
            searchPlaceholder="견적번호·고객사 검색..."
            filters={[
              { key: 'status', label: '상태', placeholder: '전체 상태', options: STATUS_OPTIONS, onChange: setStatusFilter },
            ]}
          />
          <ul className="space-y-2">
            {filtered.map(q => (
              <li key={q.id}>
                <button
                  className={`w-full text-left rounded-xl border px-4 py-3 space-y-1 transition-colors ${selectedId === q.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'}`}
                  onClick={() => setSelectedId(q.id)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{q.quote_no}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[q.status] ?? 'bg-gray-100'}`}>
                      {STATUS_LABELS[q.status] ?? q.status}
                    </span>
                  </div>
                  <p className="text-sm font-medium">{q.customer_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {q.total > 0 ? q.total.toLocaleString('ko-KR') + '원' : '견적금액 미산출'} · 수량 {q.quantity}개
                  </p>
                </button>
              </li>
            ))}
            {filtered.length === 0 && (
              <li className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                해당하는 견적이 없습니다.
              </li>
            )}
          </ul>
        </div>

        {/* Right: detail + approval */}
        <div className="lg:col-span-2 space-y-4">
          {selectedQuote && quoteAsResult ? (
            <>
              <QuoteResultCard data={quoteAsResult} />
              {selectedQuote.reject_reason && (
                <AlertBanner message={`반려 사유: ${selectedQuote.reject_reason}`} />
              )}
              <div className="rounded-xl border border-border bg-card p-5">
                <h2 className="text-sm font-semibold mb-4">결재 처리</h2>
                <ApprovalFlow
                  quoteId={selectedQuote.id}
                  status={selectedQuote.status}
                  history={history}
                  currentUserRole="manager"
                  onAction={handleAction}
                  loading={actionLoading}
                />
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-12 flex items-center justify-center text-sm text-muted-foreground">
              좌측 목록에서 견적을 선택하세요.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
