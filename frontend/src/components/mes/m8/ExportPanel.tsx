'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useCreateExport } from '@/lib/api/endpoints/data-mgmt'
import type { ExportRequest } from '@/lib/api/endpoints/data-mgmt'

interface Props {
  queryParams: Record<string, unknown>
  totalRows: number
}

const MAX_ROWS = 50_000

export function ExportPanel({ queryParams, totalRows }: Props) {
  const [format, setFormat] = useState<'xlsx' | 'csv'>('xlsx')
  const exportMutation = useCreateExport()

  const effectiveRows = Math.min(totalRows, MAX_ROWS)

  function handleExport() {
    const params: ExportRequest = {
      query_params: queryParams,
      format,
      columns: [],
    }
    exportMutation.mutate(params)
  }

  return (
    <div className="space-y-4 p-4 bg-white rounded-lg border">
      <h3 className="font-semibold text-gray-800">데이터 내보내기</h3>

      <div className="flex items-start gap-6">
        {/* 행 수 표시 */}
        <div>
          <p className="text-sm text-gray-500 mb-1">내보낼 행 수</p>
          <p className="text-2xl font-bold text-gray-900">
            {effectiveRows.toLocaleString()}
          </p>
          {totalRows > MAX_ROWS && (
            <p className="text-xs text-orange-500 mt-1">
              최대 {MAX_ROWS.toLocaleString()}행까지 내보내기 가능
            </p>
          )}
          {totalRows === 0 && (
            <p className="text-xs text-gray-400 mt-1">검색 결과가 없습니다</p>
          )}
        </div>

        {/* 포맷 선택 */}
        <div>
          <p className="text-sm text-gray-500 mb-1">파일 형식</p>
          <div className="flex gap-2">
            {(['xlsx', 'csv'] as const).map(f => (
              <button
                key={f}
                onClick={() => setFormat(f)}
                className={cn(
                  'px-4 py-2 rounded border text-sm font-medium transition-colors',
                  format === f
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-700 border-gray-300 hover:border-blue-400',
                )}
              >
                .{f}
              </button>
            ))}
          </div>
        </div>
      </div>

      <Button
        onClick={handleExport}
        disabled={exportMutation.isPending || totalRows === 0}
        className="w-full sm:w-auto"
      >
        {exportMutation.isPending ? '파일 준비 중...' : `${format.toUpperCase()} 다운로드`}
      </Button>

      {/* 완료 후 다운로드 링크 */}
      {exportMutation.isSuccess && exportMutation.data?.file_url && (
        <div className="p-3 bg-green-50 rounded border border-green-200">
          <p className="text-sm text-green-700 mb-1">
            파일이 준비되었습니다 ({exportMutation.data.row_count?.toLocaleString()}행)
          </p>
          <a
            href={exportMutation.data.file_url}
            download
            className="text-blue-600 underline text-sm hover:text-blue-800"
          >
            파일 다운로드 (7일 유효)
          </a>
        </div>
      )}

      {exportMutation.isError && (
        <p className="text-sm text-red-500">
          내보내기에 실패했습니다. 다시 시도해주세요.
        </p>
      )}
    </div>
  )
}
