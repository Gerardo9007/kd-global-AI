'use client'
import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { AIChat, type AIChatMessage } from '@/components/mes/overlay/AIChat'
import { getArray, str } from '@/lib/mock-data'
import aiAgentData from '@/mocks/data/ai-agent.json'
import type { StatusType } from '@/types/mes'

const rows = getArray(aiAgentData, 'agents').map(a => ({
  name:        str(a.name),
  type:        str(a.type),
  status:      str(a.status, 'normal'),
  successRate: str(a.successRate ?? a.success_rate),
  lastRun:     str(a.lastRun ?? a.last_run),
}))

const COLUMNS: Column[] = [
  { key: 'name',        header: 'Agent명',  sortable: true },
  { key: 'type',        header: '유형' },
  { key: 'status',      header: '상태',     width: '80px', render: (v) => <StatusBadge status={v as StatusType} size="sm" /> },
  { key: 'successRate', header: '성공률',   width: '80px' },
  { key: 'lastRun',     header: '최근 실행', sortable: true },
]

export default function AIAgentPage() {
  const [messages, setMessages] = useState<AIChatMessage[]>([])
  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader title="AI Agent 통합관리" subtitle="Agent 현황·RAG 지식베이스·실행 이력" />
      <DataTable columns={COLUMNS} data={rows} pagination={{ page: 1, pageSize: 10, total: rows.length, onChange: () => {} }} />
      <AIChat
        title="MES AI Agent"
        messages={messages}
        onSend={async (text) => {
          setMessages(prev => [...prev,
            { role: 'user', content: text, timestamp: new Date() },
            { role: 'assistant', content: `[Mock] "${text}"에 대한 AI 응답입니다. 실제 연동 시 RAG 기반 응답이 제공됩니다.`, timestamp: new Date() },
          ])
        }}
      />
    </div>
  )
}
