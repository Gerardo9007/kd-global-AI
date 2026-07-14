'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { DataSearchBar } from '@/components/mes/m8/DataSearchBar'
import { DigitalThreadTimeline } from '@/components/mes/m8/DigitalThreadTimeline'
import { useDataSearch, useDigitalThread } from '@/lib/api/endpoints/data-mgmt'
import type { SearchFilters, SearchResultItem } from '@/lib/api/endpoints/data-mgmt'

const SOURCE_BADGE: Record<string, string> = {
  receipt: 'bg-blue-50 text-blue-700',
  process: 'bg-green-50 text-green-700',
  shipment: 'bg-orange-50 text-orange-700',
  m2: 'bg-blue-50 text-blue-700',
  m3: 'bg-violet-50 text-violet-700',
  m4: 'bg-orange-50 text-orange-700',
  m5: 'bg-green-50 text-green-700',
}

function formatDate(ts?: string | null): string {
  if (!ts) return '-'
  try {
    return new Date(ts).toLocaleDateString('ko-KR')
  } catch {
    return ts
  }
}

export default function DataSearchPage() {
  const [filters, setFilters] = useState<SearchFilters>({})
  const [selectedLot, setSelectedLot] = useState<string | null>(null)

  const { data: searchResults, isLoading: isSearching } = useDataSearch(filters)
  const { data: thread, isLoading: isThreadLoading } = useDigitalThread(selectedLot)

  function handleRowClick(row: SearchResultItem) {
    if (row.lot_id) {
      setSelectedLot(row.lot_id === selectedLot ? null : row.lot_id)
    }
  }

  const hasFilter = Object.values(filters).some(v => v !== undefined && v !== '')

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="데이터조회"
        subtitle="LOT 기준 데이터 조회·분석 및 공정–품질–출하 연계 분석"
      />

      <DataSearchBar onSearch={setFilters} />

      {!hasFilter && (
        <div className="rounded-lg border bg-card p-8 text-center text-muted-foreground text-sm">
          키워드 또는 LOT 번호를 입력하여 검색하세요
        </div>
      )}

      {hasFilter && (
        <div className="rounded-lg border bg-white overflow-hidden">
          <div className="px-4 py-3 border-b bg-gray-50 flex items-center justify-between">
            <h3 className="font-semibold text-gray-800">
              검색 결과
              {searchResults && (
                <span className="ml-2 text-sm font-normal text-gray-500">
                  {searchResults.total.toLocaleString()}건
                </span>
              )}
            </h3>
            {isSearching && (
              <span className="text-xs text-blue-500 animate-pulse">검색 중...</span>
            )}
          </div>

          {searchResults && searchResults.items.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium text-gray-600">소스</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-600">코드 / LOT</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-600">설명</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-600">날짜</th>
                    <th className="px-4 py-3 text-center font-medium text-gray-600">Digital Thread</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {searchResults.items.map(row => (
                    <tr
                      key={row.id}
                      className={`transition-colors ${row.lot_id ? 'cursor-pointer hover:bg-gray-50' : ''} ${
                        selectedLot && row.lot_id === selectedLot ? 'bg-blue-50' : ''
                      }`}
                      onClick={() => handleRowClick(row)}
                    >
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${SOURCE_BADGE[row.source] ?? 'bg-gray-100 text-gray-600'}`}>
                          {row.source}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-gray-800">
                        {row.code ?? row.lot_id ?? '-'}
                      </td>
                      <td className="px-4 py-3 text-gray-600">{row.description ?? '-'}</td>
                      <td className="px-4 py-3 text-gray-400 text-xs">{formatDate(row.created_at)}</td>
                      <td className="px-4 py-3 text-center">
                        {row.lot_id && (
                          <button
                            className="text-blue-500 hover:text-blue-700 text-xs underline"
                            onClick={e => {
                              e.stopPropagation()
                              setSelectedLot(row.lot_id === selectedLot ? null : (row.lot_id ?? null))
                            }}
                          >
                            {selectedLot === row.lot_id ? '닫기' : '보기'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            !isSearching && (
              <div className="p-8 text-center text-gray-400 text-sm">검색 결과가 없습니다</div>
            )
          )}
        </div>
      )}

      {selectedLot && (
        <div className="rounded-lg border bg-white p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-800">
              Digital Thread —{' '}
              <span className="font-mono text-blue-600">{selectedLot}</span>
            </h3>
            <button
              onClick={() => setSelectedLot(null)}
              className="text-xs text-gray-400 hover:text-gray-600"
            >
              닫기 ✕
            </button>
          </div>

          {isThreadLoading ? (
            <div className="text-center py-8 text-gray-400 text-sm animate-pulse">
              타임라인 로딩 중...
            </div>
          ) : thread ? (
            <DigitalThreadTimeline steps={thread.timeline} />
          ) : (
            <div className="text-center py-8 text-gray-400 text-sm">
              해당 LOT의 이력을 찾을 수 없습니다
            </div>
          )}
        </div>
      )}
    </div>
  )
}
