'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { AlertBanner } from '@/components/mes/feedback/AlertBanner'
import { NotificationChannelCard } from '@/components/mes/admin/NotificationChannelCard'
import { Button } from '@/components/ui/button'
import adminData from '@/mocks/data/admin.json'

const MODULE_LABEL: Record<string, string> = {
  m2: '입고재고관리',
  m5: '공정관리',
}

const THRESHOLD_LABEL: Record<string, { label: string; unit: string }> = {
  inventory_min_kg: { label: '최소 재고', unit: 'kg' },
  equipment_temp_max_celsius: { label: '설비 최대 온도', unit: '°C' },
}

type NotifRow = {
  id: string
  moduleKey: string
  thresholdKey: string
  thresholdValue: number
  emailEnabled: boolean
  smsEnabled: boolean
  popupEnabled: boolean
}

export default function AdminNotificationsPage() {
  const [popupEnabled, setPopupEnabled] = useState(true)
  const [emailEnabled, setEmailEnabled] = useState(true)
  const [smsEnabled, setSmsEnabled] = useState(false)

  const [rows, setRows] = useState<NotifRow[]>(
    adminData.notificationSettings.map((s) => ({ ...s }))
  )

  const [showBanner, setShowBanner] = useState(false)

  function handleSave(id: string) {
    // Mock save — no real API call
    setShowBanner(true)
    setTimeout(() => setShowBanner(false), 3000)
  }

  function updateRow(id: string, patch: Partial<NotifRow>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="알림 설정" subtitle="알림 채널 및 임계값 설정" />

      {showBanner && (
        <AlertBanner
          message="설정이 저장되었습니다."
          onDismiss={() => setShowBanner(false)}
          className="bg-green-50 border-green-200 border-l-green-600 dark:bg-green-950/30 dark:border-green-800 dark:border-l-green-500"
        />
      )}

      {/* Channel toggles */}
      <section>
        <h2 className="text-base font-semibold text-foreground mb-3">알림 채널</h2>
        <div className="flex flex-row gap-4">
          <div className="flex-1">
            <NotificationChannelCard
              channel="popup"
              enabled={popupEnabled}
              onToggle={setPopupEnabled}
            />
          </div>
          <div className="flex-1">
            <NotificationChannelCard
              channel="email"
              enabled={emailEnabled}
              onToggle={setEmailEnabled}
            />
          </div>
          <div className="flex-1">
            <NotificationChannelCard
              channel="sms"
              enabled={smsEnabled}
              onToggle={setSmsEnabled}
            />
          </div>
        </div>
      </section>

      {/* Threshold settings table */}
      <section>
        <h2 className="text-base font-semibold text-foreground mb-3">모듈별 알림 임계값</h2>
        <div className="rounded-lg border bg-card overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-4 py-3 text-left font-medium text-muted-foreground">모듈</th>
                <th className="px-4 py-3 text-left font-medium text-muted-foreground">알림 조건</th>
                <th className="px-4 py-3 text-left font-medium text-muted-foreground">임계값</th>
                <th className="px-4 py-3 text-center font-medium text-muted-foreground">이메일</th>
                <th className="px-4 py-3 text-center font-medium text-muted-foreground">SMS</th>
                <th className="px-4 py-3 text-center font-medium text-muted-foreground">팝업</th>
                <th className="px-4 py-3 text-center font-medium text-muted-foreground">저장</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => {
                const modLabel = MODULE_LABEL[row.moduleKey] ?? row.moduleKey
                const thresh = THRESHOLD_LABEL[row.thresholdKey]
                const condLabel = thresh?.label ?? row.thresholdKey
                const unit = thresh?.unit ?? ''
                return (
                  <tr
                    key={row.id}
                    className={idx % 2 === 0 ? 'bg-background' : 'bg-muted/20'}
                  >
                    <td className="px-4 py-3 font-medium text-foreground">{modLabel}</td>
                    <td className="px-4 py-3 text-muted-foreground">{condLabel}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          value={row.thresholdValue}
                          onChange={(e) =>
                            updateRow(row.id, { thresholdValue: Number(e.target.value) })
                          }
                          className="w-20 rounded border border-input bg-background px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                        <span className="text-muted-foreground text-xs">{unit}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={row.emailEnabled}
                        onChange={(e) => updateRow(row.id, { emailEnabled: e.target.checked })}
                        className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={row.smsEnabled}
                        onChange={(e) => updateRow(row.id, { smsEnabled: e.target.checked })}
                        className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={row.popupEnabled}
                        onChange={(e) => updateRow(row.id, { popupEnabled: e.target.checked })}
                        className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleSave(row.id)}
                        className="h-7 text-xs"
                      >
                        저장
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
