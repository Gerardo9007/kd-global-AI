'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { ChartBuilder } from '@/components/mes/m8/ChartBuilder'
import { useVisualization } from '@/lib/api/endpoints/data-mgmt'
import type { ChartType } from '@/components/mes/m8/ChartBuilder'

const METRIC_OPTIONS = [
  { value: 'inventory', label: '입고 추이' },
  { value: 'shipment', label: '출하 추이' },
  { value: 'process', label: '공정 실적' },
]

const PERIOD_OPTIONS = [
  { value: '7d', label: '7일' },
  { value: '30d', label: '30일' },
  { value: '90d', label: '90일' },
]

const CHART_TYPES: { value: ChartType; label: string }[] = [
  { value: 'line', label: '라인' },
  { value: 'bar', label: '바' },
  { value: 'pie', label: '파이' },
  { value: 'scatter', label: '산점도' },
  { value: 'heatmap', label: '히트맵' },
]

export default function DataVisualizationPage() {
  const [metric, setMetric] = useState('inventory')
  const [period, setPeriod] = useState('30d')
  const [chartType, setChartType] = useState<ChartType>('bar')

  const { data: vizData, isLoading } = useVisualization({ metric, period, aggregation: 'daily' })

  const chartData = (vizData?.data ?? []) as Record<string, unknown>[]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="데이터시각화"
        subtitle="다양한 그래프·대시보드로 데이터 트렌드 시각화 및 의사결정 인사이트 제공"
      />

      {/* 필터 패널 */}
      <div className="rounded-lg border bg-white p-4 flex flex-wrap gap-4 items-center">
        <div>
          <p className="text-xs text-gray-500 mb-1">지표</p>
          <div className="flex gap-1">
            {METRIC_OPTIONS.map(m => (
              <button
                key={m.value}
                onClick={() => setMetric(m.value)}
                className={`px-3 py-1.5 text-sm rounded border transition-colors ${
                  metric === m.value
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-700 border-gray-300 hover:border-blue-400'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs text-gray-500 mb-1">기간</p>
          <div className="flex gap-1">
            {PERIOD_OPTIONS.map(p => (
              <button
                key={p.value}
                onClick={() => setPeriod(p.value)}
                className={`px-3 py-1.5 text-sm rounded border transition-colors ${
                  period === p.value
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-700 border-gray-300 hover:border-blue-400'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs text-gray-500 mb-1">차트 유형</p>
          <div className="flex gap-1">
            {CHART_TYPES.map(ct => (
              <button
                key={ct.value}
                onClick={() => setChartType(ct.value)}
                className={`px-3 py-1.5 text-sm rounded border transition-colors ${
                  chartType === ct.value
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-700 border-gray-300 hover:border-blue-400'
                }`}
              >
                {ct.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 메인 차트 */}
      <div className="rounded-lg border bg-white p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-gray-800">
            {METRIC_OPTIONS.find(m => m.value === metric)?.label ?? metric}
            <span className="ml-2 text-sm font-normal text-gray-400">
              ({PERIOD_OPTIONS.find(p => p.value === period)?.label})
            </span>
          </h3>
          {isLoading && (
            <span className="text-xs text-blue-500 animate-pulse">로딩 중...</span>
          )}
        </div>
        {isLoading ? (
          <div className="h-80 bg-gray-50 rounded animate-pulse" />
        ) : (
          <ChartBuilder
            data={chartData}
            chartType={chartType}
            xKey="label"
            yKey="value"
            height={320}
          />
        )}
      </div>

      {/* 요약 통계 */}
      {!isLoading && chartData.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            {
              label: '총합',
              value: chartData.reduce((s, d) => s + Number(d.value ?? 0), 0).toLocaleString(),
            },
            {
              label: '평균',
              value: (
                chartData.reduce((s, d) => s + Number(d.value ?? 0), 0) / chartData.length
              ).toFixed(1),
            },
            {
              label: '최대',
              value: Math.max(...chartData.map(d => Number(d.value ?? 0))).toLocaleString(),
            },
            {
              label: '최소',
              value: Math.min(...chartData.map(d => Number(d.value ?? 0))).toLocaleString(),
            },
          ].map(stat => (
            <div key={stat.label} className="rounded-lg border bg-white p-4 text-center">
              <p className="text-xs text-gray-500 mb-1">{stat.label}</p>
              <p className="text-xl font-bold text-gray-900">{stat.value}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
