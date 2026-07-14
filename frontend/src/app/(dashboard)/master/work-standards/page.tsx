'use client'
import { useState, useMemo } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { StandardDocViewer } from '@/components/mes/master/StandardDocViewer'
import { VersionBadge } from '@/components/mes/master/VersionBadge'
import {
  useWorkStandards,
  useSetCurrentWorkStandard,
  type WorkStandard,
} from '@/lib/api/endpoints/master'

export default function WorkStandardsPage() {
  const [search, setSearch] = useState('')
  const [processFilter, setProcessFilter] = useState('all')
  const [selected, setSelected] = useState<WorkStandard | null>(null)

  const { data, isLoading } = useWorkStandards()
  const setCurrentMutation = useSetCurrentWorkStandard()

  const processCodes = useMemo(() => {
    const codes = Array.from(new Set((data?.items ?? []).map(w => w.process_code)))
    return [
      { value: 'all', label: '전체 공정' },
      ...codes.map(c => ({ value: c, label: c })),
    ]
  }, [data])

  const rows = useMemo(() => {
    const items = data?.items ?? []
    return items.filter(r => {
      const q = search.toLowerCase()
      const matchSearch = !q || (r.title ?? '').toLowerCase().includes(q) || r.process_code.toLowerCase().includes(q)
      const matchProcess = processFilter === 'all' || r.process_code === processFilter
      return matchSearch && matchProcess
    })
  }, [data, search, processFilter])

  async function handleSetCurrent(id: string) {
    await setCurrentMutation.mutateAsync(id)
    const updated = data?.items.find(w => w.id === id)
    if (updated) setSelected({ ...updated, is_current: true })
  }

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="작업표준서"
        subtitle={`전체 ${data?.total ?? 0}건 — 공정별 작업 절차·조건 버전 관리`}
      />

      <FilterBar
        onSearch={setSearch}
        searchPlaceholder="제목·공정코드 검색..."
        filters={[
          { key: 'process', label: '공정', placeholder: '전체 공정', options: processCodes, onChange: setProcessFilter },
        ]}
      />

      <div className="flex gap-4">
        {/* 목록 패널 */}
        <div className="flex-1 min-w-0">
          {isLoading ? (
            <div className="rounded-lg border bg-white p-8 text-center text-gray-400 animate-pulse">
              불러오는 중...
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-lg border bg-white p-8 text-center text-gray-400">
              등록된 작업표준서가 없습니다.
            </div>
          ) : (
            <div className="space-y-2">
              {rows.map(row => (
                <button
                  key={row.id}
                  onClick={() => setSelected(row)}
                  className={`w-full text-left rounded-lg border p-4 transition-colors hover:border-blue-300 hover:bg-blue-50/30 ${
                    selected?.id === row.id ? 'border-blue-400 bg-blue-50' : 'bg-white'
                  } ${!row.is_active ? 'opacity-50' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono bg-gray-100 px-1.5 py-0.5 rounded text-gray-600">
                        {row.process_code}
                      </span>
                      <span className="font-medium text-sm">{row.title ?? '(제목 없음)'}</span>
                      <VersionBadge version={row.version} isCurrent={row.is_current} />
                    </div>
                    <div className="flex items-center gap-2">
                      {!row.is_current && row.is_active && (
                        <button
                          onClick={(e) => { e.stopPropagation(); handleSetCurrent(row.id) }}
                          disabled={setCurrentMutation.isPending}
                          className="text-xs px-2 py-1 border border-green-300 text-green-700 rounded hover:bg-green-50 transition-colors disabled:opacity-50"
                        >
                          현행 지정
                        </button>
                      )}
                      <span className="text-xs text-gray-400">
                        {new Date(row.created_at).toLocaleDateString('ko-KR')}
                      </span>
                    </div>
                  </div>
                  {row.steps && row.steps.length > 0 && (
                    <div className="text-xs text-gray-500 mt-1">{row.steps.length}단계</div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 상세 사이드패널 */}
        {selected && (
          <div className="w-[420px] flex-shrink-0 rounded-xl border bg-white p-5 self-start sticky top-4">
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm font-semibold text-gray-700">표준서 상세</span>
              <button
                onClick={() => setSelected(null)}
                className="text-gray-400 hover:text-gray-600 text-lg leading-none"
              >
                ×
              </button>
            </div>
            <StandardDocViewer standard={selected} />
          </div>
        )}
      </div>
    </div>
  )
}
