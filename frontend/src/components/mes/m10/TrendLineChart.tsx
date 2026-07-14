'use client'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ReferenceLine, ResponsiveContainer,
} from 'recharts'
import type { TrendPoint } from '@/lib/api/endpoints/kpi'

interface TrendLineChartProps {
  series: TrendPoint[]
  target?: number | null
  label?: string
  unit?: string
  color?: string
  height?: number
}

export function TrendLineChart({
  series,
  target,
  label = 'KPI',
  unit = '%',
  color = '#3b82f6',
  height = 280,
}: TrendLineChartProps) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={series} margin={{ top: 8, right: 24, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
        <YAxis unit={unit} tick={{ fontSize: 11 }} />
        <Tooltip
          formatter={(v: number) => [`${v}${unit}`, label]}
        />
        <Legend />
        {target != null && (
          <ReferenceLine
            y={target}
            stroke="#ef4444"
            strokeDasharray="6 3"
            label={{
              value: `목표 ${target}${unit}`,
              position: 'insideTopRight',
              fontSize: 11,
              fill: '#ef4444',
            }}
          />
        )}
        <Line
          type="monotone"
          dataKey="value"
          name={label}
          stroke={color}
          strokeWidth={2}
          dot={{ r: 3 }}
          activeDot={{ r: 5 }}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}
