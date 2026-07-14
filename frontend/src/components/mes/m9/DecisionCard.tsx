import Link from 'next/link'
import { cn } from '@/lib/utils'
import type { DecisionItem } from '@/lib/api/endpoints/ai-agent'

interface DecisionCardProps {
  item: DecisionItem
}

export function DecisionCard({ item }: DecisionCardProps) {
  const confidenceColor =
    item.confidence_score >= 0.8
      ? 'text-green-600'
      : item.confidence_score >= 0.6
        ? 'text-yellow-600'
        : 'text-red-600'

  return (
    <div className="bg-card rounded-lg border p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold text-foreground leading-snug flex-1">{item.subject}</h3>
        <span className={cn('text-sm font-bold shrink-0', confidenceColor)}>
          신뢰도 {Math.round(item.confidence_score * 100)}%
        </span>
      </div>

      <div>
        <p className="text-xs text-muted-foreground mb-1 font-medium">판단 근거</p>
        <p className="text-sm text-foreground leading-relaxed">{item.reasoning}</p>
      </div>

      <div>
        <p className="text-xs text-muted-foreground mb-1 font-medium">권고 액션</p>
        <p className="text-sm font-medium text-blue-700">{item.recommendation}</p>
      </div>

      {item.related_lot && (
        <Link
          href={`/inventory?lot=${item.related_lot}`}
          className="inline-block text-xs text-blue-500 hover:underline"
        >
          LOT {item.related_lot} 상세 보기 →
        </Link>
      )}

      <p className="text-xs text-muted-foreground">
        {new Date(item.created_at).toLocaleString('ko-KR')}
      </p>
    </div>
  )
}
