'use client'
import { useEffect, useRef, useCallback } from 'react'
import { useAuthStore } from '@/stores/auth.store'

const WS_BASE = process.env.NEXT_PUBLIC_WS_URL ?? 'ws://localhost:8000'

interface Options<T> {
  path: string
  onMessage: (data: T) => void
  enabled?: boolean
}

export function useWebSocket<T>({ path, onMessage, enabled = true }: Options<T>) {
  const token = useAuthStore((s) => s.accessToken)
  const wsRef = useRef<WebSocket | null>(null)
  const handlerRef = useRef(onMessage)
  handlerRef.current = onMessage

  const connect = useCallback(() => {
    if (!token || !enabled) return
    const url = `${WS_BASE}${path}?token=${token}`
    const ws = new WebSocket(url)
    wsRef.current = ws

    ws.onmessage = (e) => {
      try {
        handlerRef.current(JSON.parse(e.data) as T)
      } catch {
        // 파싱 실패 무시
      }
    }
    ws.onclose = (e) => {
      if (e.code !== 1000 && enabled) {
        setTimeout(connect, 3_000)
      }
    }
  }, [path, token, enabled])

  useEffect(() => {
    if (!enabled) return
    connect()
    return () => wsRef.current?.close(1000)
  }, [connect, enabled])
}
