'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { useValidateDataset } from '@/lib/api/endpoints/data-mgmt'
import type { AIDataset } from '@/lib/api/endpoints/data-mgmt'

interface Props {
  datasets: AIDataset[]
  isLoading?: boolean
}

const STATUS_MAP: Record<string, { label: string; className: string }> = {
  draft: { label: '초안', className: 'bg-gray-100 text-gray-600' },
  validated: { label: '검증완료', className: 'bg-green-100 text-green-700' },
  needs_review: { label: '검토필요', className: 'bg-yellow-100 text-yellow-700' },
  failed: { label: '실패', className: 'bg-red-100 text-red-700' },
}

function QualityBar({ value, label }: { value?: number; label: string }) {
  if (value == null) return <span className="text-gray-300 text-xs">-</span>
  const color = value >= 90 ? 'bg-green-500' : value >= 75 ? 'bg-yellow-400' : 'bg-red-400'
  return (
    <div className="flex items-center gap-2 min-w-[120px]">
      <div className="flex-1 bg-gray-100 rounded-full h-1.5 overflow-hidden">
        <div className={cn('h-full rounded-full', color)} style={{ width: `${value}%` }} />
      </div>
      <span className="text-xs text-gray-600 w-10 text-right">{value.toFixed(1)}%</span>
    </div>
  )
}

export function TrainingDataTable({ datasets, isLoading }: Props) {
  const [validatingId, setValidatingId] = useState<string | null>(null)
  const validateMutation = useValidateDataset()

  function handleValidate(id: string) {
    setValidatingId(id)
    validateMutation.mutate(id, {
      onSettled: () => setValidatingId(null),
    })
  }

  if (isLoading) {
    return (
      <div className="animate-pulse space-y-2">
        {[1, 2, 3].map(i => (
          <div key={i} className="h-12 bg-gray-100 rounded" />
        ))}
      </div>
    )
  }

  if (!datasets || datasets.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400 text-sm">
        등록된 AI 학습 데이터셋이 없습니다
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 border-b">
          <tr>
            <th className="px-4 py-3 text-left font-medium text-gray-600">데이터셋명</th>
            <th className="px-4 py-3 text-left font-medium text-gray-600">버전</th>
            <th className="px-4 py-3 text-left font-medium text-gray-600">모듈</th>
            <th className="px-4 py-3 text-right font-medium text-gray-600">행 수</th>
            <th className="px-4 py-3 text-left font-medium text-gray-600">정확성</th>
            <th className="px-4 py-3 text-left font-medium text-gray-600">정합성</th>
            <th className="px-4 py-3 text-left font-medium text-gray-600">연계성</th>
            <th className="px-4 py-3 text-left font-medium text-gray-600">상태</th>
            <th className="px-4 py-3 text-center font-medium text-gray-600">작업</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {datasets.map(ds => {
            const statusInfo = STATUS_MAP[ds.status] ?? { label: ds.status, className: 'bg-gray-100 text-gray-600' }
            const isValidating = validatingId === ds.id && validateMutation.isPending
            return (
              <tr key={ds.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 font-medium text-gray-900">{ds.name}</td>
                <td className="px-4 py-3 text-gray-500">{ds.version}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {(ds.module_scope ?? []).map(m => (
                      <span key={m} className="px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded text-xs">
                        {m.toUpperCase()}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-3 text-right text-gray-700">
                  {ds.row_count?.toLocaleString() ?? '-'}
                </td>
                <td className="px-4 py-3">
                  <QualityBar value={ds.accuracy} label="정확성" />
                </td>
                <td className="px-4 py-3">
                  <QualityBar value={ds.consistency} label="정합성" />
                </td>
                <td className="px-4 py-3">
                  <QualityBar value={ds.linkage} label="연계성" />
                </td>
                <td className="px-4 py-3">
                  <span className={cn('px-2 py-1 rounded text-xs font-medium', statusInfo.className)}>
                    {statusInfo.label}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleValidate(ds.id)}
                    disabled={isValidating}
                    className="text-xs"
                  >
                    {isValidating ? '검증 중...' : '품질 검증'}
                  </Button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
