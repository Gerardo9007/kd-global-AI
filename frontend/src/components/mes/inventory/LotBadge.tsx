import { cn } from '@/lib/utils'

type LotStatus = 'pass' | 'fail' | 'conditional' | 'inspecting' | 'pending'

const STATUS_STYLES: Record<LotStatus, string> = {
  pass:        'bg-green-50 text-green-700 border-green-200',
  fail:        'bg-red-50 text-red-700 border-red-200',
  conditional: 'bg-amber-50 text-amber-700 border-amber-200',
  inspecting:  'bg-blue-50 text-blue-700 border-blue-200',
  pending:     'bg-gray-50 text-gray-600 border-gray-200',
}

const STATUS_LABELS: Record<LotStatus, string> = {
  pass:        '합격',
  fail:        '불합격',
  conditional: '조건부합격',
  inspecting:  '검사중',
  pending:     '대기',
}

interface LotBadgeProps {
  lot: string
  status: LotStatus | string
  className?: string
}

export function LotBadge({ lot, status, className }: LotBadgeProps) {
  const s = (status as LotStatus) in STATUS_STYLES ? (status as LotStatus) : 'pending'
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium',
        STATUS_STYLES[s],
        className,
      )}
    >
      <span className="font-mono">{lot}</span>
      <span className="opacity-60">·</span>
      <span>{STATUS_LABELS[s]}</span>
    </span>
  )
}
