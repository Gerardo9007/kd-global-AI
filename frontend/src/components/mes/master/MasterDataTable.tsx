'use client'
import { useState } from 'react'

export interface MasterColumn<T> {
  key: keyof T
  header: string
  width?: string
  render?: (value: unknown, row: T) => React.ReactNode
}

interface MasterDataTableProps<T extends { id: string; is_active: boolean }> {
  columns: MasterColumn<T>[]
  data: T[]
  onEdit: (row: T) => void
  onToggleActive: (row: T) => void
  loading?: boolean
  emptyMessage?: string
}

function cn(...classes: (string | false | undefined)[]) {
  return classes.filter(Boolean).join(' ')
}

export function MasterDataTable<T extends { id: string; is_active: boolean }>({
  columns,
  data,
  onEdit,
  onToggleActive,
  loading = false,
  emptyMessage = '데이터가 없습니다.',
}: MasterDataTableProps<T>) {
  const [sortKey, setSortKey] = useState<keyof T | null>(null)
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')

  function handleSort(key: keyof T) {
    if (sortKey === key) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  const sorted = sortKey
    ? [...data].sort((a, b) => {
        const av = a[sortKey]
        const bv = b[sortKey]
        const cmp = String(av ?? '').localeCompare(String(bv ?? ''), 'ko')
        return sortDir === 'asc' ? cmp : -cmp
      })
    : data

  return (
    <div className="w-full overflow-auto rounded-lg border bg-white">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 border-b">
          <tr>
            {columns.map(col => (
              <th
                key={String(col.key)}
                style={{ width: col.width }}
                className="px-3 py-2.5 text-left font-medium text-gray-600 select-none cursor-pointer hover:bg-gray-100 transition-colors"
                onClick={() => handleSort(col.key)}
              >
                <span className="flex items-center gap-1">
                  {col.header}
                  {sortKey === col.key && (
                    <span className="text-gray-400">{sortDir === 'asc' ? '↑' : '↓'}</span>
                  )}
                </span>
              </th>
            ))}
            <th className="px-3 py-2.5 text-left font-medium text-gray-600 w-[140px]">액션</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={columns.length + 1} className="px-3 py-8 text-center text-gray-400">
                <span className="inline-block animate-pulse">불러오는 중...</span>
              </td>
            </tr>
          ) : sorted.length === 0 ? (
            <tr>
              <td colSpan={columns.length + 1} className="px-3 py-8 text-center text-gray-400">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            sorted.map((row, idx) => (
              <tr
                key={row.id}
                className={cn(
                  'border-b last:border-0 transition-colors hover:bg-gray-50',
                  !row.is_active && 'opacity-50',
                  idx % 2 === 1 && 'bg-gray-50/40',
                )}
              >
                {columns.map(col => (
                  <td key={String(col.key)} className="px-3 py-2.5">
                    {col.render
                      ? col.render(row[col.key], row)
                      : String(row[col.key] ?? '-')}
                  </td>
                ))}
                <td className="px-3 py-2.5">
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => onEdit(row)}
                      className="text-xs px-2 py-1 border rounded hover:bg-gray-50 transition-colors"
                    >
                      수정
                    </button>
                    <button
                      onClick={() => onToggleActive(row)}
                      className={cn(
                        'text-xs px-2 py-1 border rounded transition-colors',
                        row.is_active
                          ? 'text-red-600 border-red-200 hover:bg-red-50'
                          : 'text-green-600 border-green-200 hover:bg-green-50',
                      )}
                    >
                      {row.is_active ? '비활성화' : '활성화'}
                    </button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
