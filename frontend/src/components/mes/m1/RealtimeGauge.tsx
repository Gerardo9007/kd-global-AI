'use client'

import {
  RadialBarChart,
  RadialBar,
  ResponsiveContainer,
} from 'recharts'

interface RealtimeGaugeProps {
  value:    number   // 0–100
  label?:   string
  height?:  number
}

function getColor(value: number): string {
  if (value >= 80) return '#22c55e'
  if (value >= 60) return '#f59e0b'
  return '#ef4444'
}

export function RealtimeGauge({ value, label, height = 120 }: RealtimeGaugeProps) {
  const color     = getColor(value)
  const chartData = [{ value, fill: color }]

  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height={height}>
        <RadialBarChart
          innerRadius="60%"
          outerRadius="80%"
          data={chartData}
          startAngle={180}
          endAngle={0}
        >
          <RadialBar
            dataKey="value"
            background={{ fill: '#f3f4f6' }}
            cornerRadius={4}
          />
        </RadialBarChart>
      </ResponsiveContainer>

      {/* 중앙 텍스트 오버레이 */}
      <div
        className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none"
        style={{ paddingTop: height * 0.25 }}
      >
        <span
          className="text-xl font-bold tabular-nums"
          style={{ color }}
        >
          {value.toFixed(0)}%
        </span>
        {label && (
          <span className="text-[11px] text-gray-500 mt-0.5 truncate max-w-full px-2 text-center">
            {label}
          </span>
        )}
      </div>
    </div>
  )
}
