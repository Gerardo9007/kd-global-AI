'use client'

import { useState, useEffect } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { AlertBanner } from '@/components/mes/feedback/AlertBanner'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { Button } from '@/components/ui/button'
import { inventoryApi } from '@/lib/api/endpoints/inventory'

interface IssueRow {
  id: string
  lot_id: string | null
  issue_type: string
  description: string
  status: string
  created_at: string
}

const ISSUE_TYPE_COLOR: Record<string, string> = {
  '수량오류':     'text-red-600 bg-red-50',
  '공급처미등록': 'text-amber-600 bg-amber-50',
  '스펙누락':     'text-blue-600 bg-blue-50',
}

export default function InventoryDataPage() {
  const [issues, setIssues] = useState<IssueRow[]>([])

  async function loadIssues() {
    const res = await inventoryApi.listDataQuality()
    setIssues((res.data as { data: IssueRow[] }).data ?? [])
  }

  useEffect(() => { loadIssues() }, [])

  async function handleResolve(id: string) {
    await inventoryApi.resolveDataQuality(id)
    setIssues(prev => prev.map(i => i.id === id ? { ...i, status: '처리완료' } : i))
  }

  const pending = issues.filter(i => i.status !== '처리완료').length

  const COLUMNS: Column<IssueRow>[] = [
    {
      key: 'issue_type',
      header: '오류유형',
      width: '120px',
      render: v => (
        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${ISSUE_TYPE_COLOR[String(v)] ?? 'text-gray-600 bg-gray-50'}`}>
          {String(v)}
        </span>
      ),
    },
    { key: 'lot_id', header: 'LOT', width: '170px', render: v => v ? <span className="font-mono text-xs">{String(v)}</span> : '—' },
    { key: 'description', header: '설명' },
    {
      key: 'status',
      header: '상태',
      width: '90px',
      render: v => (
        <span className={`text-xs font-medium ${v === '처리완료' ? 'text-green-600' : 'text-amber-600'}`}>
          {String(v)}
        </span>
      ),
    },
    {
      key: 'created_at',
      header: '발생일',
      width: '120px',
      render: v => {
        try { return new Date(String(v)).toLocaleDateString('ko-KR') }
        catch { return String(v) }
      },
    },
    {
      key: 'id',
      header: '처리',
      width: '80px',
      render: (v, row) => row.status !== '처리완료' ? (
        <Button size="sm" variant="outline" onClick={() => handleResolve(String(v))}>
          처리
        </Button>
      ) : null,
    },
  ]

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="입고데이터관리"
        subtitle="입고 데이터 정합성 검증 및 오류 수정"
      />

      {pending > 0 && (
        <AlertBanner
          message={`미처리 데이터 오류 ${pending}건이 있습니다. 확인 후 처리해주세요.`}
        />
      )}

      <DataTable<IssueRow>
        columns={COLUMNS}
        data={issues}
        rowClassName={row => row.status !== '처리완료' ? 'bg-amber-50/30' : undefined}
        pagination={{ page: 1, pageSize: 20, total: issues.length, onChange: () => {} }}
      />
    </div>
  )
}
