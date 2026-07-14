'use client'

import { cn } from '@/lib/utils'

export interface OptimizeSuggestion {
  parameter: string
  current_value?: string | null
  suggested_value: string
  reason: string
}

interface AIOptimizationPanelProps {
  suggestions: OptimizeSuggestion[]
  className?: string
}

export function AIOptimizationPanel({ suggestions, className }: AIOptimizationPanelProps) {
  if (suggestions.length === 0) {
    return (
      <div className={cn('rounded-lg border bg-card p-6 text-center text-muted-foreground text-sm', className)}>
        AI 응답 후 최적화 제안이 표시됩니다.
      </div>
    )
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <p className="text-sm font-semibold text-foreground">AI 최적화 제안</p>
      {suggestions.map((s, i) => (
        <div
          key={i}
          className="rounded-lg border border-blue-200 bg-blue-50 p-3 dark:bg-blue-950/20 dark:border-blue-800"
        >
          <p className="text-xs font-semibold text-blue-800 dark:text-blue-300 mb-1.5">
            제안 파라미터: {s.parameter}
          </p>
          <div className="flex items-center gap-2 text-sm">
            {s.current_value != null && (
              <>
                <span className="text-muted-foreground">{s.current_value}</span>
                <span className="text-muted-foreground">→</span>
              </>
            )}
            <span className="font-bold text-blue-700 dark:text-blue-400">{s.suggested_value}</span>
          </div>
          <p className="text-xs text-muted-foreground mt-1.5">{s.reason}</p>
        </div>
      ))}
    </div>
  )
}
