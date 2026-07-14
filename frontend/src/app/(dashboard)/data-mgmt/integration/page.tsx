'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useErpStatus, useTriggerErpSync } from '@/lib/api/endpoints/data-mgmt'

const STATUS_COLORS: Record<string, string> = {
  completed: 'text-green-600',
  running: 'text-blue-600',
  failed: 'text-red-600',
}

const STATUS_LABELS: Record<string, string> = {
  completed: '완료',
  running: '진행 중',
  failed: '실패',
}

function formatDate(ts?: string | null): string {
  if (!ts) return '-'
  try {
    return new Date(ts).toLocaleString('ko-KR')
  } catch {
    return ts
  }
}

export default function DataIntegrationPage() {
  const { data: erpStatus, isLoading, refetch } = useErpStatus()
  const syncMutation = useTriggerErpSync()
  const [syncStarted, setSyncStarted] = useState(false)

  function handleSync() {
    syncMutation.mutate(undefined, {
      onSuccess: () => {
        setSyncStarted(true)
        setTimeout(() => {
          void refetch()
          setSyncStarted(false)
        }, 3000)
      },
    })
  }

  const lastSync = erpStatus?.last_sync
  const errors = erpStatus?.errors ?? []

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="데이터통합관리"
        subtitle="ERP·IoT·공정 데이터를 통합하여 Digital Thread 단일 저장소 구축"
      />

      {/* ERP 동기화 상태 카드 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-lg border bg-white p-4">
          <p className="text-sm text-gray-500 mb-1">마지막 동기화</p>
          <p className="text-lg font-semibold text-gray-900">
            {isLoading ? '로딩 중...' : formatDate(lastSync?.synced_at)}
          </p>
          <p className={cn('text-sm font-medium mt-1', STATUS_COLORS[lastSync?.status ?? ''] ?? 'text-gray-500')}>
            {STATUS_LABELS[lastSync?.status ?? ''] ?? '-'}
          </p>
        </div>

        <div className="rounded-lg border bg-white p-4">
          <p className="text-sm text-gray-500 mb-1">동기화 결과</p>
          {lastSync ? (
            <div className="space-y-1">
              <p className="text-sm">
                <span className="text-gray-400">전체:</span>{' '}
                <span className="font-medium">{lastSync.total_count.toLocaleString()}건</span>
              </p>
              <p className="text-sm">
                <span className="text-gray-400">성공:</span>{' '}
                <span className="font-medium text-green-600">{lastSync.success_count.toLocaleString()}건</span>
              </p>
              <p className="text-sm">
                <span className="text-gray-400">오류:</span>{' '}
                <span className={cn('font-medium', lastSync.error_count > 0 ? 'text-red-500' : 'text-gray-600')}>
                  {lastSync.error_count}건
                </span>
              </p>
            </div>
          ) : (
            <p className="text-gray-400 text-sm">동기화 이력 없음</p>
          )}
        </div>

        <div className="rounded-lg border bg-white p-4 flex flex-col justify-between">
          <div>
            <p className="text-sm text-gray-500 mb-1">소요 시간</p>
            <p className="text-lg font-semibold text-gray-900">
              {lastSync?.duration_sec != null ? `${lastSync.duration_sec.toFixed(1)}초` : '-'}
            </p>
            <p className="text-xs text-gray-400 mt-1">
              트리거: {lastSync?.triggered_by ?? '-'}
            </p>
          </div>
          <Button
            onClick={handleSync}
            disabled={syncMutation.isPending || syncStarted}
            className="mt-3 w-full"
          >
            {syncMutation.isPending || syncStarted ? '동기화 중...' : '수동 동기화'}
          </Button>
        </div>
      </div>

      {/* 동기화 시작 알림 */}
      {syncStarted && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-700">
          ERP 동기화가 시작되었습니다. 완료까지 수십 초가 소요될 수 있습니다.
        </div>
      )}

      {/* 오류 로그 */}
      {errors.length > 0 && (
        <div className="rounded-lg border bg-white p-4">
          <h3 className="font-semibold text-gray-800 mb-3">동기화 오류 로그 ({errors.length}건)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-3 py-2 text-left font-medium text-gray-600">레코드 ID</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600">필드</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600">오류 유형</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600">원본 값</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600">발생 시각</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {errors.map(err => (
                  <tr key={err.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 font-mono text-xs text-gray-700">{err.record_id ?? '-'}</td>
                    <td className="px-3 py-2 text-gray-600">{err.field_name ?? '-'}</td>
                    <td className="px-3 py-2">
                      <span className="px-2 py-0.5 bg-red-50 text-red-600 rounded text-xs">
                        {err.error_type ?? '-'}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-xs text-gray-500 max-w-[200px] truncate">
                      {err.raw_value ?? '-'}
                    </td>
                    <td className="px-3 py-2 text-gray-400 text-xs">{formatDate(err.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!isLoading && !lastSync && (
        <div className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
          ERP 동기화 이력이 없습니다. 수동 동기화를 실행하거나 스케줄러를 확인하세요.
        </div>
      )}
    </div>
  )
}
