'use client'

import { useState, useEffect } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { AIChat, type AIChatMessage } from '@/components/mes/overlay/AIChat'
import { AlarmList, type AlarmItem } from '@/components/mes/m5/AlarmList'
import { AIOptimizationPanel, type OptimizeSuggestion } from '@/components/mes/m5/AIOptimizationPanel'
import { processApi } from '@/lib/api/endpoints/m5'

interface DashboardData {
  processing_progress: number
  equipment_uptime: number
  active_alarms: number
}

interface EquipmentItem {
  id: string
  status: string
  oee?: { oee: number } | null
}

export default function ProcessAIAgentPage() {
  const [messages, setMessages] = useState<AIChatMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [suggestions, setSuggestions] = useState<OptimizeSuggestion[]>([])
  const [dashboard, setDashboard] = useState<DashboardData>({ processing_progress: 0, equipment_uptime: 0, active_alarms: 0 })
  const [recentAlarms, setRecentAlarms] = useState<AlarmItem[]>([])
  const [runningCount, setRunningCount] = useState(0)
  const [sessionId, setSessionId] = useState<string | undefined>(undefined)

  useEffect(() => {
    Promise.all([
      processApi.getDashboard(),
      processApi.listAlarms({ limit: 5 }),
      processApi.listEquipment(),
    ]).then(([dashRes, alarmRes, eqRes]) => {
      setDashboard(dashRes.data as DashboardData)
      setRecentAlarms((alarmRes.data as AlarmItem[]) ?? [])
      const eqs = (eqRes.data as EquipmentItem[]) ?? []
      setRunningCount(eqs.filter(e => e.status === 'running').length)
    }).catch(() => {})
  }, [])

  async function handleSend(message: string) {
    const userMsg: AIChatMessage = { role: 'user', content: message, timestamp: new Date() }
    setMessages(prev => [...prev, userMsg])
    setLoading(true)

    try {
      const res = await processApi.aiOptimize({ message, session_id: sessionId })
      const data = res.data as { answer: string; suggestions: OptimizeSuggestion[]; session_id: string }
      setSessionId(data.session_id)
      setSuggestions(data.suggestions ?? [])
      const assistantMsg: AIChatMessage = {
        role: 'assistant',
        content: data.answer,
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, assistantMsg])
    } catch {
      const errMsg: AIChatMessage = {
        role: 'assistant',
        content: 'AI 서버 연결에 실패했습니다. 잠시 후 다시 시도해 주세요.',
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, errMsg])
    } finally {
      setLoading(false)
    }
  }

  async function handleAckAlarm(alarmId: string) {
    await processApi.ackAlarm(alarmId)
    setRecentAlarms(prev =>
      prev.map(a => a.id === alarmId
        ? { ...a, is_active: false, acked_at: new Date().toISOString(), acked_by_name: '현재 사용자' }
        : a
      )
    )
  }

  const avgOeeDisplay = dashboard.equipment_uptime.toFixed(1)

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="AI 공정 최적화 Agent"
        subtitle="공정 파라미터 분석 · 이상 원인 추론 · 최적화 제안"
      />

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5">
        {/* 좌: AI 채팅 + 제안 카드 */}
        <div className="flex flex-col gap-4">
          <div className="rounded-xl border bg-card p-4">
            <p className="text-xs text-muted-foreground mb-3">
              공정 실시간 데이터·이상감지 이력·설비 OEE를 기반으로 최적화 방안을 제안합니다.
            </p>
            <div className="h-[400px] relative">
              <AIChat
                title="공정 최적화 AI"
                placeholder="예: 반응기 #2 온도 이상의 원인과 조치 방법을 알려주세요"
                onSend={handleSend}
                messages={messages}
                loading={loading}
                className="!static !w-full !h-full !shadow-none !rounded-none !border-0"
              />
            </div>
          </div>

          <AIOptimizationPanel suggestions={suggestions} />
        </div>

        {/* 우: 파라미터 요약 패널 */}
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3">
            <SummaryCard
              title="현재 가동 설비"
              value={runningCount}
              unit="대"
              status="normal"
            />
            <SummaryCard
              title="활성 알람"
              value={dashboard.active_alarms}
              unit="건"
              status={dashboard.active_alarms > 0 ? 'critical' : 'normal'}
            />
            <SummaryCard
              title="설비 가동률"
              value={avgOeeDisplay}
              unit="%"
              status={dashboard.equipment_uptime >= 85 ? 'normal' : dashboard.equipment_uptime >= 60 ? 'warning' : 'critical'}
            />
          </div>

          <div className="rounded-xl border bg-card p-4 space-y-3">
            <h3 className="text-sm font-semibold text-foreground">최근 알람 이력</h3>
            <AlarmList
              alarms={recentAlarms}
              onAck={handleAckAlarm}
              compact={true}
              maxHeight="300px"
            />
          </div>

          {suggestions.length > 0 && (
            <div className="rounded-xl border bg-card p-4 space-y-2">
              <h3 className="text-sm font-semibold text-foreground">제안 파라미터</h3>
              {suggestions.map((s, i) => (
                <div key={i} className="flex items-center gap-2 text-sm py-1.5 border-b border-border last:border-0">
                  <span className="text-muted-foreground flex-1 text-xs">{s.parameter}</span>
                  {s.current_value != null && (
                    <span className="text-muted-foreground text-xs">{s.current_value}</span>
                  )}
                  <span className="text-muted-foreground text-xs">→</span>
                  <span className="font-bold text-blue-700 dark:text-blue-400 text-xs">{s.suggested_value}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
