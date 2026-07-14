'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { LotTimeline } from '@/components/mes/inventory/LotTimeline'
import { inventoryApi } from '@/lib/api/endpoints/inventory'

interface LotHistoryEntry {
  id: string
  lot_id: string
  stage: string
  actor_name?: string | null
  note?: string | null
  occurred_at: string
}

export default function InventoryHistoryPage() {
  const [query, setQuery] = useState('')
  const [lotId, setLotId] = useState('')
  const [stages, setStages] = useState<LotHistoryEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState('')

  async function handleSearch() {
    const trimmed = query.trim()
    if (!trimmed) return
    setLoading(true)
    setError('')
    try {
      const res = await inventoryApi.getLotHistory(trimmed)
      const data = (res.data as { data: LotHistoryEntry[] }).data ?? []
      setStages(data)
      setLotId(trimmed)
      setSearched(true)
      if (data.length === 0) setError(`'${trimmed}' LOT 이력이 없습니다.`)
    } catch {
      setError('이력 조회 중 오류가 발생했습니다.')
      setStages([])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader title="원자재이력조회" subtitle="LOT 번호로 입고→공정→출하 전 단계 추적" />

      <div className="flex gap-2 max-w-md">
        <Input
          placeholder="LOT 번호 입력 (예: LOT-202606-STL-001)"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSearch()}
        />
        <Button onClick={handleSearch} disabled={loading}>
          {loading ? '조회중...' : '조회'}
        </Button>
      </div>

      {error && (
        <p className="text-sm text-muted-foreground">{error}</p>
      )}

      {searched && stages.length > 0 && (
        <div className="rounded-xl border bg-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono bg-muted px-2 py-0.5 rounded">{lotId}</span>
            <span className="text-sm text-muted-foreground">이력 {stages.length}단계</span>
          </div>
          <LotTimeline stages={stages} />
        </div>
      )}

      {!searched && (
        <div className="rounded-xl border border-dashed border-border p-12 flex flex-col items-center justify-center gap-2 text-muted-foreground">
          <p className="text-sm">LOT 번호를 입력하여 이력을 조회하세요.</p>
          <p className="text-xs">예시: LOT-202606-STL-001, LOT-202606-BAR-001</p>
        </div>
      )}
    </div>
  )
}
