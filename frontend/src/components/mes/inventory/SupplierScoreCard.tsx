import { cn } from '@/lib/utils'

interface SupplierRow {
  id: string
  code: string
  name: string
  contact?: string | null
  score: number
  status: string
  defect_rate?: number
  on_time_rate?: number
  qty_accuracy?: number
}

interface SupplierScoreCardProps {
  supplier: SupplierRow
  selected?: boolean
  onClick?: () => void
}

const scoreColor = (s: number) =>
  s >= 80 ? 'text-green-600' : s >= 60 ? 'text-amber-600' : 'text-red-600'

const scoreBg = (s: number) =>
  s >= 80 ? 'bg-green-50 border-green-200' : s >= 60 ? 'bg-amber-50 border-amber-200' : 'bg-red-50 border-red-200'

const STATUS_LABEL: Record<string, string> = {
  active:    '활성',
  suspended: '거래정지',
  blacklist: '블랙리스트',
}

const STATUS_COLOR: Record<string, string> = {
  active:    'bg-green-100 text-green-700',
  suspended: 'bg-amber-100 text-amber-700',
  blacklist: 'bg-red-100 text-red-700',
}

export function SupplierScoreCard({ supplier, selected, onClick }: SupplierScoreCardProps) {
  return (
    <div
      onClick={onClick}
      className={cn(
        'rounded-xl border p-4 space-y-3 cursor-pointer transition-all hover:shadow-sm',
        selected ? 'border-primary ring-1 ring-primary' : 'border-border',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-sm">{supplier.name}</p>
          <p className="text-xs text-muted-foreground">{supplier.code}</p>
        </div>
        <span className={cn('text-xs rounded-full px-2 py-0.5 font-medium', STATUS_COLOR[supplier.status] ?? STATUS_COLOR.active)}>
          {STATUS_LABEL[supplier.status] ?? supplier.status}
        </span>
      </div>

      <div className={cn('rounded-lg border px-4 py-2 text-center', scoreBg(supplier.score))}>
        <p className="text-xs text-muted-foreground">종합점수</p>
        <p className={cn('text-2xl font-bold', scoreColor(supplier.score))}>
          {supplier.score.toFixed(1)}
        </p>
      </div>

      {(supplier.defect_rate !== undefined || supplier.on_time_rate !== undefined) && (
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-xs text-muted-foreground">불량률</p>
            <p className={cn('text-sm font-semibold', (supplier.defect_rate ?? 0) > 5 ? 'text-red-600' : 'text-foreground')}>
              {supplier.defect_rate?.toFixed(1) ?? '—'}%
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">납기준수</p>
            <p className="text-sm font-semibold">{supplier.on_time_rate?.toFixed(1) ?? '—'}%</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">수량정확</p>
            <p className="text-sm font-semibold">{supplier.qty_accuracy?.toFixed(1) ?? '—'}%</p>
          </div>
        </div>
      )}

      {supplier.contact && (
        <p className="text-xs text-muted-foreground">{supplier.contact}</p>
      )}
    </div>
  )
}
