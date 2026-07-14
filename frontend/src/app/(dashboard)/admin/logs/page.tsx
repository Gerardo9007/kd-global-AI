'use client'

import { useState, useMemo } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { DataTable, Column } from '@/components/mes/data/DataTable'
import { SecurityEventBadge } from '@/components/mes/admin/SecurityEventBadge'
import adminData from '@/mocks/data/admin.json'

interface AuditLog {
  id: string
  eventType: string
  userName: string
  ip: string
  description: string
  severity: string
  timestamp: string
}

const PAGE_SIZE = 10

const EVENT_TYPE_OPTIONS = [
  { value: 'ALL', label: '전체' },
  { value: 'LOGIN_SUCCESS', label: '로그인성공' },
  { value: 'LOGIN_FAIL', label: '로그인실패' },
  { value: 'PERMISSION_DENIED', label: '권한거부' },
  { value: 'DATA_CHANGE', label: '데이터변경' },
  { value: 'SYSTEM_CHANGE', label: '시스템변경' },
]

function formatTimestamp(ts: string): string {
  const d = new Date(ts)
  const yyyy = d.getFullYear()
  const MM = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const HH = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${yyyy}-${MM}-${dd} ${HH}:${mm}`
}

function rowBgClass(severity: string): string {
  if (severity === 'error') return 'bg-red-50'
  if (severity === 'warning') return 'bg-orange-50/50'
  return ''
}

const COLUMNS: Column<AuditLog>[] = [
  {
    key: 'timestamp',
    header: '시각',
    width: '160px',
    sortable: true,
    render: (v, row) => (
      <span className={`block ${rowBgClass(row.severity)}`}>
        {formatTimestamp(String(v))}
      </span>
    ),
  },
  {
    key: 'eventType',
    header: '이벤트',
    width: '130px',
    render: (v) => <SecurityEventBadge eventType={String(v)} size="sm" />,
  },
  {
    key: 'userName',
    header: '사용자',
    width: '110px',
  },
  {
    key: 'ip',
    header: 'IP',
    width: '140px',
    render: (v) => (
      <span className="font-mono text-xs text-muted-foreground">{String(v)}</span>
    ),
  },
  {
    key: 'description',
    header: '내용',
    render: (v) => (
      <span
        className="block max-w-[480px] truncate text-sm"
        title={String(v)}
      >
        {String(v)}
      </span>
    ),
  },
]

export default function AdminLogsPage() {
  const [search, setSearch] = useState('')
  const [eventType, setEventType] = useState('ALL')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PAGE_SIZE)

  const logs = adminData.auditLogs as AuditLog[]

  const filtered = useMemo(() => {
    let result = logs
    if (eventType !== 'ALL') {
      result = result.filter((l) => l.eventType === eventType)
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter(
        (l) =>
          l.userName.toLowerCase().includes(q) ||
          l.ip.includes(q) ||
          l.description.toLowerCase().includes(q)
      )
    }
    return result
  }, [logs, eventType, search])

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize
    return filtered.slice(start, start + pageSize)
  }, [filtered, page, pageSize])

  const handleSearch = (q: string) => {
    setSearch(q)
    setPage(1)
  }

  const handleEventTypeChange = (v: string) => {
    setEventType(v)
    setPage(1)
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="감사 로그"
        subtitle="시스템 접근 및 변경 이력"
      />

      <FilterBar
        onSearch={handleSearch}
        searchPlaceholder="사용자, IP, 내용 검색..."
        filters={[
          {
            key: 'eventType',
            label: '이벤트 유형',
            placeholder: '전체',
            options: EVENT_TYPE_OPTIONS,
            onChange: handleEventTypeChange,
          },
        ]}
      />

      <DataTable<AuditLog>
        columns={COLUMNS}
        data={paginated}
        emptyMessage="조건에 맞는 감사 로그가 없습니다."
        pagination={{
          page,
          pageSize,
          total: filtered.length,
          onChange: setPage,
          onPageSizeChange: (size) => { setPageSize(size); setPage(1) },
        }}
      />
    </div>
  )
}
