'use client'
import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { Stepper } from '@/components/mes/display/Stepper'
import { MESModal } from '@/components/mes/overlay/MESModal'
import { Button } from '@/components/ui/button'
import { getArray, str } from '@/lib/mock-data'
import quotationData from '@/mocks/data/quotation.json'
import type { StatusType } from '@/types/mes'

const QUOTE_STEPS = [
  { title: '기본정보' }, { title: 'CAD 분석' }, { title: 'AI 견적' },
  { title: 'BOM 검토' }, { title: '승인 요청' }, { title: '확정' },
]

const rows = getArray(quotationData, 'quotes').map(q => ({
  id:        str(q.id),
  customer:  str(q.customer),
  item:      str(q.item ?? q.product),
  amount:    str(q.amount ?? q.total),
  accuracy:  str(q.accuracy),
  status:    str(q.status, 'pending'),
  createdAt: str(q.createdAt ?? q.created_at),
}))

const COLUMNS: Column[] = [
  { key: 'id',        header: '견적번호', width: '120px' },
  { key: 'customer',  header: '고객사',   sortable: true },
  { key: 'item',      header: '품목' },
  { key: 'amount',    header: '견적금액', width: '120px' },
  { key: 'accuracy',  header: 'AI 정확도', width: '90px' },
  { key: 'status',    header: '상태', width: '80px', render: (v) => <StatusBadge status={v as StatusType} size="sm" /> },
  { key: 'createdAt', header: '작성일', sortable: true },
]

export default function QuotationPage() {
  const [wizardOpen, setWizardOpen] = useState(false)
  const [step, setStep] = useState(0)
  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader title="수주견적AI관리" subtitle="CAD 기반 AI 자동 견적 산출"
        actions={<Button size="sm" onClick={() => { setStep(0); setWizardOpen(true) }}>+ 새 견적</Button>} />
      <FilterBar onSearch={() => {}} searchPlaceholder="견적번호·고객사 검색..." />
      <DataTable columns={COLUMNS} data={rows} pagination={{ page: 1, pageSize: 10, total: rows.length, onChange: () => {} }} />
      <MESModal open={wizardOpen} onClose={() => setWizardOpen(false)} title="새 견적 작성" size="lg"
        footer={
          <div className="flex gap-2 w-full justify-between">
            <Button variant="outline" onClick={() => setStep(s => Math.max(0, s - 1))} disabled={step === 0}>이전</Button>
            <Button onClick={() => { if (step < 5) setStep(s => s + 1); else setWizardOpen(false) }}>
              {step < 5 ? '다음' : '완료'}
            </Button>
          </div>
        }
      >
        <div className="space-y-6">
          <Stepper steps={QUOTE_STEPS} currentStep={step} />
          <div className="min-h-[120px] flex items-center justify-center text-sm text-muted-foreground border border-dashed border-border rounded-lg">
            Step {step + 1}: {QUOTE_STEPS[step].title} 입력 영역
          </div>
        </div>
      </MESModal>
    </div>
  )
}
