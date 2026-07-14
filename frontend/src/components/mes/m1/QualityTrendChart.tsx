'use client'

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts'
import type { QualityTrendItem } from '@/lib/api/endpoints/dashboard'

interface QualityTrendChartProps {
  data:       QualityTrendItem[]
  threshold?: number
  height?:    number
  loading?:   boolean
}

function normalise(item: QualityTrendItem) {
  return {
    label:      item.label ?? item.dt ?? '',
    defect_rate: item.defect_rate ?? item.value ?? 0,
  }
}

export function QualityTrendChart({ data, threshold, height = 200, loading }: QualityTrendChartProps) {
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
        품질 데이터가 없습니다.
      </div>
    )
  }

  const chartData = data.map(normalise)

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={chartData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} unit="%" domain={[0, 'auto']} />
        <Tooltip formatter={(v: number) => [`${v.toFixed(2)}%`, '불량률']} />
        <Line
          dataKey="defect_rate"
          stroke="#3b82f6"
          strokeWidth={2}
          dot={{ fill: '#3b82f6', r: 3 }}
          activeDot={{ r: 5 }}
          name="불량률"
        />
        {threshold !== undefined && (
          <ReferenceLine
            y={threshold}
            stroke="#ef4444"
            strokeDasharray="4 4"
            label={{ value: `기준 ${threshold}%`, fontSize: 10, fill: '#ef4444' }}
          />
        )}
      </LineChart>
    </ResponsiveContainer>
  )
}
