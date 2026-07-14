'use client'

import { useState, useRef, useEffect } from 'react'
import { Send, Minus, Maximize2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'

export interface AIChatMessage {
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

interface AIChatProps {
  title?: string
  placeholder?: string
  onSend: (message: string) => Promise<void>
  messages: AIChatMessage[]
  loading?: boolean
  position?: 'bottom-right' | 'bottom-left'
  className?: string
}

export function AIChat({
  title = 'AI Agent',
  placeholder = '메시지를 입력하세요...',
  onSend,
  messages,
  loading,
  position = 'bottom-right',
  className,
}: AIChatProps) {
  const [minimized, setMinimized] = useState(false)
  const [input, setInput] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = async () => {
    const text = input.trim()
    if (!text || loading) return
    setInput('')
    await onSend(text)
  }

  return (
    <div
      className={cn(
        'fixed bottom-6 z-40 w-[340px] rounded-xl border border-border bg-card shadow-lg flex flex-col',
        position === 'bottom-right' ? 'right-6' : 'left-6',
        minimized ? 'h-12' : 'h-[480px]',
        'transition-all duration-200',
        className
      )}
    >
      {/* 헤더 */}
      <div className="flex items-center justify-between px-4 h-12 border-b border-border shrink-0">
        <div className="flex items-center gap-2">
          <span>🤖</span>
          <span className="font-semibold text-sm">{title}</span>
          {loading && <span className="text-xs text-muted-foreground animate-pulse">응답 중...</span>}
        </div>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMinimized(v => !v)}>
            {minimized ? <Maximize2 size={14} /> : <Minus size={14} />}
          </Button>
        </div>
      </div>

      {!minimized && (
        <>
          {/* 메시지 영역 */}
          <ScrollArea className="flex-1 p-3">
            {messages.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-8">
                무엇이든 물어보세요
              </p>
            ) : (
              messages.map((msg, i) => (
                <div
                  key={i}
                  className={cn(
                    'mb-3 flex',
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  )}
                >
                  <div
                    className={cn(
                      'max-w-[80%] rounded-xl px-3 py-2 text-sm',
                      msg.role === 'user'
                        ? 'bg-primary text-primary-foreground rounded-br-none'
                        : 'bg-muted text-foreground rounded-bl-none'
                    )}
                  >
                    {msg.content}
                  </div>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </ScrollArea>

          {/* 입력 영역 */}
          <div className="flex gap-2 p-3 border-t border-border shrink-0">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={placeholder}
              className="text-sm h-8"
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
              disabled={loading}
            />
            <Button size="icon" className="h-8 w-8 shrink-0" onClick={handleSend} disabled={!input.trim() || loading}>
              <Send size={14} />
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
