'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import type { StatusType } from '@/types/mes'

interface ProgressBarProps {
  value: number
  status?: StatusType
  showLabel?: boolean
  animate?: boolean
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const STATUS_COLORS: Record<StatusType, string> = {
  normal:   'bg-[var(--color-mes-normal)]',
  warning:  'bg-[var(--color-mes-warning)]',
  critical: 'bg-[var(--color-mes-critical)]',
  info:     'bg-[var(--color-mes-info)]',
  approved: 'bg-green-500',
  pending:  'bg-gray-400',
}

const SIZE_CLASSES: Record<string, string> = {
  sm: 'h-1.5',
  md: 'h-2.5',
  lg: 'h-4',
}

export function ProgressBar({ value, status = 'normal', showLabel = true, animate = true, size = 'md', className }: ProgressBarProps) {
  const [displayed, setDisplayed] = useState(animate ? 0 : value)
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    if (!animate) { setDisplayed(value); return }
    const start = performance.now()
    const duration = 800
    const step = (now: number) => {
      const pct = Math.min((now - start) / duration, 1)
      setDisplayed(Math.round(pct * value))
      if (pct < 1) rafRef.current = requestAnimationFrame(step)
    }
    rafRef.current = requestAnimationFrame(step)
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current) }
  }, [value, animate])

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div className={cn('flex-1 rounded-full bg-muted overflow-hidden', SIZE_CLASSES[size])}>
        <div
          className={cn('h-full rounded-full transition-none', STATUS_COLORS[status])}
          style={{ width: `${Math.min(displayed, 100)}%` }}
          role="progressbar"
          aria-valuenow={displayed}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
      {showLabel && (
        <span className="text-xs font-medium text-muted-foreground w-9 text-right">{displayed}%</span>
      )}
    </div>
  )
}
