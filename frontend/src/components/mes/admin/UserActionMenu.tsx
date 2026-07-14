'use client'

import { useState } from 'react'
import { MoreHorizontal, Pencil, KeyRound, Lock, Unlock, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'

interface Props {
  userId: string
  userName: string
  status: string
  onEdit?: (userId: string) => void
  onResetPassword?: (userId: string) => Promise<void>
  onToggleLock?: (userId: string, currentStatus: string) => Promise<void>
  onDelete?: (userId: string) => Promise<void>
}

type PendingAction = 'resetPassword' | 'delete' | null

export default function UserActionMenu({
  userId,
  userName,
  status,
  onEdit,
  onResetPassword,
  onToggleLock,
  onDelete,
}: Props) {
  const [isLoading, setIsLoading] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<PendingAction>(null)

  const handleEdit = () => onEdit?.(userId)

  const handleToggleLock = async () => {
    if (!onToggleLock) return
    setIsLoading('toggleLock')
    try {
      await onToggleLock(userId, status)
    } finally {
      setIsLoading(null)
    }
  }

  const handleConfirm = async () => {
    if (!pendingAction) return
    setIsLoading(pendingAction)
    setPendingAction(null)
    try {
      if (pendingAction === 'resetPassword') await onResetPassword?.(userId)
      else if (pendingAction === 'delete') await onDelete?.(userId)
    } finally {
      setIsLoading(null)
    }
  }

  const isLocked = status === 'locked'

  const confirmTitle =
    pendingAction === 'resetPassword' ? '비밀번호 초기화' : '사용자 삭제'
  const confirmMessage =
    pendingAction === 'resetPassword'
      ? `${userName} 사용자의 비밀번호를 초기화하시겠습니까?`
      : `${userName} 사용자를 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.`

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            disabled={isLoading !== null}
            aria-label="사용자 작업 메뉴"
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={handleEdit} disabled={!onEdit}>
            <Pencil className="size-4" />
            수정
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => onResetPassword && setPendingAction('resetPassword')}
            disabled={!onResetPassword || isLoading === 'resetPassword'}
          >
            <KeyRound className="size-4" />
            {isLoading === 'resetPassword' ? '처리 중...' : '비밀번호 초기화'}
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={handleToggleLock}
            disabled={!onToggleLock || isLoading === 'toggleLock'}
          >
            {isLocked ? <Unlock className="size-4" /> : <Lock className="size-4" />}
            {isLoading === 'toggleLock'
              ? '처리 중...'
              : isLocked
                ? '잠금 해제'
                : '계정 잠금'}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={() => onDelete && setPendingAction('delete')}
            disabled={!onDelete || isLoading === 'delete'}
            variant="destructive"
            className="text-red-600 focus:text-red-600"
          >
            <Trash2 className="size-4" />
            {isLoading === 'delete' ? '삭제 중...' : '삭제'}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={pendingAction !== null} onOpenChange={(open) => !open && setPendingAction(null)}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{confirmTitle}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{confirmMessage}</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingAction(null)}>
              취소
            </Button>
            <Button
              variant={pendingAction === 'delete' ? 'destructive' : 'default'}
              onClick={handleConfirm}
            >
              확인
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
