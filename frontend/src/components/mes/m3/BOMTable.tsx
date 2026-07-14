'use client'

import { useState } from 'react'
import { Plus, Trash2, Pencil, Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface BomItemRow {
  id: string
  quotation_id: string
  part_no: string
  part_name: string
  material: string | null
  process: string | null
  quantity: number
  unit: string
  unit_price: number
  amount: number
  is_ai_generated: boolean
  seq: number
}

interface BOMTableProps {
  items: BomItemRow[]
  readOnly?: boolean
  onUpdate?: (itemId: string, data: Partial<BomItemRow>) => Promise<void>
  onDelete?: (itemId: string) => Promise<void>
  onAdd?: (data: Omit<BomItemRow, 'id' | 'quotation_id' | 'seq' | 'amount' | 'is_ai_generated'>) => Promise<void>
}

function formatKRW(n: number): string {
  return n.toLocaleString('ko-KR') + '원'
}

const EMPTY_ROW = { part_no: '', part_name: '', material: '', process: '', quantity: 1, unit: 'ea', unit_price: 0 }

export function BOMTable({ items, readOnly = false, onUpdate, onDelete, onAdd }: BOMTableProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editBuf, setEditBuf] = useState<Partial<BomItemRow>>({})
  const [addingRow, setAddingRow] = useState(false)
  const [newRow, setNewRow] = useState({ ...EMPTY_ROW })
  const [saving, setSaving] = useState(false)

  const totalAmount = items.reduce((acc, i) => acc + i.amount, 0)

  async function commitEdit(id: string) {
    if (!onUpdate) return
    setSaving(true)
    try {
      await onUpdate(id, editBuf)
      setEditingId(null)
      setEditBuf({})
    } finally {
      setSaving(false)
    }
  }

  async function commitAdd() {
    if (!onAdd) return
    setSaving(true)
    try {
      await onAdd({ ...newRow, material: newRow.material || null, process: newRow.process || null })
      setAddingRow(false)
      setNewRow({ ...EMPTY_ROW })
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    if (!onDelete) return
    setSaving(true)
    try { await onDelete(id) } finally { setSaving(false) }
  }

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-3 py-2 text-left font-medium text-muted-foreground w-[90px]">파트 번호</th>
              <th className="px-3 py-2 text-left font-medium text-muted-foreground">파트명</th>
              <th className="px-3 py-2 text-left font-medium text-muted-foreground w-[120px]">소재</th>
              <th className="px-3 py-2 text-left font-medium text-muted-foreground w-[100px]">공정</th>
              <th className="px-3 py-2 text-right font-medium text-muted-foreground w-[70px]">수량</th>
              <th className="px-3 py-2 text-left font-medium text-muted-foreground w-[50px]">단위</th>
              <th className="px-3 py-2 text-right font-medium text-muted-foreground w-[120px]">단가</th>
              <th className="px-3 py-2 text-right font-medium text-muted-foreground w-[130px]">금액</th>
              <th className="px-3 py-2 text-center font-medium text-muted-foreground w-[50px]">AI</th>
              {!readOnly && <th className="px-3 py-2 w-[80px]" />}
            </tr>
          </thead>
          <tbody>
            {items.map(item => {
              const isEditing = editingId === item.id
              return (
                <tr key={item.id} className={cn('border-b border-border last:border-0 hover:bg-muted/20 transition-colors', isEditing && 'bg-primary/5')}>
                  <td className="px-3 py-2 font-mono text-xs text-muted-foreground">{item.part_no}</td>
                  <td className="px-3 py-2">
                    {isEditing ? (
                      <input className="w-full border rounded px-2 py-1 text-sm" value={String(editBuf.part_name ?? item.part_name)} onChange={e => setEditBuf(p => ({ ...p, part_name: e.target.value }))} />
                    ) : item.part_name}
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {isEditing ? (
                      <input className="w-full border rounded px-2 py-1 text-sm" value={String(editBuf.material ?? item.material ?? '')} onChange={e => setEditBuf(p => ({ ...p, material: e.target.value }))} />
                    ) : (item.material ?? '—')}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {isEditing ? (
                      <input className="w-full border rounded px-2 py-1 text-sm" value={String(editBuf.process ?? item.process ?? '')} onChange={e => setEditBuf(p => ({ ...p, process: e.target.value }))} />
                    ) : (item.process ?? '—')}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {isEditing ? (
                      <input type="number" min={1} className="w-16 border rounded px-2 py-1 text-sm text-right" value={Number(editBuf.quantity ?? item.quantity)} onChange={e => setEditBuf(p => ({ ...p, quantity: Number(e.target.value) }))} />
                    ) : item.quantity}
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{item.unit}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {isEditing ? (
                      <input type="number" min={0} className="w-28 border rounded px-2 py-1 text-sm text-right" value={Number(editBuf.unit_price ?? item.unit_price)} onChange={e => setEditBuf(p => ({ ...p, unit_price: Number(e.target.value) }))} />
                    ) : formatKRW(item.unit_price)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums font-medium">{formatKRW(item.amount)}</td>
                  <td className="px-3 py-2 text-center">
                    <span className={cn('text-xs px-1.5 py-0.5 rounded', item.is_ai_generated ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600')}>
                      {item.is_ai_generated ? 'AI' : '수동'}
                    </span>
                  </td>
                  {!readOnly && (
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1 justify-end">
                        {isEditing ? (
                          <>
                            <button disabled={saving} onClick={() => commitEdit(item.id)} className="text-green-600 hover:text-green-700 disabled:opacity-50"><Check className="h-3.5 w-3.5" /></button>
                            <button onClick={() => { setEditingId(null); setEditBuf({}) }} className="text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" /></button>
                          </>
                        ) : (
                          <>
                            <button onClick={() => { setEditingId(item.id); setEditBuf({}) }} className="text-muted-foreground hover:text-foreground"><Pencil className="h-3.5 w-3.5" /></button>
                            <button disabled={saving} onClick={() => handleDelete(item.id)} className="text-muted-foreground hover:text-destructive disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /></button>
                          </>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              )
            })}

            {addingRow && (
              <tr className="border-b border-border bg-primary/5">
                <td className="px-3 py-2"><input className="w-full border rounded px-2 py-1 text-sm" placeholder="P-XXX" value={newRow.part_no} onChange={e => setNewRow(p => ({ ...p, part_no: e.target.value }))} /></td>
                <td className="px-3 py-2"><input className="w-full border rounded px-2 py-1 text-sm" placeholder="파트명" value={newRow.part_name} onChange={e => setNewRow(p => ({ ...p, part_name: e.target.value }))} /></td>
                <td className="px-3 py-2"><input className="w-full border rounded px-2 py-1 text-sm" placeholder="소재" value={newRow.material} onChange={e => setNewRow(p => ({ ...p, material: e.target.value }))} /></td>
                <td className="px-3 py-2"><input className="w-full border rounded px-2 py-1 text-sm" placeholder="공정" value={newRow.process} onChange={e => setNewRow(p => ({ ...p, process: e.target.value }))} /></td>
                <td className="px-3 py-2"><input type="number" min={1} className="w-16 border rounded px-2 py-1 text-sm text-right" value={newRow.quantity} onChange={e => setNewRow(p => ({ ...p, quantity: Number(e.target.value) }))} /></td>
                <td className="px-3 py-2"><input className="w-12 border rounded px-2 py-1 text-sm" value={newRow.unit} onChange={e => setNewRow(p => ({ ...p, unit: e.target.value }))} /></td>
                <td className="px-3 py-2"><input type="number" min={0} className="w-28 border rounded px-2 py-1 text-sm text-right" value={newRow.unit_price} onChange={e => setNewRow(p => ({ ...p, unit_price: Number(e.target.value) }))} /></td>
                <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{formatKRW(newRow.unit_price * newRow.quantity)}</td>
                <td />
                <td className="px-3 py-2">
                  <div className="flex items-center gap-1 justify-end">
                    <button disabled={saving || !newRow.part_name} onClick={commitAdd} className="text-green-600 hover:text-green-700 disabled:opacity-50"><Check className="h-3.5 w-3.5" /></button>
                    <button onClick={() => setAddingRow(false)} className="text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" /></button>
                  </div>
                </td>
              </tr>
            )}

            {items.length === 0 && !addingRow && (
              <tr>
                <td colSpan={readOnly ? 9 : 10} className="px-3 py-8 text-center text-muted-foreground text-sm">
                  BOM 항목이 없습니다.
                </td>
              </tr>
            )}
          </tbody>
          {items.length > 0 && (
            <tfoot>
              <tr className="border-t border-border bg-muted/40">
                <td colSpan={readOnly ? 7 : 7} className="px-3 py-2 text-right text-sm font-medium text-muted-foreground">합계</td>
                <td className="px-3 py-2 text-right tabular-nums font-semibold">{formatKRW(totalAmount)}</td>
                <td colSpan={readOnly ? 1 : 2} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {!readOnly && onAdd && (
        <Button size="sm" variant="outline" onClick={() => setAddingRow(true)} disabled={addingRow}>
          <Plus className="h-3.5 w-3.5 mr-1" />
          BOM 항목 추가
        </Button>
      )}
    </div>
  )
}
