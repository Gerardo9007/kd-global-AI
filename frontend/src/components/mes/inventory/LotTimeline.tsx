import { cn } from '@/lib/utils'

const STAGES = ['입고등록', '검사완료', '공정투입', '출하완료'] as const

interface LotHistoryEntry {
  id: string
  lot_id: string
  stage: string
  actor_name?: string | null
  note?: string | null
  occurred_at: string
}

interface LotTimelineProps {
  stages: LotHistoryEntry[]
  className?: string
}

function formatDatetime(iso: string) {
  try {
    return new Date(iso).toLocaleString('ko-KR', {
      month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export function LotTimeline({ stages, className }: LotTimelineProps) {
  const completedSet = new Set(stages.map(s => s.stage))
  const currentStage = STAGES.find(s => !completedSet.has(s)) ?? null
  const currentIdx = currentStage ? STAGES.indexOf(currentStage) : STAGES.length

  return (
    <div className={cn('relative', className)}>
      <div className="flex items-start gap-0">
        {STAGES.map((stage, idx) => {
          const isDone = idx < currentIdx
          const isCurrent = idx === currentIdx
          const entry = stages.find(s => s.stage === stage)

          return (
            <div key={stage} className="flex-1 flex flex-col items-center relative">
              {/* connector line */}
              {idx < STAGES.length - 1 && (
                <div
                  className={cn(
                    'absolute top-4 left-1/2 w-full h-0.5 z-0',
                    isDone ? 'bg-green-400' : 'border-t-2 border-dashed border-muted-foreground/30',
                  )}
                />
              )}

              {/* circle */}
              <div className="relative z-10">
                {isDone ? (
                  <div className="w-8 h-8 rounded-full bg-green-500 flex items-center justify-center shadow-sm">
                    <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                ) : isCurrent ? (
                  <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center shadow-sm animate-pulse">
                    <div className="w-3 h-3 rounded-full bg-white" />
                  </div>
                ) : (
                  <div className="w-8 h-8 rounded-full border-2 border-dashed border-muted-foreground/40 bg-background flex items-center justify-center">
                    <div className="w-2 h-2 rounded-full bg-muted-foreground/40" />
                  </div>
                )}
              </div>

              {/* label + meta */}
              <div className="mt-2 text-center px-1">
                <p className={cn(
                  'text-xs font-medium',
                  isDone ? 'text-green-700' : isCurrent ? 'text-blue-600' : 'text-muted-foreground',
                )}>
                  {stage}
                </p>
                {entry && (
                  <div className="mt-1 space-y-0.5">
                    <p className="text-[10px] text-muted-foreground">{formatDatetime(entry.occurred_at)}</p>
                    {entry.actor_name && (
                      <p className="text-[10px] text-muted-foreground">{entry.actor_name}</p>
                    )}
                    {entry.note && (
                      <p className="text-[10px] text-foreground/70 max-w-[90px] truncate" title={entry.note}>
                        {entry.note}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
