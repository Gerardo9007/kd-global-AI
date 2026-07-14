'use client'

import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  ReferenceLine, CartesianGrid,
} from 'recharts'

interface Props {
  data: { label: string; value: number }[]
  threshold?: number
  unit?: string
  height?: number
  color?: string
}

export function LineChartInner({ data, threshold, unit = '', height = 180, color = '#2563EB' }: Props) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.5} />
        <XAxis dataKey="label" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={v => `${v}${unit}`} />
        <Tooltip
          formatter={(v) => [`${v}${unit}`, '']}
          labelStyle={{ fontSize: 11 }}
          contentStyle={{ fontSize: 11, borderRadius: 8 }}
        />
        {threshold !== undefined && (
          <ReferenceLine y={threshold} stroke="#DC2626" strokeDasharray="4 2" label={{ value: `기준 ${threshold}${unit}`, fill: '#DC2626', fontSize: 10 }} />
        )}
        <Line dataKey="value" stroke={color} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
      </LineChart>
    </ResponsiveContainer>
  )
}
