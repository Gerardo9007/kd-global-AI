'use client'

import { useState } from 'react'
import { CheckCircle2, XCircle, Clock, Send, RotateCcw, MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type ApprovalAction = 'submit' | 'approve' | 'reject' | 'withdraw'

export interface ApprovalHistoryEntry {
  id: string
  quotation_id: string
  action: string
  actor_id: string
  comment: string | null
  occurred_at: string
}

interface ApprovalFlowProps {
  quoteId: string
  status: string
  history: ApprovalHistoryEntry[]
  currentUserRole?: string
  onAction: (action: ApprovalAction, comment?: string) => Promise<void>
  loading?: boolean
}

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: typeof Clock }> = {
  draft:     { label: '초안',     color: 'text-gray-500 bg-gray-100',    icon: Clock },
  submitted: { label: '검토중',   color: 'text-blue-600 bg-blue-100',    icon: Clock },
  approved:  { label: '승인',     color: 'text-green-600 bg-green-100',  icon: CheckCircle2 },
  rejected:  { label: '반려',     color: 'text-red-600 bg-red-100',      icon: XCircle },
}

const ACTION_CONFIG: Record<string, { label: string; variant: 'default' | 'outline' | 'destructive'; icon: typeof Send }> = {
  submit:   { label: '승인 요청',  variant: 'default',      icon: Send },
  approve:  { label: '승인',       variant: 'default',      icon: CheckCircle2 },
  reject:   { label: '반려',       variant: 'destructive',  icon: XCircle },
  withdraw: { label: '회수',       variant: 'outline',      icon: RotateCcw },
}

const HISTORY_ACTION_CONFIG: Record<string, { label: string; icon: typeof Clock; color: string }> = {
  submit:   { label: '승인 요청',  icon: Send,         color: 'text-blue-600' },
  approve:  { label: '승인',       icon: CheckCircle2, color: 'text-green-600' },
  reject:   { label: '반려',       icon: XCircle,      color: 'text-red-600' },
  withdraw: { label: '회수',       icon: RotateCcw,    color: 'text-gray-600' },
}

function getAvailableActions(status: string, role: string): ApprovalAction[] {
  if (status === 'draft')     return ['submit']
  if (status === 'submitted') {
    if (role === 'system_admin' || role === 'manager') return ['approve', 'reject']
    return ['withdraw']
  }
  if (status === 'rejected') return ['submit']
  return []
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('ko-KR', {
      month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export function ApprovalFlow({
  status,
  history,
  currentUserRole = 'manager',
  onAction,
  loading = false,
}: ApprovalFlowProps) {
  const [comment, setComment] = useState('')
  const [showComment, setShowComment] = useState(false)
  const [pendingAction, setPendingAction] = useState<ApprovalAction | null>(null)

  const statusCfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.draft
  const StatusIcon = statusCfg.icon
  const actions = getAvailableActions(status, currentUserRole)

  async function handleAction(action: ApprovalAction) {
    if (action === 'reject' || action === 'approve') {
      setPendingAction(action)
      setShowComment(true)
      return
    }
    await onAction(action)
  }

  async function confirmWithComment() {
    if (!pendingAction) return
    await onAction(pendingAction, comment.trim() || undefined)
    setComment('')
    setShowComment(false)
    setPendingAction(null)
  }

  return (
    <div className="space-y-4">
      {/* Current status */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4">
        <span className={cn('flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium', statusCfg.color)}>
          <StatusIcon className="h-4 w-4" />
          {statusCfg.label}
        </span>
        <span className="text-sm text-muted-foreground flex-1">
          {status === 'draft' && '초안 상태입니다. 작성 완료 후 승인 요청하세요.'}
          {status === 'submitted' && '승인 검토 중입니다.'}
          {status === 'approved' && '승인 완료된 견적입니다.'}
          {status === 'rejected' && '반려된 견적입니다. 수정 후 재제출하세요.'}
        </span>
      </div>

      {/* Actions */}
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {actions.map(action => {
            const cfg = ACTION_CONFIG[action]
            const Icon = cfg.icon
            return (
              <Button
                key={action}
                variant={cfg.variant}
                size="sm"
                disabled={loading}
                onClick={() => handleAction(action)}
              >
                <Icon className="h-4 w-4 mr-1.5" />
                {cfg.label}
              </Button>
            )
          })}
        </div>
      )}

      {/* Comment input */}
      {showComment && (
        <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
            <span>{pendingAction === 'approve' ? '승인 의견 (선택)' : '반려 사유'}</span>
          </div>
          <textarea
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
            rows={3}
            placeholder={pendingAction === 'reject' ? '반려 사유를 입력하세요.' : '의견을 입력하세요. (선택)'}
            value={comment}
            onChange={e => setComment(e.target.value)}
          />
          <div className="flex gap-2 justify-end">
            <Button size="sm" variant="outline" onClick={() => { setShowComment(false); setPendingAction(null) }}>
              취소
            </Button>
            <Button
              size="sm"
              variant={pendingAction === 'reject' ? 'destructive' : 'default'}
              disabled={loading || (pendingAction === 'reject' && !comment.trim())}
              onClick={confirmWithComment}
            >
              {pendingAction === 'approve' ? '승인 확정' : '반려 확정'}
            </Button>
          </div>
        </div>
      )}

      {/* History timeline */}
      {history.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">결재 이력</p>
          <ul className="space-y-0">
            {history.map((entry, idx) => {
              const cfg = HISTORY_ACTION_CONFIG[entry.action] ?? { label: entry.action, icon: Clock, color: 'text-gray-500' }
              const Icon = cfg.icon
              return (
                <li key={entry.id} className="flex gap-3 relative">
                  {/* vertical line */}
                  {idx < history.length - 1 && (
                    <div className="absolute left-[15px] top-8 bottom-0 w-px bg-border" />
                  )}
                  <div className={cn('mt-1 h-7 w-7 rounded-full border-2 border-background flex items-center justify-center shrink-0 z-10', cfg.color, 'bg-current/10')}>
                    <Icon className={cn('h-3.5 w-3.5', cfg.color)} />
                  </div>
                  <div className="pb-4 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={cn('text-sm font-medium', cfg.color)}>{cfg.label}</span>
                      <span className="text-xs text-muted-foreground">{formatDate(entry.occurred_at)}</span>
                    </div>
                    {entry.comment && (
                      <p className="mt-1 text-sm text-muted-foreground bg-muted/40 rounded px-2 py-1">
                        {entry.comment}
                      </p>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
