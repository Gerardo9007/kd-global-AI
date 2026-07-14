'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { AlertBanner } from '@/components/mes/feedback/AlertBanner'
import { QuoteResultCard, type QuoteResultData } from '@/components/mes/m3/QuoteResultCard'
import { Button } from '@/components/ui/button'
import { m3Api } from '@/lib/api/endpoints/m3'
import m3Data from '@/mocks/data/m3.json'

type Quotation = typeof m3Data.quotations[number]

const DRAFT_QUOTES = m3Data.quotations.filter(q => q.status === 'draft') as Quotation[]

export default function AutoQuotePage() {
  const [selectedId, setSelectedId] = useState<string>(DRAFT_QUOTES[0]?.id ?? '')
  const [result, setResult] = useState<QuoteResultData | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  async function handleAutoQuote() {
    if (!selectedId) return
    setLoading(true)
    setErrorMsg(null)
    try {
      const res = await m3Api.autoQuote(selectedId)
      const data = (res.data as { data: QuoteResultData }).data
      setResult(data)
    } catch {
      setErrorMsg('AI 견적 산출 중 오류가 발생했습니다. 다시 시도해 주세요.')
    } finally {
      setLoading(false)
    }
  }

  const allQuotes = m3Data.quotations as Quotation[]
  const withAccuracy = allQuotes.filter(q => q.accuracy !== null)
  const avgAccuracy = withAccuracy.length > 0
    ? (withAccuracy.reduce((a, q) => a + Number(q.accuracy), 0) / withAccuracy.length).toFixed(1)
    : '—'

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="견적자동산출"
        subtitle="XGBoost 기반 공정별 원가 및 총 견적 자동 계산 — 정확도 ±5% 이내"
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard title="전체 견적"    value={allQuotes.length}    unit="건"  status="normal" />
        <SummaryCard title="AI 산출 완료" value={withAccuracy.length}  unit="건"  status="normal" />
        <SummaryCard title="평균 정확도"  value={Number(avgAccuracy) || 0} unit="%" status="normal" />
        <SummaryCard title="초안 견적"    value={DRAFT_QUOTES.length}  unit="건"  status="info" />
      </div>

      <AlertBanner message="XGBoost 모델이 과거 견적 데이터를 학습하여 공정별 원가를 자동 산출합니다. AI 산출 후 항목별 수동 조정이 가능합니다." />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left: selector + trigger */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-sm font-semibold">견적 선택 및 산출 실행</h2>

          <div className="space-y-2">
            <label className="text-xs text-muted-foreground font-medium">견적 선택</label>
            <select
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
              value={selectedId}
              onChange={e => setSelectedId(e.target.value)}
            >
              {allQuotes.filter(q => q.status !== 'approved').map(q => (
                <option key={q.id} value={q.id}>
                  {q.quote_no} — {q.customer_name} ({q.status})
                </option>
              ))}
            </select>
          </div>

          {selectedId && (() => {
            const q = allQuotes.find(q => q.id === selectedId)
            if (!q) return null
            return (
              <div className="space-y-1.5 rounded-lg bg-muted/40 p-3 text-sm">
                <p><span className="text-muted-foreground">고객사: </span><strong>{q.customer_name}</strong></p>
                <p><span className="text-muted-foreground">수량: </span>{q.quantity}개</p>
                <p><span className="text-muted-foreground">이익률: </span>{q.profit_rate}%</p>
                <p><span className="text-muted-foreground">BOM: </span>{q.bom_status}</p>
              </div>
            )
          })()}

          {errorMsg && <AlertBanner message={errorMsg} />}

          <Button className="w-full" onClick={handleAutoQuote} disabled={loading || !selectedId}>
            {loading ? 'AI 산출 중...' : 'AI 견적 자동 산출'}
          </Button>
        </div>

        {/* Right: result */}
        <div>
          {result ? (
            <QuoteResultCard data={result} />
          ) : (
            <div className="rounded-xl border border-dashed border-border p-12 flex items-center justify-center text-sm text-muted-foreground h-full">
              견적을 선택하고 AI 자동 산출을 실행하세요.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
