'use client'

import { TrendingUp, CheckCircle2, AlertTriangle, Info, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface QuoteResultData {
  quote_no: string
  customer_name: string
  quantity: number
  subtotal: number
  profit_rate: number
  total: number
  accuracy: number | null
  accuracy_status: string | null
  bom_status: string
  bom_version: number
  cost_lines?: CostLineData[]
}

interface CostLineData {
  id: string
  process: string
  label_ko: string
  quantity: number
  unit_price: number
  amount: number
  is_ai_generated: boolean
  seq: number
}

interface QuoteResultCardProps {
  data: QuoteResultData
  className?: string
}

function formatKRW(n: number): string {
  if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(1)}억원`
  if (n >= 10_000) return `${(n / 10_000).toFixed(0)}만원`
  return n.toLocaleString('ko-KR') + '원'
}

function formatKRWFull(n: number): string {
  return n.toLocaleString('ko-KR') + '원'
}

const ACCURACY_CONFIG: Record<string, { icon: typeof CheckCircle2; color: string; label: string }> = {
  high:   { icon: CheckCircle2,   color: 'text-green-600',  label: '높음 (±3% 이내)' },
  medium: { icon: AlertTriangle,  color: 'text-yellow-600', label: '보통 (±5% 이내)' },
  low:    { icon: AlertTriangle,  color: 'text-red-600',    label: '낮음 (±10% 이내)' },
}

const PROCESS_COLORS: Record<string, string> = {
  '재료비':   'bg-blue-500',
  '가공비':   'bg-violet-500',
  '용접비':   'bg-orange-500',
  '열처리':   'bg-red-500',
  '표면처리': 'bg-teal-500',
  '검사비':   'bg-green-500',
  '기타':     'bg-gray-400',
}

export function QuoteResultCard({ data, className }: QuoteResultCardProps) {
  const accCfg = data.accuracy_status ? ACCURACY_CONFIG[data.accuracy_status] : null
  const AccIcon = accCfg?.icon ?? Info

  const lines = data.cost_lines ?? []
  const totalAmount = lines.reduce((acc, l) => acc + l.amount, 0) || data.subtotal

  return (
    <div className={cn('rounded-xl border border-border bg-card p-5 space-y-5', className)}>
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground font-mono">{data.quote_no}</p>
          <h3 className="font-semibold text-lg mt-0.5">{data.customer_name}</h3>
          <p className="text-sm text-muted-foreground">수량 {data.quantity}개</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold tabular-nums">{formatKRW(data.total)}</p>
          <p className="text-xs text-muted-foreground">
            원가 {formatKRW(data.subtotal)} + 이익 {data.profit_rate}%
          </p>
        </div>
      </div>

      {/* Accuracy */}
      {data.accuracy !== null && accCfg && (
        <div className={cn('flex items-center gap-2 rounded-lg px-3 py-2 text-sm', accCfg.color, 'bg-current/5')}>
          <AccIcon className={cn('h-4 w-4 shrink-0', accCfg.color)} />
          <span className={cn('font-medium', accCfg.color)}>AI 정확도 {data.accuracy}%</span>
          <span className="text-muted-foreground">— {accCfg.label}</span>
          <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
            <Sparkles className="h-3 w-3" />BOM v{data.bom_version}
          </span>
        </div>
      )}

      {/* Cost breakdown */}
      {lines.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">원가 구성</p>

          {/* Bar chart */}
          <div className="flex h-3 rounded-full overflow-hidden gap-px">
            {lines.map(line => {
              const pct = totalAmount > 0 ? (line.amount / totalAmount) * 100 : 0
              const color = PROCESS_COLORS[line.process] ?? 'bg-gray-400'
              return (
                <div
                  key={line.id}
                  className={cn('h-full transition-all', color)}
                  style={{ width: `${pct}%` }}
                  title={`${line.label_ko}: ${pct.toFixed(1)}%`}
                />
              )
            })}
          </div>

          {/* Line items */}
          <ul className="space-y-1">
            {lines.map(line => {
              const pct = totalAmount > 0 ? ((line.amount / totalAmount) * 100).toFixed(1) : '0.0'
              const color = PROCESS_COLORS[line.process] ?? 'bg-gray-400'
              return (
                <li key={line.id} className="flex items-center gap-2 text-sm">
                  <span className={cn('h-2 w-2 rounded-full shrink-0', color)} />
                  <span className="flex-1 text-muted-foreground">{line.label_ko}</span>
                  <span className="text-xs text-muted-foreground">{pct}%</span>
                  <span className="tabular-nums font-medium w-28 text-right">{formatKRWFull(line.amount)}</span>
                  {!line.is_ai_generated && (
                    <span className="text-xs bg-amber-100 text-amber-700 px-1 rounded">수정</span>
                  )}
                </li>
              )
            })}
          </ul>

          {/* Total row */}
          <div className="flex items-center justify-between pt-2 border-t border-border">
            <div className="flex items-center gap-1.5 text-sm font-medium">
              <TrendingUp className="h-4 w-4 text-primary" />
              <span>견적 합계</span>
            </div>
            <span className="tabular-nums font-semibold text-primary">{formatKRWFull(data.total)}</span>
          </div>
        </div>
      )}

      {lines.length === 0 && (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          AI 자동 견적 산출을 실행하세요.
        </div>
      )}
    </div>
  )
}
