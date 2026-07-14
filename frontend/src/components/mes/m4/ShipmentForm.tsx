'use client'

import { useState } from 'react'
import { MESModal } from '@/components/mes/overlay/MESModal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface ShipmentItemRow {
  item_name: string
  quantity: string
  unit: string
  lot_id: string
  weight_kg: string
}

interface ShipmentFormProps {
  open: boolean
  onClose: () => void
  onSave: (data: {
    customer_id: string
    planned_date: string
    destination: string
    carrier?: string
    note?: string
    items: Array<{
      item_name: string
      quantity: number
      unit: string
      lot_id?: string
      weight_kg?: number
    }>
  }) => Promise<void>
  initialData?: {
    id?: string
    customer_id?: string
    planned_date?: string
    destination?: string
    carrier?: string
    note?: string
  }
  mode?: 'create' | 'edit'
}

const UNIT_OPTIONS = ['ea', 'set', 'kg', 'L']

function emptyItem(): ShipmentItemRow {
  return { item_name: '', quantity: '', unit: 'ea', lot_id: '', weight_kg: '' }
}

export function ShipmentForm({ open, onClose, onSave, initialData, mode = 'create' }: ShipmentFormProps) {
  const [customerId, setCustomerId] = useState(initialData?.customer_id ?? '')
  const [plannedDate, setPlannedDate] = useState(initialData?.planned_date ?? '')
  const [destination, setDestination] = useState(initialData?.destination ?? '')
  const [carrier, setCarrier] = useState(initialData?.carrier ?? '')
  const [note, setNote] = useState(initialData?.note ?? '')
  const [items, setItems] = useState<ShipmentItemRow[]>([emptyItem()])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  function reset() {
    setCustomerId(initialData?.customer_id ?? '')
    setPlannedDate(initialData?.planned_date ?? '')
    setDestination(initialData?.destination ?? '')
    setCarrier(initialData?.carrier ?? '')
    setNote(initialData?.note ?? '')
    setItems([emptyItem()])
    setErrors({})
  }

  function validate(): Record<string, string> {
    const e: Record<string, string> = {}
    if (!customerId.trim()) e.customerId = '고객사를 입력해주세요.'
    if (!plannedDate) e.plannedDate = '계획 출하일을 선택해주세요.'
    if (!destination.trim()) e.destination = '배송지를 입력해주세요.'
    items.forEach((item, idx) => {
      if (!item.item_name.trim()) e[`item_name_${idx}`] = '품목명을 입력해주세요.'
      if (!item.quantity || Number(item.quantity) <= 0) e[`item_qty_${idx}`] = '수량은 0보다 커야 합니다.'
    })
    return e
  }

  async function handleSubmit() {
    const e = validate()
    if (Object.keys(e).length) { setErrors(e); return }
    setSaving(true)
    try {
      await onSave({
        customer_id: customerId,
        planned_date: plannedDate,
        destination,
        carrier: carrier || undefined,
        note: note || undefined,
        items: items.map(item => ({
          item_name: item.item_name,
          quantity: Number(item.quantity),
          unit: item.unit,
          lot_id: item.lot_id || undefined,
          weight_kg: item.weight_kg ? Number(item.weight_kg) : undefined,
        })),
      })
      reset()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  function updateItem(idx: number, field: keyof ShipmentItemRow, value: string) {
    setItems(prev => prev.map((item, i) => i === idx ? { ...item, [field]: value } : item))
  }

  function addItem() {
    setItems(prev => [...prev, emptyItem()])
  }

  function removeItem(idx: number) {
    setItems(prev => prev.filter((_, i) => i !== idx))
  }

  return (
    <MESModal
      open={open}
      onClose={() => { reset(); onClose() }}
      title={mode === 'create' ? '출하 계획 등록' : '출하 정보 수정'}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={() => { reset(); onClose() }}>취소</Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving ? '저장 중...' : mode === 'create' ? '등록' : '수정'}
          </Button>
        </>
      }
    >
      <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
        {/* 고객사 */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium">고객사 ID *</label>
          <Input
            placeholder="예: cust-001"
            value={customerId}
            onChange={e => setCustomerId(e.target.value)}
          />
          {errors.customerId && <p className="text-xs text-red-500">{errors.customerId}</p>}
        </div>

        {/* 계획 출하일 */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium">계획 출하일 *</label>
          <Input
            type="date"
            value={plannedDate}
            onChange={e => setPlannedDate(e.target.value)}
          />
          {errors.plannedDate && <p className="text-xs text-red-500">{errors.plannedDate}</p>}
        </div>

        {/* 배송지 */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium">배송지 *</label>
          <Input
            placeholder="예: 경기도 화성시 산업단지로 100"
            value={destination}
            onChange={e => setDestination(e.target.value)}
          />
          {errors.destination && <p className="text-xs text-red-500">{errors.destination}</p>}
        </div>

        {/* 운송사 */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium">운송사</label>
          <Input
            placeholder="예: CJ대한통운 (선택)"
            value={carrier}
            onChange={e => setCarrier(e.target.value)}
          />
        </div>

        {/* 비고 */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium">비고</label>
          <textarea
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[60px] resize-none"
            placeholder="비고 사항 입력 (선택)"
            value={note}
            onChange={e => setNote(e.target.value)}
          />
        </div>

        {/* 품목 섹션 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium">출하 품목</label>
            <Button type="button" size="sm" variant="outline" onClick={addItem} className="h-7 text-xs">
              + 품목 추가
            </Button>
          </div>

          {items.map((item, idx) => (
            <div key={idx} className="rounded-lg border border-border p-3 space-y-2 bg-muted/30">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">품목 {idx + 1}</span>
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    className="text-xs text-red-500 hover:text-red-700"
                  >
                    삭제
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                <Input
                  placeholder="품목명 *"
                  value={item.item_name}
                  onChange={e => updateItem(idx, 'item_name', e.target.value)}
                />
                {errors[`item_name_${idx}`] && (
                  <p className="text-xs text-red-500">{errors[`item_name_${idx}`]}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="수량 *"
                    value={item.quantity}
                    onChange={e => updateItem(idx, 'quantity', e.target.value)}
                  />
                  {errors[`item_qty_${idx}`] && (
                    <p className="text-xs text-red-500">{errors[`item_qty_${idx}`]}</p>
                  )}
                </div>
                <select
                  className="rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={item.unit}
                  onChange={e => updateItem(idx, 'unit', e.target.value)}
                >
                  {UNIT_OPTIONS.map(u => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Input
                  placeholder="LOT 번호 (선택)"
                  value={item.lot_id}
                  onChange={e => updateItem(idx, 'lot_id', e.target.value)}
                />
                <Input
                  type="number"
                  min="0"
                  step="0.1"
                  placeholder="중량(kg) 선택"
                  value={item.weight_kg}
                  onChange={e => updateItem(idx, 'weight_kg', e.target.value)}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </MESModal>
  )
}
