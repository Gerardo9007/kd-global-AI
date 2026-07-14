'use client'

import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'

export type ChartType = 'line' | 'bar' | 'pie' | 'scatter' | 'heatmap'

interface Props {
  data: Record<string, unknown>[]
  chartType: ChartType
  xKey: string
  yKey: string
  height?: number
  title?: string
}

const COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#06b6d4',
  '#f97316',
  '#84cc16',
]

export function ChartBuilder({ data, chartType, xKey, yKey, height = 320, title }: Props) {
  if (!data || data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-gray-400 text-sm"
        style={{ height }}
      >
        데이터가 없습니다
      </div>
    )
  }

  if (chartType === 'line') {
    return (
      <div>
        {title && <p className="text-sm font-medium text-gray-700 mb-2">{title}</p>}
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={data} margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Line
              type="monotone"
              dataKey={yKey}
              stroke={COLORS[0]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    )
  }

  if (chartType === 'bar') {
    return (
      <div>
        {title && <p className="text-sm font-medium text-gray-700 mb-2">{title}</p>}
        <ResponsiveContainer width="100%" height={height}>
          <BarChart data={data} margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Bar dataKey={yKey} fill={COLORS[0]} radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    )
  }

  if (chartType === 'pie') {
    return (
      <div>
        {title && <p className="text-sm font-medium text-gray-700 mb-2">{title}</p>}
        <ResponsiveContainer width="100%" height={height}>
          <PieChart>
            <Pie
              data={data}
              dataKey={yKey}
              nameKey={xKey}
              cx="50%"
              cy="50%"
              outerRadius={Math.min(height / 2 - 20, 120)}
              label={({ name, percent }) =>
                `${name} ${((percent ?? 0) * 100).toFixed(0)}%`
              }
            >
              {data.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </div>
    )
  }

  if (chartType === 'scatter') {
    return (
      <div>
        {title && <p className="text-sm font-medium text-gray-700 mb-2">{title}</p>}
        <ResponsiveContainer width="100%" height={height}>
          <ScatterChart margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey={xKey} name={xKey} tick={{ fontSize: 11 }} />
            <YAxis dataKey={yKey} name={yKey} tick={{ fontSize: 11 }} />
            <Tooltip cursor={{ strokeDasharray: '3 3' }} />
            <Scatter data={data} fill={COLORS[0]} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    )
  }

  if (chartType === 'heatmap') {
    // 히트맵: 간이 구현 (테이블 형태로 색상 표현)
    const values = data.map(d => Number(d[yKey] ?? 0))
    const minVal = Math.min(...values)
    const maxVal = Math.max(...values)
    const range = maxVal - minVal || 1

    return (
      <div>
        {title && <p className="text-sm font-medium text-gray-700 mb-2">{title}</p>}
        <div
          className="flex flex-wrap gap-1 overflow-auto"
          style={{ maxHeight: height }}
        >
          {data.map((d, i) => {
            const val = Number(d[yKey] ?? 0)
            const intensity = (val - minVal) / range
            const blue = Math.round(intensity * 200)
            return (
              <div
                key={i}
                title={`${String(d[xKey])}: ${val}`}
                className="flex items-center justify-center text-xs rounded"
                style={{
                  width: 40,
                  height: 40,
                  backgroundColor: `rgba(59, 130, ${246 - blue}, ${0.2 + intensity * 0.8})`,
                  color: intensity > 0.6 ? '#fff' : '#374151',
                  fontSize: 10,
                }}
              >
                {val}
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className="text-gray-400 text-center py-8 text-sm">
      차트 유형 미지원: {chartType}
    </div>
  )
}
