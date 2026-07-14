'use client'

import { cn } from '@/lib/utils'
import type { RecommendationItem } from '@/lib/api/endpoints/ai-agent'

interface RecommendationListProps {
  items: RecommendationItem[]
  onStatusChange: (id: string, status: 'applied' | 'dismissed') => void
}

const PRIORITY_CONFIG = {
  high:   { label: '높음', className: 'bg-red-100 text-red-700 border-red-200' },
  medium: { label: '중간', className: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
  low:    { label: '낮음', className: 'bg-gray-100 text-gray-600 border-gray-200' },
} as const

const TYPE_LABEL: Record<string, string> = {
  process_optimization: '공정 최적화',
  quality_improvement:  '품질 개선',
  maintenance:          '설비 정비',
}

export function RecommendationList({ items, onStatusChange }: RecommendationListProps) {
  if (items.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground text-sm">
        현재 적용 대기 중인 추천 항목이 없습니다.
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {items.map(item => {
        const priorityCfg =
          PRIORITY_CONFIG[item.priority as keyof typeof PRIORITY_CONFIG] ?? PRIORITY_CONFIG.low

        return (
          <div
            key={item.id}
            className="bg-card rounded-lg border p-4"
          >
            {/* 헤더: 우선순위 + 유형 + 모듈 */}
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <span
                className={cn(
                  'text-xs px-2 py-0.5 rounded-full border font-medium',
                  priorityCfg.className,
                )}
              >
                {priorityCfg.label}
              </span>
              {TYPE_LABEL[item.type] && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  {TYPE_LABEL[item.type]}
                </span>
              )}
              <span className="text-xs text-muted-foreground ml-auto">
                {item.related_module.toUpperCase()}
              </span>
            </div>

            {/* 제목 + 설명 */}
            <h3 className="font-medium text-foreground leading-snug">{item.title}</h3>
            <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
              {item.description}
            </p>

            {/* 권고 액션 목록 */}
            {item.suggested_actions.length > 0 && (
              <ul className="mt-2 space-y-1">
                {item.suggested_actions.map((sa, i) => (
                  <li key={i} className="text-xs text-muted-foreground flex gap-1.5">
                    <span className="shrink-0 text-blue-400">•</span>
                    <span>
                      <span className="font-medium text-foreground">{sa.action}</span>
                      {sa.expected_impact && (
                        <span className="ml-1 text-green-600">— {sa.expected_impact}</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {/* 액션 버튼 */}
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => onStatusChange(item.id, 'applied')}
                className={cn(
                  'px-3 py-1.5 rounded-md text-xs font-medium border transition-colors',
                  'border-blue-300 text-blue-700 bg-blue-50 hover:bg-blue-100',
                )}
              >
                적용
              </button>
              <button
                onClick={() => onStatusChange(item.id, 'dismissed')}
                className={cn(
                  'px-3 py-1.5 rounded-md text-xs font-medium border transition-colors',
                  'border-gray-200 text-gray-500 bg-transparent hover:bg-gray-50',
                )}
              >
                무시
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
