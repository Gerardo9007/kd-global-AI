'use client'

import { cn } from '@/lib/utils'

interface TrackingEvent {
  stage: string
  label: string
  location: string
  occurred_at: string
  note?: string | null
}

interface DeliveryTrackerProps {
  events: TrackingEvent[]
  shipmentStatus: string
  className?: string
}

const STAGE_ORDER = ['출고', '픽업', '운송중', '도착지', '인도완료']

function formatDateTime(isoStr: string): string {
  try {
    return new Date(isoStr).toLocaleString('ko-KR', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit',
    })
  } catch {
    return isoStr
  }
}

export function DeliveryTracker({ events, shipmentStatus, className }: DeliveryTrackerProps) {
  const completedStages = new Set(events.map(e => e.stage))
  const lastCompletedIndex = STAGE_ORDER.reduce((acc, stage, idx) =>
    completedStages.has(stage) ? idx : acc, -1
  )
  const currentStageIndex = lastCompletedIndex < STAGE_ORDER.length - 1
    ? lastCompletedIndex + 1
    : lastCompletedIndex

  const eventMap: Record<string, TrackingEvent> = {}
  events.forEach(e => { eventMap[e.stage] = e })

  return (
    <div className={cn('space-y-0', className)}>
      <p className="text-xs text-muted-foreground mb-3">
        현재 상태: <span className="font-semibold text-foreground">{shipmentStatus}</span>
      </p>

      {STAGE_ORDER.map((stage, idx) => {
        const isDone = completedStages.has(stage)
        const isCurrent = !isDone && idx === currentStageIndex
        const event = eventMap[stage]
        const isLast = idx === STAGE_ORDER.length - 1

        return (
          <div key={stage} className="flex gap-3">
            {/* 타임라인 아이콘 + 선 */}
            <div className="flex flex-col items-center">
              <div
                className={cn(
                  'w-8 h-8 rounded-full border-2 flex items-center justify-center shrink-0 z-10',
                  isDone
                    ? 'bg-green-500 border-green-500 text-white'
                    : isCurrent
                      ? 'bg-blue-500 border-blue-500 text-white animate-pulse'
                      : 'bg-background border-gray-300 text-gray-400'
                )}
              >
                {isDone ? (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                  </svg>
                ) : isCurrent ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-white" />
                ) : (
                  <span className="w-2.5 h-2.5 rounded-full bg-gray-300" />
                )}
              </div>
              {!isLast && (
                <div
                  className={cn(
                    'w-0.5 flex-1 my-1',
                    isDone ? 'bg-green-400' : 'bg-gray-200 border-dashed'
                  )}
                  style={{ minHeight: '2rem' }}
                />
              )}
            </div>

            {/* 내용 */}
            <div className="pb-4 flex-1">
              <p className={cn(
                'text-sm font-semibold',
                isDone ? 'text-foreground' : isCurrent ? 'text-blue-600' : 'text-muted-foreground'
              )}>
                {event?.label ?? stage}
              </p>
              {event && (
                <>
                  <p className="text-xs text-muted-foreground mt-0.5">{event.location}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(event.occurred_at)}</p>
                  {event.note && (
                    <p className="text-xs text-muted-foreground/70 mt-0.5 italic">{event.note}</p>
                  )}
                </>
              )}
              {!event && !isCurrent && (
                <p className="text-xs text-muted-foreground/50 mt-0.5">대기 중</p>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
