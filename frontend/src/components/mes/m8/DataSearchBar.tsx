'use client'

import { useState } from 'react'
import { useDebouncedCallback } from 'use-debounce'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { SearchFilters } from '@/lib/api/endpoints/data-mgmt'

interface Props {
  onSearch: (filters: SearchFilters) => void
}

const MODULE_OPTIONS = [
  { value: 'm2', label: 'M2 입고재고' },
  { value: 'm3', label: 'M3 수주견적' },
  { value: 'm4', label: 'M4 출하물류' },
  { value: 'm5', label: 'M5 공정관리' },
]

export function DataSearchBar({ onSearch }: Props) {
  const [filters, setFilters] = useState<SearchFilters>({})

  const debouncedSearch = useDebouncedCallback((f: SearchFilters) => {
    onSearch(f)
  }, 300)

  function handleQChange(q: string) {
    const next = { ...filters, q }
    setFilters(next)
    debouncedSearch(next)
  }

  function handleLotChange(lot: string) {
    setFilters(f => ({ ...f, lot }))
  }

  function handleModuleChange(module: string) {
    const next = { ...filters, module: module === '__all__' ? undefined : module }
    setFilters(next)
    debouncedSearch(next)
  }

  function handleDateFromChange(dateFrom: string) {
    setFilters(f => ({ ...f, dateFrom }))
  }

  function handleDateToChange(dateTo: string) {
    setFilters(f => ({ ...f, dateTo }))
  }

  function handleSearch() {
    onSearch(filters)
  }

  function handleReset() {
    setFilters({})
    onSearch({})
  }

  return (
    <div className="bg-white p-4 rounded-lg border space-y-3">
      <div className="flex gap-3">
        <Input
          placeholder="키워드 검색 (자재명, 품목코드, 거래처...)"
          value={filters.q ?? ''}
          onChange={e => handleQChange(e.target.value)}
          className="flex-1"
        />
        <Input
          placeholder="LOT번호 (예: LOT-202601-NF-001)"
          value={filters.lot ?? ''}
          onChange={e => handleLotChange(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSearch()}
          className="w-72"
        />
      </div>

      <div className="flex gap-3 items-center flex-wrap">
        <Select
          value={filters.module ?? '__all__'}
          onValueChange={handleModuleChange}
        >
          <SelectTrigger className="w-44">
            <SelectValue placeholder="모듈 전체" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">모듈 전체</SelectItem>
            {MODULE_OPTIONS.map(m => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={filters.dateFrom ?? ''}
            onChange={e => handleDateFromChange(e.target.value)}
            className="w-40"
          />
          <span className="text-gray-400 text-sm">~</span>
          <Input
            type="date"
            value={filters.dateTo ?? ''}
            onChange={e => handleDateToChange(e.target.value)}
            className="w-40"
          />
        </div>

        <Button onClick={handleSearch}>검색</Button>
        <Button variant="outline" onClick={handleReset}>
          초기화
        </Button>
      </div>
    </div>
  )
}
