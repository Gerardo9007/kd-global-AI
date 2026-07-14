'use client'
import React from 'react'
import {
  Table, TableBody, TableCell, TableHead,
  TableHeader, TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

export interface KPITableColumn<T> {
  key: keyof T
  header: string
  render?: (value: T[keyof T], row: T) => React.ReactNode
  align?: 'left' | 'center' | 'right'
}

interface KPITableProps<T extends Record<string, unknown>> {
  data: T[]
  columns: KPITableColumn<T>[]
  rowClassName?: (row: T) => string
  onRowClick?: (row: T) => void
  emptyText?: string
}

export function KPITable<T extends Record<string, unknown>>({
  data,
  columns,
  rowClassName,
  onRowClick,
  emptyText = '데이터 없음',
}: KPITableProps<T>) {
  return (
    <div className="rounded-md border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-gray-50">
            {columns.map(col => (
              <TableHead
                key={String(col.key)}
                className={cn(
                  'text-xs font-semibold text-gray-600',
                  col.align === 'right' && 'text-right',
                  col.align === 'center' && 'text-center',
                )}
              >
                {col.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="text-center py-8 text-gray-400"
              >
                {emptyText}
              </TableCell>
            </TableRow>
          ) : (
            data.map((row, i) => (
              <TableRow
                key={i}
                className={cn(
                  onRowClick && 'cursor-pointer hover:bg-gray-50',
                  rowClassName?.(row),
                )}
                onClick={() => onRowClick?.(row)}
              >
                {columns.map(col => (
                  <TableCell
                    key={String(col.key)}
                    className={cn(
                      'text-sm',
                      col.align === 'right' && 'text-right',
                      col.align === 'center' && 'text-center',
                    )}
                  >
                    {col.render
                      ? col.render(row[col.key], row)
                      : String(row[col.key] ?? '')}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  )
}

/** 조건부 행 색상 헬퍼 */
export function kpiRowColor(
  value: number,
  threshold: number,
  inverse = false,
): string {
  const ratio = value / threshold
  if (inverse) {
    // 낮을수록 좋음 — value > threshold 가 나쁨
    if (ratio <= 1) return ''
    if (ratio > 1.3) return 'bg-red-50 text-red-700'
    return 'bg-amber-50 text-amber-700'
  }
  // 높을수록 좋음
  if (ratio >= 1) return ''
  if (ratio < 0.7) return 'bg-red-50 text-red-700'
  return 'bg-amber-50 text-amber-700'
}
