'use client'

import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

interface FilterOption {
  key: string
  label: string
  placeholder?: string
  options: Array<{ value: string; label: string }>
  onChange: (value: string) => void
}

interface FilterBarProps {
  onSearch?: (query: string) => void
  searchPlaceholder?: string
  filters?: FilterOption[]
  actions?: React.ReactNode
  className?: string
}

export function FilterBar({ onSearch, searchPlaceholder = '검색...', filters, actions, className }: FilterBarProps) {
  return (
    <div className={cn('flex items-center gap-3 p-3 bg-card border border-border rounded-xl mb-5 flex-wrap', className)}>
      {onSearch && (
        <div className="flex-1 min-w-[200px] relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder={searchPlaceholder}
            onChange={(e) => onSearch(e.target.value)}
            className="pl-8 h-8 text-sm bg-background"
          />
        </div>
      )}

      {filters && filters.length > 0 && (
        <>
          <div className="w-px h-6 bg-border" />
          {filters.map((filter) => (
            <Select key={filter.key} onValueChange={(v: string | null) => { if (v != null) filter.onChange(v) }}>
              <SelectTrigger className="w-[140px] h-8 text-sm">
                <SelectValue placeholder={filter.placeholder ?? filter.label} />
              </SelectTrigger>
              <SelectContent>
                {filter.options.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          ))}
        </>
      )}

      {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
    </div>
  )
}
