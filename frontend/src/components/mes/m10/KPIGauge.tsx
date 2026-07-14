'use client'
import { RadialBarChart, RadialBar, PolarAngleAxis, ResponsiveContainer } from 'recharts'
import { cn } from '@/lib/utils'

interface KPIGaugeProps {
  label: string
  value: number
  target: number
  unit?: string
  inverse?: boolean  // true = 낮을수록 좋음 (불량률, 리드타임)
  className?: string
}

export function KPIGauge({
  label, value, target, unit = '%', inverse = false, className,
}: KPIGaugeProps) {
  const pct = inverse
    ? Math.min(100, target > 0 ? (target / Math.max(value, 0.01)) * 100 : 0)
    : Math.min(100, target > 0 ? (value / target) * 100 : 0)

  const color =
    pct >= 90 ? '#22c55e'   // green-500
    : pct >= 70 ? '#f59e0b' // amber-500
    : '#ef4444'             // red-500

  const data = [{ value: pct, fill: color }]

  return (
    <div className={cn('flex flex-col items-center gap-1', className)}>
      <div className="relative w-32 h-32">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            cx="50%" cy="50%"
            innerRadius="65%" outerRadius="90%"
            startAngle={220} endAngle={-40}
            data={data}
          >
            <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
            <RadialBar
              dataKey="value"
              cornerRadius={4}
              background={{ fill: '#e5e7eb' }}
            />
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-bold" style={{ color }}>
            {value.toLocaleString()}
          </span>
          <span className="text-xs text-gray-500">{unit}</span>
        </div>
      </div>
      <div className="text-center">
        <p className="text-sm font-medium text-gray-700">{label}</p>
        <p className="text-xs text-gray-400">
          목표: {target.toLocaleString()}{unit}
        </p>
      </div>
    </div>
  )
}
