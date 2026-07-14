'use client'

import { useState, useEffect } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { AlertBanner } from '@/components/mes/feedback/AlertBanner'
import { BOMTable, type BomItemRow } from '@/components/mes/m3/BOMTable'
import { m3Api } from '@/lib/api/endpoints/m3'
import m3Data from '@/mocks/data/m3.json'

type Quotation = typeof m3Data.quotations[number]

const QUOTE_OPTIONS = [
  { value: 'all', label: '전체 견적' },
  ...m3Data.quotations
    .filter(q => q.bom_status === 'generated')
    .map(q => ({ value: q.id, label: `${q.quote_no} — ${q.customer_name}` })),
]

export default function QuotationBomPage() {
  const [selectedQuoteId, setSelectedQuoteId] = useState<string>(
    m3Data.quotations.find(q => q.bom_status === 'generated')?.id ?? ''
  )
  const [items, setItems] = useState<BomItemRow[]>([])
  const [loading, setLoading] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const selectedQuote = (m3Data.quotations as Quotation[]).find(q => q.id === selectedQuoteId)

  async function loadBom(quoteId: string) {
    if (!quoteId) return
    setLoading(true)
    try {
      const res = await m3Api.listBomItems(quoteId)
      setItems((res.data as { data: BomItemRow[] }).data ?? [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (selectedQuoteId) loadBom(selectedQuoteId)
  }, [selectedQuoteId])

  async function handleUpdate(itemId: string, data: Partial<BomItemRow>) {
    await m3Api.updateBomItem(selectedQuoteId, itemId, data)
    setSuccessMsg('BOM 항목이 수정되었습니다.')
    await loadBom(selectedQuoteId)
    setTimeout(() => setSuccessMsg(null), 3000)
  }

  async function handleDelete(itemId: string) {
    await m3Api.deleteBomItem(selectedQuoteId, itemId)
    setSuccessMsg('BOM 항목이 삭제되었습니다.')
    await loadBom(selectedQuoteId)
    setTimeout(() => setSuccessMsg(null), 3000)
  }

  async function handleAdd(data: Omit<BomItemRow, 'id' | 'quotation_id' | 'seq' | 'amount' | 'is_ai_generated'>) {
    await m3Api.addBomItem(selectedQuoteId, data)
    setSuccessMsg('BOM 항목이 추가되었습니다.')
    await loadBom(selectedQuoteId)
    setTimeout(() => setSuccessMsg(null), 3000)
  }

  const totalAmount = items.reduce((a, i) => a + i.amount, 0)
  const aiGenCount  = items.filter(i => i.is_ai_generated).length

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="BOM관리"
        subtitle="Bill of Materials 구성 및 단가 관리"
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard title="BOM 항목 수"  value={items.length}  unit="개" status="normal" />
        <SummaryCard title="AI 생성"       value={aiGenCount}    unit="개" status="normal" />
        <SummaryCard title="수동 수정"     value={items.length - aiGenCount} unit="개" status={items.length - aiGenCount > 0 ? 'warning' : 'normal'} />
        <SummaryCard title="BOM 합계"      value={Math.round(totalAmount / 10000)} unit="만원" status="info" />
      </div>

      {successMsg && <AlertBanner message={successMsg} />}

      <FilterBar
        onSearch={() => {}}
        filters={[
          {
            key: 'quote',
            label: '견적 선택',
            placeholder: '견적 선택',
            options: QUOTE_OPTIONS,
            onChange: v => setSelectedQuoteId(v === 'all' ? '' : v),
          },
        ]}
      />

      {selectedQuote && (
        <div className="rounded-lg bg-muted/40 border border-border px-4 py-3 text-sm flex gap-4 flex-wrap">
          <span><span className="text-muted-foreground">견적번호: </span><strong className="font-mono">{selectedQuote.quote_no}</strong></span>
          <span><span className="text-muted-foreground">고객사: </span>{selectedQuote.customer_name}</span>
          <span><span className="text-muted-foreground">상태: </span>{selectedQuote.status}</span>
          <span><span className="text-muted-foreground">BOM 버전: </span>v{selectedQuote.bom_version}</span>
        </div>
      )}

      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <h2 className="text-sm font-semibold">BOM 항목</h2>
        {loading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">불러오는 중...</div>
        ) : (
          <BOMTable
            items={items}
            readOnly={selectedQuote?.status === 'approved'}
            onUpdate={handleUpdate}
            onDelete={handleDelete}
            onAdd={handleAdd}
          />
        )}
      </div>
    </div>
  )
}
