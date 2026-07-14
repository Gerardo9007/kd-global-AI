'use client'

import dynamic from 'next/dynamic'
import { cn } from '@/lib/utils'

export interface BarChartData {
  label: string
  value: number
  color?: string
}

interface BarChartProps {
  data: BarChartData[]
  height?: number
  title?: string
  unit?: string
  className?: string
}

const RechartsBar = dynamic(() => import('./BarChartInner').then(m => m.BarChartInner), {
  ssr: false,
  loading: () => <div className="animate-pulse bg-muted rounded-xl" style={{ height: 200 }} />,
})

export function BarChart({ data, height = 200, title, unit, className }: BarChartProps) {
  return (
    <div className={cn('rounded-xl border border-border bg-card p-4', className)}>
      {title && <p className="text-sm font-medium text-muted-foreground mb-3">{title}</p>}
      <RechartsBar data={data} height={height} unit={unit} />
    </div>
  )
}
