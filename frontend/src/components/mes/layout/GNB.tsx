'use client'

import { Bell, Search, Menu } from 'lucide-react'
import { useTheme } from 'next-themes'
import { Button } from '@/components/ui/button'
import type { MESUser } from '@/types/mes'

interface GNBProps {
  user: MESUser
  criticalAlarmCount?: number
  notificationCount?: number
  onLNBToggle?: () => void
}

export function GNB({ user, criticalAlarmCount = 0, notificationCount = 0, onLNBToggle }: GNBProps) {
  const { theme, setTheme } = useTheme()

  return (
    <header
      className="mes-gnb-area sticky top-0 z-50 flex items-center gap-4 px-6"
      style={{ height: 'var(--mes-gnb-height)', background: 'var(--color-mes-primary-dark)', color: 'white' }}
    >
      {/* LNB 토글 */}
      <Button
        variant="ghost"
        size="icon"
        onClick={onLNBToggle}
        className="text-white hover:bg-white/20 shrink-0"
        aria-label="메뉴 토글"
      >
        <Menu size={20} />
      </Button>

      {/* 로고 */}
      <div className="font-bold text-lg whitespace-nowrap">
        경동글로벌텍 MES
      </div>

      {/* 검색 */}
      <div className="flex-1 max-w-[400px] mx-auto relative">
        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-60" />
        <input
          type="search"
          placeholder="모듈·기능 검색..."
          className="w-full pl-8 pr-4 py-1.5 rounded-full text-sm border border-white/25 bg-white/15 text-white placeholder:text-white/60 focus:outline-none focus:bg-white/20"
        />
      </div>

      <div className="ml-auto flex items-center gap-3">
        {/* 위험 알람 배지 */}
        {criticalAlarmCount > 0 && (
          <button
            className="flex items-center gap-1 px-3 py-1 rounded-full text-sm font-semibold animate-pulse-alarm"
            style={{ background: 'var(--color-mes-critical)' }}
          >
            <span>🔴</span>
            <span>위험 {criticalAlarmCount}건</span>
          </button>
        )}

        {/* 알림 */}
        <button className="relative w-9 h-9 flex items-center justify-center rounded-md hover:bg-white/20 transition-colors">
          <Bell size={18} />
          {notificationCount > 0 && (
            <span
              className="absolute top-0.5 right-0.5 min-w-[16px] h-4 rounded-full text-[10px] font-bold flex items-center justify-center px-0.5"
              style={{ background: 'var(--color-mes-critical)', color: 'white' }}
            >
              {notificationCount}
            </span>
          )}
        </button>

        {/* 사용자 */}
        <button className="flex items-center gap-2 px-3 py-1 rounded-md hover:bg-white/20 transition-colors text-sm">
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs"
            style={{ background: 'var(--color-mes-primary-light)' }}
          >
            {user.initials}
          </div>
          <span>{user.name}</span>
        </button>

        {/* 다크모드 토글 */}
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="w-9 h-9 flex items-center justify-center rounded-md hover:bg-white/20 transition-colors text-base"
          aria-label="테마 전환"
        >
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
      </div>
    </header>
  )
}
