'use client'

import { useState } from 'react'
import { MESModal } from '@/components/mes/overlay/MESModal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface MaterialOption { id: string; code: string; name: string; unit: string }
interface SupplierOption { id: string; code: string; name: string }

interface ReceivingFormProps {
  open: boolean
  onClose: () => void
  onSave: (data: {
    material_id: string
    supplier_id: string
    quantity: number
    unit: string
    spec?: string
    note?: string
  }) => Promise<void>
  materials: MaterialOption[]
  suppliers: SupplierOption[]
}

export function ReceivingForm({ open, onClose, onSave, materials, suppliers }: ReceivingFormProps) {
  const [materialId, setMaterialId] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState('kg')
  const [spec, setSpec] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  function reset() {
    setMaterialId(''); setSupplierId(''); setQuantity('')
    setUnit('kg'); setSpec(''); setNote(''); setErrors({})
  }

  function validate() {
    const e: Record<string, string> = {}
    if (!materialId) e.materialId = '자재를 선택해주세요.'
    if (!supplierId) e.supplierId = '공급처를 선택해주세요.'
    if (!quantity || Number(quantity) <= 0) e.quantity = '수량은 0보다 커야 합니다.'
    return e
  }

  async function handleSubmit() {
    const e = validate()
    if (Object.keys(e).length) { setErrors(e); return }
    setSaving(true)
    try {
      await onSave({ material_id: materialId, supplier_id: supplierId,
        quantity: Number(quantity), unit, spec: spec || undefined, note: note || undefined })
      reset()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const selectedMat = materials.find(m => m.id === materialId)

  return (
    <MESModal
      open={open}
      onClose={() => { reset(); onClose() }}
      title="입고 등록"
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={() => { reset(); onClose() }}>취소</Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving ? '저장 중...' : '입고 등록'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-sm font-medium">자재 *</label>
          <select
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={materialId}
            onChange={e => { setMaterialId(e.target.value); setUnit(materials.find(m => m.id === e.target.value)?.unit ?? 'kg') }}
          >
            <option value="">자재 선택...</option>
            {materials.map(m => (
              <option key={m.id} value={m.id}>{m.code} — {m.name}</option>
            ))}
          </select>
          {errors.materialId && <p className="text-xs text-red-500">{errors.materialId}</p>}
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium">공급처 *</label>
          <select
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={supplierId}
            onChange={e => setSupplierId(e.target.value)}
          >
            <option value="">공급처 선택...</option>
            {suppliers.map(s => (
              <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
            ))}
          </select>
          {errors.supplierId && <p className="text-xs text-red-500">{errors.supplierId}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">수량 *</label>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              placeholder="0"
              value={quantity}
              onChange={e => setQuantity(e.target.value)}
            />
            {errors.quantity && <p className="text-xs text-red-500">{errors.quantity}</p>}
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">단위</label>
            <select
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={unit}
              onChange={e => setUnit(e.target.value)}
            >
              {['kg', '매', '본', '개', 'm', '병', 'L'].map(u => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium">규격</label>
          <Input
            placeholder={selectedMat ? `예: ${selectedMat.code} 규격 정보` : '규격 정보 입력 (선택)'}
            value={spec}
            onChange={e => setSpec(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium">비고</label>
          <textarea
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[72px] resize-none"
            placeholder="비고 사항 입력 (선택)"
            value={note}
            onChange={e => setNote(e.target.value)}
          />
        </div>
      </div>
    </MESModal>
  )
}
