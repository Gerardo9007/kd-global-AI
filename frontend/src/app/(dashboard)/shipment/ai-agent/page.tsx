'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { AIChat, type AIChatMessage } from '@/components/mes/overlay/AIChat'
import { Button } from '@/components/ui/button'
import { shipmentApi } from '@/lib/api/endpoints/m4'

const QUICK_QUESTIONS = [
  '납기 지연 위험 출하 건 조회',
  '최근 3개월 납기 준수율 분석',
  '최적 운송사 추천',
]

export default function ShipmentAIAgentPage() {
  const [messages, setMessages] = useState<AIChatMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [sessionId, setSessionId] = useState<string | undefined>(undefined)

  async function handleSend(message: string) {
    const userMsg: AIChatMessage = {
      role: 'user',
      content: message,
      timestamp: new Date(),
    }
    setMessages(prev => [...prev, userMsg])
    setLoading(true)

    try {
      const res = await shipmentApi.aiChat({ message, session_id: sessionId })
      const resData = res.data as { answer: string; session_id: string; sources?: string[] }
      if (resData.session_id && !sessionId) setSessionId(resData.session_id)
      const assistantMsg: AIChatMessage = {
        role: 'assistant',
        content: resData.answer,
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, assistantMsg])
    } catch {
      const errMsg: AIChatMessage = {
        role: 'assistant',
        content: '응답을 가져오는 중 오류가 발생했습니다. 다시 시도해주세요.',
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, errMsg])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5 max-w-[1000px] mx-auto">
      <PageHeader
        title="출하 AI Agent"
        subtitle="납기 지연 위험 분석 및 물류 최적화 제안"
      />

      <div className="rounded-xl border border-border bg-card p-5">
        <p className="text-sm font-medium text-muted-foreground mb-3">빠른 질문</p>
        <div className="flex flex-wrap gap-2">
          {QUICK_QUESTIONS.map(q => (
            <Button
              key={q}
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => handleSend(q)}
              disabled={loading}
            >
              {q}
            </Button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 min-h-[400px] relative">
        <p className="text-sm font-medium mb-4">AI 대화</p>

        {messages.length === 0 && (
          <div className="text-center py-16 text-sm text-muted-foreground">
            <p className="text-2xl mb-3">🤖</p>
            <p>출하 계획·납기 실적·배송 이력을 검색하여 물류 최적화 방안을 제안합니다.</p>
            <p className="mt-1 text-xs">예: 이번 달 납기 지연 위험 건은? / 최적 운송사를 추천해주세요</p>
          </div>
        )}

        <div className="space-y-3 mb-4">
          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[80%] rounded-xl px-4 py-2.5 text-sm ${
                  msg.role === 'user'
                    ? 'bg-primary text-primary-foreground rounded-br-none'
                    : 'bg-muted text-foreground rounded-bl-none'
                }`}
              >
                {msg.content}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-muted rounded-xl rounded-bl-none px-4 py-2.5 text-sm text-muted-foreground animate-pulse">
                응답 중...
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-2 mt-4">
          <input
            id="ai-input"
            className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder="예: 이번 달 납기 지연 위험 건은?"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                const val = (e.target as HTMLInputElement).value.trim()
                if (val) { handleSend(val); (e.target as HTMLInputElement).value = '' }
              }
            }}
            disabled={loading}
          />
          <Button
            size="sm"
            disabled={loading}
            onClick={() => {
              const input = document.getElementById('ai-input') as HTMLInputElement
              const val = input?.value.trim()
              if (val) { handleSend(val); input.value = '' }
            }}
          >
            전송
          </Button>
        </div>
      </div>
    </div>
  )
}
