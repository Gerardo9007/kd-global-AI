'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { AIChat, type AIChatMessage } from '@/components/mes/overlay/AIChat'
import { inventoryApi } from '@/lib/api/endpoints/inventory'

const EXAMPLE_PROMPTS = [
  'LOT-202606-STL-001의 과거 품질 이력을 알려주세요',
  '최근 불합격 LOT 목록을 보여주세요',
  'SUS304 강판의 공급처별 불량률을 비교해주세요',
  '안전재고 미달 자재 발주 권고 기준을 알려주세요',
]

export default function InventoryAIAgentPage() {
  const [messages, setMessages] = useState<AIChatMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [sessionId, setSessionId] = useState<string | undefined>()

  async function handleSend(message: string) {
    setMessages(prev => [...prev, { role: 'user', content: message, timestamp: new Date() }])
    setLoading(true)
    try {
      const res = await inventoryApi.aiChat({ message, session_id: sessionId })
      const data = (res.data as { data: { answer: string; session_id: string } }).data
      setSessionId(data.session_id)
      setMessages(prev => [...prev, { role: 'assistant', content: data.answer, timestamp: new Date() }])
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: '오류가 발생했습니다. 다시 시도해주세요.', timestamp: new Date() }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="입고 AI Agent"
        subtitle="RAG 기반 AI가 입고 기준·검사 기준·과거 이력을 검색하여 품질 판단을 지원합니다"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border bg-card p-5 space-y-3">
          <h3 className="text-sm font-semibold">사용 예시</h3>
          <div className="space-y-2">
            {EXAMPLE_PROMPTS.map((prompt, i) => (
              <button
                key={i}
                onClick={() => handleSend(prompt)}
                className="w-full text-left text-sm px-3 py-2 rounded-lg border border-border hover:bg-muted/50 transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border bg-card p-5 space-y-2">
          <h3 className="text-sm font-semibold">AI Agent 기능</h3>
          <ul className="space-y-1.5 text-sm text-muted-foreground">
            <li className="flex items-start gap-2">
              <span className="text-green-500 mt-0.5">✓</span>
              LOT 번호로 과거 품질 이력 즉시 검색
            </li>
            <li className="flex items-start gap-2">
              <span className="text-green-500 mt-0.5">✓</span>
              자재별 검사 기준 및 합격 판정 기준 안내
            </li>
            <li className="flex items-start gap-2">
              <span className="text-green-500 mt-0.5">✓</span>
              공급처별 불량 패턴 분석 및 리스크 경고
            </li>
            <li className="flex items-start gap-2">
              <span className="text-green-500 mt-0.5">✓</span>
              안전재고 기준 발주 시점 자동 추천
            </li>
            <li className="flex items-start gap-2">
              <span className="text-amber-500 mt-0.5">○</span>
              LangChain + MongoDB RAG 연결 예정 (Phase 9)
            </li>
          </ul>
        </div>
      </div>

      <AIChat
        title="입고 AI Agent"
        placeholder="예: LOT-202606-STL-001의 품질 이력은?"
        onSend={handleSend}
        messages={messages}
        loading={loading}
        position="bottom-right"
      />
    </div>
  )
}
