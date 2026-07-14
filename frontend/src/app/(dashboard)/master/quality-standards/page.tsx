'use client'
import { useState, useMemo } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { VersionBadge } from '@/components/mes/master/VersionBadge'
import {
  useQualityStandards,
  useSetCurrentQualityStandard,
  type QualityStandard,
  type QualityCriterion,
} from '@/lib/api/endpoints/master'

const TARGET_TYPE_OPTIONS = [
  { value: 'all', label: '전체' },
  { value: 'product', label: '제품' },
  { value: 'process', label: '공정' },
]

function CriteriaTable({ criteria }: { criteria: QualityCriterion[] }) {
  return (
    <table className="w-full text-xs mt-2">
      <thead>
        <tr className="bg-gray-50 border-b">
          <th className="px-2 py-1.5 text-left text-gray-600 font-medium">검사항목</th>
          <th className="px-2 py-1.5 text-right text-gray-600 font-medium w-[70px]">최솟값</th>
          <th className="px-2 py-1.5 text-right text-gray-600 font-medium w-[70px]">최댓값</th>
          <th className="px-2 py-1.5 text-left text-gray-600 font-medium w-[50px]">단위</th>
          <th className="px-2 py-1.5 text-left text-gray-600 font-medium">검사방법</th>
        </tr>
      </thead>
      <tbody>
        {criteria.map((c, i) => (
          <tr key={i} className="border-b last:border-0 hover:bg-gray-50">
            <td className="px-2 py-1.5 font-medium">{c.item}</td>
            <td className="px-2 py-1.5 text-right">{c.min != null ? c.min : '-'}</td>
            <td className="px-2 py-1.5 text-right">{c.max != null ? c.max : '-'}</td>
            <td className="px-2 py-1.5 text-gray-500">{c.unit}</td>
            <td className="px-2 py-1.5 text-gray-600">{c.method}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function QualityStandardsPage() {
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [expanded, setExpanded] = useState<string | null>(null)

  const { data, isLoading } = useQualityStandards()
  const setCurrentMutation = useSetCurrentQualityStandard()

  const rows = useMemo(() => {
    const items = data?.items ?? []
    return items.filter(r => {
      const q = search.toLowerCase()
      const matchSearch = !q || r.target_code.toLowerCase().includes(q)
      const matchType = typeFilter === 'all' || r.target_type === typeFilter
      return matchSearch && matchType
    })
  }, [data, search, typeFilter])

  async function handleSetCurrent(qs: QualityStandard) {
    await setCurrentMutation.mutateAsync(qs.id)
  }

  function toggleExpand(id: string) {
    setExpanded(prev => (prev === id ? null : id))
  }

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="품질기준서"
        subtitle={`전체 ${data?.total ?? 0}건 — 제품·공정별 검사 기준값 버전 관리`}
      />

      <FilterBar
        onSearch={setSearch}
        searchPlaceholder="대상코드 검색..."
        filters={[
          { key: 'type', label: '대상유형', placeholder: '전체', options: TARGET_TYPE_OPTIONS, onChange: setTypeFilter },
        ]}
      />

      {isLoading ? (
        <div className="rounded-lg border bg-white p-8 text-center text-gray-400 animate-pulse">
          불러오는 중...
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border bg-white p-8 text-center text-gray-400">
          등록된 품질기준서가 없습니다.
        </div>
      ) : (
        <div className="space-y-2">
          {rows.map(row => {
            const isOpen = expanded === row.id
            const criteria: QualityCriterion[] = row.criteria ?? []
            return (
              <div
                key={row.id}
                className={`rounded-lg border bg-white overflow-hidden transition-all ${!row.is_active ? 'opacity-50' : ''}`}
              >
                <button
                  onClick={() => toggleExpand(row.id)}
                  className="w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      {row.target_type && (
                        <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                          row.target_type === 'product'
                            ? 'bg-purple-100 text-purple-700'
                            : 'bg-orange-100 text-orange-700'
                        }`}>
                          {row.target_type === 'product' ? '제품' : '공정'}
                        </span>
                      )}
                      <span className="text-xs font-mono bg-gray-100 px-1.5 py-0.5 rounded text-gray-600">
                        {row.target_code}
                      </span>
                      <VersionBadge version={row.version} isCurrent={row.is_current} />
                      <span className="text-xs text-gray-400">{criteria.length}개 항목</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {!row.is_current && row.is_active && (
                        <button
                          onClick={(e) => { e.stopPropagation(); handleSetCurrent(row) }}
                          disabled={setCurrentMutation.isPending}
                          className="text-xs px-2 py-1 border border-green-300 text-green-700 rounded hover:bg-green-50 transition-colors disabled:opacity-50"
                        >
                          현행 지정
                        </button>
                      )}
                      <span className="text-xs text-gray-400">
                        {new Date(row.created_at).toLocaleDateString('ko-KR')}
                      </span>
                      <span className="text-gray-400 text-sm">{isOpen ? '▲' : '▼'}</span>
                    </div>
                  </div>
                </button>

                {isOpen && criteria.length > 0 && (
                  <div className="border-t px-4 pb-4">
                    <CriteriaTable criteria={criteria} />
                  </div>
                )}

                {isOpen && criteria.length === 0 && (
                  <div className="border-t px-4 py-3 text-xs text-gray-400">
                    등록된 기준값이 없습니다.
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
