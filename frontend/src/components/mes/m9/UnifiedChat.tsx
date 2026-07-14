'use client'

import { useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { aiAgentApi, type QueryResponse, type QuerySource } from '@/lib/api/endpoints/ai-agent'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  sources?: QuerySource[]
  confidence?: number
  suggestedActions?: string[]
  timestamp: Date
}

const EXAMPLE_QUERIES = [
  '오늘 납기 위험 주문 있어?',
  '이번 달 불량률 어때?',
  '설비 중에 점검 필요한 거 있어?',
]

function TypingIndicator() {
  return (
    <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-muted max-w-[120px]">
      <span className="w-2 h-2 rounded-full bg-muted-foreground animate-bounce [animation-delay:0ms]" />
      <span className="w-2 h-2 rounded-full bg-muted-foreground animate-bounce [animation-delay:150ms]" />
      <span className="w-2 h-2 rounded-full bg-muted-foreground animate-bounce [animation-delay:300ms]" />
    </div>
  )
}

function ConfidenceBadge({ score }: { score: number }) {
  const pct = Math.round(score * 100)
  const color =
    score >= 0.8 ? 'text-green-700 bg-green-50 border-green-200' :
    score >= 0.6 ? 'text-yellow-700 bg-yellow-50 border-yellow-200' :
                  'text-red-700 bg-red-50 border-red-200'
  return (
    <span className={cn('text-xs px-2 py-0.5 rounded-full border font-medium', color)}>
      신뢰도 {pct}%
    </span>
  )
}

function ChatBubble({ message }: { message: Message }) {
  const isUser = message.role === 'user'
  return (
    <div className={cn('flex gap-3', isUser ? 'justify-end' : 'justify-start')}>
      {!isUser && (
        <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
          AI
        </div>
      )}
      <div className={cn('max-w-[75%] space-y-2', isUser ? 'items-end' : 'items-start')}>
        <div
          className={cn(
            'rounded-2xl px-4 py-3 text-sm leading-relaxed',
            isUser
              ? 'bg-blue-600 text-white rounded-br-sm'
              : 'bg-muted text-foreground rounded-bl-sm',
          )}
        >
          {message.content}
        </div>

        {!isUser && message.confidence !== undefined && (
          <div className="flex flex-wrap items-center gap-2">
            <ConfidenceBadge score={message.confidence} />
            {message.sources && message.sources.length > 0 && (
              <span className="text-xs text-muted-foreground">
                참조: {message.sources.map(s => s.module.toUpperCase()).join(', ')}
              </span>
            )}
          </div>
        )}

        {!isUser && message.suggestedActions && message.suggestedActions.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {message.suggestedActions.map((action, i) => (
              <span
                key={i}
                className="text-xs px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200"
              >
                {action}
              </span>
            ))}
          </div>
        )}

        <p className="text-[11px] text-muted-foreground px-1">
          {message.timestamp.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
    </div>
  )
}

export function UnifiedChat() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  const send = async () => {
    if (!input.trim() || isLoading) return

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: new Date(),
    }
    setMessages(prev => [...prev, userMsg])
    setInput('')
    setIsLoading(true)

    try {
      const res: QueryResponse = await aiAgentApi.query({ query: userMsg.content })
      const assistantMsg: Message = {
        id: res.query_id,
        role: 'assistant',
        content: res.answer,
        sources: res.sources,
        confidence: res.confidence_score,
        suggestedActions: res.suggested_actions,
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, assistantMsg])
    } catch {
      setMessages(prev => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: '응답을 가져오는 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
          timestamp: new Date(),
        },
      ])
    } finally {
      setIsLoading(false)
      setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
      }, 50)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  return (
    <div className="flex flex-col h-full">
      {/* 메시지 목록 */}
      <div className="flex-1 overflow-y-auto space-y-4 p-4">
        {messages.length === 0 && (
          <div className="text-center text-muted-foreground py-12">
            <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 text-2xl font-bold mx-auto mb-4">
              AI
            </div>
            <p className="text-lg font-medium text-foreground">공장 현황을 자연어로 질문하세요</p>
            <p className="text-sm mt-1">재고, 납기, 불량, 설비 현황을 한번에 조회할 수 있습니다.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {EXAMPLE_QUERIES.map((q, i) => (
                <button
                  key={i}
                  onClick={() => setInput(q)}
                  className="px-3 py-1.5 rounded-full text-sm bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map(msg => (
          <ChatBubble key={msg.id} message={msg} />
        ))}

        {isLoading && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
              AI
            </div>
            <TypingIndicator />
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* 입력 영역 */}
      <div className="border-t p-4 flex gap-3">
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="질문을 입력하세요 (예: 이번 주 납기 지연 위험 주문은?)"
          disabled={isLoading}
          className={cn(
            'flex-1 rounded-lg border border-input bg-background px-4 py-2.5 text-sm',
            'placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-500',
            'disabled:opacity-50 disabled:cursor-not-allowed',
          )}
        />
        <button
          onClick={send}
          disabled={isLoading || !input.trim()}
          className={cn(
            'px-5 py-2.5 rounded-lg text-sm font-medium transition-colors',
            'bg-blue-600 text-white hover:bg-blue-700',
            'disabled:opacity-50 disabled:cursor-not-allowed',
          )}
        >
          전송
        </button>
      </div>
    </div>
  )
}
