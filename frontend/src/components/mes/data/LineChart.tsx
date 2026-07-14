'use client'

import dynamic from 'next/dynamic'
import { cn } from '@/lib/utils'

interface LineChartProps {
  data: { label: string; value: number }[]
  threshold?: number
  unit?: string
  height?: number
  title?: string
  color?: string
  className?: string
}

const RechartsLine = dynamic(() => import('./LineChartInner').then(m => m.LineChartInner), {
  ssr: false,
  loading: () => <div className="animate-pulse bg-muted rounded-xl" style={{ height: 180 }} />,
})

export function LineChart({ data, threshold, unit, height, title, color, className }: LineChartProps) {
  return (
    <div className={cn('rounded-xl border border-border bg-card p-4', className)}>
      {title && <p className="text-sm font-medium text-muted-foreground mb-3">{title}</p>}
      <RechartsLine data={data} threshold={threshold} unit={unit} height={height} color={color} />
    </div>
  )
}
