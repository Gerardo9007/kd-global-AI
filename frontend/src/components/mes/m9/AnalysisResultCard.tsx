import { cn } from '@/lib/utils'
import type { AnalysisResult } from '@/lib/api/endpoints/ai-agent'

interface AnalysisResultCardProps {
  item: AnalysisResult
}

const SEVERITY_CONFIG = {
  critical: {
    bg: 'bg-red-50',
    border: 'border-red-200',
    badge: 'bg-red-100 text-red-700 border-red-200',
    label: '긴급',
    icon: '🔴',
  },
  warning: {
    bg: 'bg-yellow-50',
    border: 'border-yellow-200',
    badge: 'bg-yellow-100 text-yellow-700 border-yellow-200',
    label: '주의',
    icon: '🟡',
  },
  info: {
    bg: 'bg-blue-50',
    border: 'border-blue-200',
    badge: 'bg-blue-100 text-blue-700 border-blue-200',
    label: '정보',
    icon: '🔵',
  },
} as const

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60_000)
  if (mins < 60) return `${mins}분 전`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}시간 전`
  return `${Math.floor(hrs / 24)}일 전`
}

export function AnalysisResultCard({ item }: AnalysisResultCardProps) {
  const cfg = SEVERITY_CONFIG[item.severity] ?? SEVERITY_CONFIG.info

  return (
    <div className={cn('rounded-lg border p-4', cfg.bg, cfg.border)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span
              className={cn(
                'inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border font-medium',
                cfg.badge,
              )}
            >
              <span aria-hidden="true">{cfg.icon}</span>
              {cfg.label}
            </span>
            <span className="text-xs text-muted-foreground">
              모듈: {item.related_module.toUpperCase()}
            </span>
          </div>
          <h3 className="font-semibold text-foreground leading-snug">{item.title}</h3>
          <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{item.description}</p>
        </div>
      </div>
      <div className="mt-3 text-xs text-muted-foreground">
        {formatRelativeTime(item.created_at)}
      </div>
    </div>
  )
}
