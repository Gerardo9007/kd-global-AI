'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { ExportPanel } from '@/components/mes/m8/ExportPanel'
import { DataSearchBar } from '@/components/mes/m8/DataSearchBar'
import { useDataSearch } from '@/lib/api/endpoints/data-mgmt'
import type { SearchFilters } from '@/lib/api/endpoints/data-mgmt'

const MODULE_SCOPE_OPTIONS = [
  { value: 'm2', label: 'M2 입고재고' },
  { value: 'm3', label: 'M3 수주견적' },
  { value: 'm4', label: 'M4 출하물류' },
  { value: 'm5', label: 'M5 공정관리' },
]

export default function DataDownloadPage() {
  const [filters, setFilters] = useState<SearchFilters>({})
  const [selectedModules, setSelectedModules] = useState<string[]>([])

  const { data: searchResults, isLoading } = useDataSearch(filters)
  const totalRows = searchResults?.total ?? 0

  function toggleModule(mod: string) {
    setSelectedModules(prev =>
      prev.includes(mod) ? prev.filter(m => m !== mod) : [...prev, mod],
    )
  }

  const queryParams: Record<string, unknown> = {
    ...filters,
    modules: selectedModules.length > 0 ? selectedModules : undefined,
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="데이터 다운로드"
        subtitle="분석 데이터 Excel·CSV 다운로드 — 외부 보고 및 추가 분석 지원"
      />

      {/* 검색 필터 */}
      <DataSearchBar onSearch={setFilters} />

      {/* 모듈 범위 선택 */}
      <div className="rounded-lg border bg-white p-4">
        <h3 className="font-semibold text-gray-800 mb-3">모듈 범위 선택</h3>
        <div className="flex flex-wrap gap-2">
          {MODULE_SCOPE_OPTIONS.map(mod => (
            <button
              key={mod.value}
              onClick={() => toggleModule(mod.value)}
              className={`px-3 py-1.5 text-sm rounded border transition-colors ${
                selectedModules.includes(mod.value)
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-700 border-gray-300 hover:border-blue-400'
              }`}
            >
              {mod.label}
            </button>
          ))}
          {selectedModules.length > 0 && (
            <button
              onClick={() => setSelectedModules([])}
              className="px-3 py-1.5 text-sm rounded border border-gray-200 text-gray-400 hover:text-gray-600"
            >
              전체 해제
            </button>
          )}
        </div>
        {selectedModules.length === 0 && (
          <p className="text-xs text-gray-400 mt-2">선택하지 않으면 전체 모듈이 포함됩니다</p>
        )}
      </div>

      {/* 미리보기 */}
      <div className="rounded-lg border bg-white p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-gray-800">
            데이터 미리보기
            {isLoading && (
              <span className="ml-2 text-xs font-normal text-blue-500 animate-pulse">로딩 중...</span>
            )}
          </h3>
          <span className="text-sm text-gray-500">
            {totalRows.toLocaleString()}건 조회됨
          </span>
        </div>

        {searchResults && searchResults.items.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-3 py-2 text-left font-medium text-gray-600">소스</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600">코드 / LOT</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600">설명</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600">날짜</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {searchResults.items.slice(0, 10).map(row => (
                  <tr key={row.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 text-xs text-gray-500">{row.source}</td>
                    <td className="px-3 py-2 font-mono text-xs">{row.code ?? row.lot_id ?? '-'}</td>
                    <td className="px-3 py-2 text-gray-600">{row.description ?? '-'}</td>
                    <td className="px-3 py-2 text-gray-400 text-xs">
                      {row.created_at ? new Date(row.created_at).toLocaleDateString('ko-KR') : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {totalRows > 10 && (
              <p className="text-xs text-gray-400 p-3 text-center">
                미리보기 10건 / 전체 {totalRows.toLocaleString()}건
              </p>
            )}
          </div>
        ) : (
          <div className="py-8 text-center text-gray-400 text-sm">
            검색 조건을 설정하면 미리보기가 표시됩니다
          </div>
        )}
      </div>

      {/* 내보내기 패널 */}
      <ExportPanel queryParams={queryParams} totalRows={totalRows} />
    </div>
  )
}
