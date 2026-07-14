'use client'

import { AlertBanner } from '@/components/mes/feedback/AlertBanner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface QualityCheckItem {
  id: string
  check_type: string
  item_name: string
  standard?: string | null
  result: string
  inspector_name?: string | null
  checked_at?: string | null
  note?: string | null
}

interface QualityGateFormProps {
  shipmentId: string
  checks: QualityCheckItem[]
  onUpdate: (checkId: string, result: 'pass' | 'fail', note?: string) => void
  onDispatch: () => void
  isDispatching?: boolean
  className?: string
}

const CHECK_TYPE_LABEL: Record<string, string> = {
  appearance: '외관',
  dimension:  '치수',
  pressure:   '기밀',
  coating:    '도장',
  document:   '서류',
}

const RESULT_CONFIG = {
  pending: { label: '대기 중', className: 'text-muted-foreground bg-muted border-border' },
  pass:    { label: 'PASS',   className: 'text-green-700 bg-green-50 border-green-300 dark:bg-green-950/30 dark:border-green-700' },
  fail:    { label: 'FAIL',   className: 'text-red-700 bg-red-50 border-red-300 dark:bg-red-950/30 dark:border-red-700' },
}

function formatDateTime(isoStr: string): string {
  try {
    return new Date(isoStr).toLocaleString('ko-KR', {
      month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    })
  } catch { return isoStr }
}

export function QualityGateForm({
  shipmentId: _shipmentId,
  checks,
  onUpdate,
  onDispatch,
  isDispatching = false,
  className,
}: QualityGateFormProps) {
  const passCount = checks.filter(c => c.result === 'pass').length
  const allPass = checks.length > 0 && checks.every(c => c.result === 'pass')
  const progressPct = checks.length > 0 ? Math.round((passCount / checks.length) * 100) : 0

  return (
    <div className={cn('space-y-4', className)}>
      {!allPass && checks.length > 0 && (
        <AlertBanner message="미완료 검사 항목이 있어 출하를 진행할 수 없습니다." />
      )}

      {checks.length === 0 && (
        <div className="text-center py-8 text-sm text-muted-foreground">
          등록된 품질 검사 항목이 없습니다.
        </div>
      )}

      {checks.map(check => {
        const resultConfig = RESULT_CONFIG[check.result as keyof typeof RESULT_CONFIG] ?? RESULT_CONFIG.pending

        return (
          <div key={check.id} className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-bold text-muted-foreground bg-muted px-2 py-0.5 rounded">
                    {CHECK_TYPE_LABEL[check.check_type] ?? check.check_type}
                  </span>
                  <span className="text-sm font-medium">{check.item_name}</span>
                </div>
                {check.standard && (
                  <p className="text-xs text-muted-foreground">기준: {check.standard}</p>
                )}
              </div>

              <span className={cn(
                'text-xs font-semibold px-2.5 py-1 rounded-full border shrink-0',
                resultConfig.className
              )}>
                {resultConfig.label}
              </span>
            </div>

            {check.inspector_name && (
              <p className="text-xs text-muted-foreground mt-1">
                검사자: {check.inspector_name}
                {check.checked_at && <span className="ml-2">{formatDateTime(check.checked_at)}</span>}
              </p>
            )}

            {check.result === 'pending' && (
              <div className="flex gap-2 mt-3">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs border-green-400 text-green-700 hover:bg-green-50"
                  onClick={() => onUpdate(check.id, 'pass')}
                >
                  PASS
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs border-red-400 text-red-600 hover:bg-red-50"
                  onClick={() => onUpdate(check.id, 'fail')}
                >
                  FAIL
                </Button>
              </div>
            )}
          </div>
        )
      })}

      {checks.length > 0 && (
        <div className="rounded-lg border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">진행 현황</span>
            <span className="text-muted-foreground">{passCount} / {checks.length} 완료</span>
          </div>

          <div className="relative h-2 rounded-full bg-muted overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-500',
                allPass ? 'bg-green-500' : progressPct > 0 ? 'bg-blue-500' : 'bg-gray-300'
              )}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <Button
            className="w-full"
            disabled={!allPass || isDispatching}
            onClick={onDispatch}
          >
            {isDispatching ? '출하 처리 중...' : '출하 실행'}
          </Button>
        </div>
      )}
    </div>
  )
}
