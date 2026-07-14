'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { BarChart } from '@/components/mes/data/BarChart'
import { AlertBanner } from '@/components/mes/feedback/AlertBanner'
import m3Data from '@/mocks/data/m3.json'

type Quotation = typeof m3Data.quotations[number]

const PROCESS_COSTS = [
  { label: '재료비',   value: 42 },
  { label: '가공비',   value: 28 },
  { label: '용접비',   value: 14 },
  { label: '표면처리', value: 8  },
  { label: '검사비',   value: 5  },
  { label: '기타',     value: 3  },
]

const ACCURACY_TREND = [
  { label: '1월', value: 87.2 },
  { label: '2월', value: 88.5 },
  { label: '3월', value: 90.1 },
  { label: '4월', value: 91.8 },
  { label: '5월', value: 93.4 },
  { label: '6월', value: 94.7 },
]

export default function MLAnalysisPage() {
  const [allQuotes] = useState<Quotation[]>(m3Data.quotations as Quotation[])

  const withAccuracy = allQuotes.filter(q => q.accuracy !== null)
  const avgAccuracy = withAccuracy.length > 0
    ? (withAccuracy.reduce((a, q) => a + Number(q.accuracy), 0) / withAccuracy.length).toFixed(1)
    : '0'
  const highAccuracy = withAccuracy.filter(q => q.accuracy_status === 'high').length
  const totalCost = allQuotes.reduce((a, q) => a + q.total, 0)

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="ML분석"
        subtitle="과거 견적·생산 데이터 학습으로 원가 패턴 분석 및 모델 지속 개선"
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard title="학습 견적 수"  value={allQuotes.length}     unit="건" status="normal" />
        <SummaryCard title="평균 정확도"   value={Number(avgAccuracy)}  unit="%" status="normal" />
        <SummaryCard title="고정확도 비율" value={withAccuracy.length > 0 ? Math.round(highAccuracy / withAccuracy.length * 100) : 0} unit="%" status="normal" />
        <SummaryCard title="총 견적금액"   value={Math.round(totalCost / 10000)} unit="만원" status="info" />
      </div>

      <AlertBanner message="XGBoost 모델은 승인 완료된 견적 데이터를 기반으로 매주 재학습됩니다. 현재 모델 버전: v2.3.1 (2026-06-01 학습)" />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-sm font-semibold">공정별 원가 비중 (%)</h2>
          <BarChart data={PROCESS_COSTS} height={220} unit="%" />
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-sm font-semibold">월별 AI 정확도 추이 (%)</h2>
          <BarChart data={ACCURACY_TREND} height={220} unit="%" />
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <h2 className="text-sm font-semibold">견적별 정확도 현황</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="px-3 py-2 text-left font-medium text-muted-foreground">견적번호</th>
                <th className="px-3 py-2 text-left font-medium text-muted-foreground">고객사</th>
                <th className="px-3 py-2 text-right font-medium text-muted-foreground">견적금액</th>
                <th className="px-3 py-2 text-center font-medium text-muted-foreground">AI 정확도</th>
                <th className="px-3 py-2 text-center font-medium text-muted-foreground">정확도 등급</th>
                <th className="px-3 py-2 text-center font-medium text-muted-foreground">BOM 상태</th>
              </tr>
            </thead>
            <tbody>
              {allQuotes.map(q => (
                <tr key={q.id} className="border-b border-border last:border-0 hover:bg-muted/20">
                  <td className="px-3 py-2 font-mono text-xs">{q.quote_no}</td>
                  <td className="px-3 py-2">{q.customer_name}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {q.total > 0 ? q.total.toLocaleString('ko-KR') + '원' : '—'}
                  </td>
                  <td className="px-3 py-2 text-center tabular-nums">
                    {q.accuracy !== null ? `${q.accuracy}%` : '—'}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {q.accuracy_status ? (
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        q.accuracy_status === 'high'   ? 'bg-green-100 text-green-700' :
                        q.accuracy_status === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                        'bg-red-100 text-red-700'
                      }`}>
                        {q.accuracy_status === 'high' ? '높음' : q.accuracy_status === 'medium' ? '보통' : '낮음'}
                      </span>
                    ) : '—'}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${
                      q.bom_status === 'generated' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'
                    }`}>
                      {q.bom_status === 'generated' ? '생성완료' : '미생성'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
