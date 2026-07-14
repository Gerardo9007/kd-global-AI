'use client'

import { useEffect } from 'react'
import { useLNB } from '@/hooks/use-lnb'
import { GNB } from './GNB'
import { LNB } from './LNB'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useAuthStore } from '@/stores/auth.store'
import type { MESUser } from '@/types/mes'

interface ShellProps {
  children: React.ReactNode
  user?: MESUser
  criticalAlarmCount?: number
  notificationCount?: number
}

const DEFAULT_USER: MESUser = {
  id: '1',
  name: '관리자',
  role: '시스템관리자',
  initials: '관',
  modulePermissions: ['M1','M2','M3','M4','M5','M6','M7','M8','M9','M10'],
}

export function Shell({ children, user = DEFAULT_USER, criticalAlarmCount, notificationCount }: ShellProps) {
  const { collapsed, toggle } = useLNB()
  const { user: authUser, login } = useAuthStore()

  // 인증 미구현 단계: auth store가 비어있으면 관리자 권한으로 초기화
  useEffect(() => {
    if (!authUser) {
      login('dev-token', {
        user_id: user.id,
        employee_no: 'EMP001',
        name: user.name,
        roles: ['admin'],
      })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <TooltipProvider>
      <div
        className="mes-shell"
        style={{
          gridTemplateColumns: `${collapsed ? 'var(--mes-lnb-width-collapsed)' : 'var(--mes-lnb-width)'} 1fr`,
        }}
      >
        <GNB
          user={user}
          criticalAlarmCount={criticalAlarmCount}
          notificationCount={notificationCount}
          onLNBToggle={toggle}
        />
        <LNB collapsed={collapsed} />
        <main className="mes-content-area p-6 min-h-[calc(100vh-var(--mes-gnb-height))] overflow-x-hidden">
          {children}
        </main>
      </div>
    </TooltipProvider>
  )
}
