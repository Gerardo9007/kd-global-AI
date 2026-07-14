'use client'

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts'
import type { ProductionChartItem } from '@/lib/api/endpoints/dashboard'

interface ProductionChartProps {
  data:     ProductionChartItem[]
  height?:  number
  loading?: boolean
}

function normalise(item: ProductionChartItem) {
  return {
    name:   item.process_name ?? item.label ?? '',
    actual: item.actual ?? item.value ?? 0,
    target: item.target ?? 0,
  }
}

export function ProductionChart({ data, height = 240, loading }: ProductionChartProps) {
  if (loading) {
    return (
      <div
        className="animate-pulse bg-muted rounded-lg"
        style={{ height }}
      />
    )
  }

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-sm text-muted-foreground rounded-lg border border-dashed"
        style={{ height }}
      >
        생산 데이터가 없습니다.
      </div>
    )
  }

  const chartData = data.map(normalise)

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={chartData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip
          formatter={(value: number, name: string) => [
            value,
            name === 'target' ? '목표' : '실적',
          ]}
        />
        <Legend
          formatter={(value) => (value === 'target' ? '목표' : '실적')}
          wrapperStyle={{ fontSize: 11 }}
        />
        <ReferenceLine y={0} stroke="#000" />
        <Bar dataKey="target" fill="#e5e7eb" name="target" radius={[2, 2, 0, 0]} />
        <Bar dataKey="actual" fill="#3b82f6" name="actual" radius={[2, 2, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}
