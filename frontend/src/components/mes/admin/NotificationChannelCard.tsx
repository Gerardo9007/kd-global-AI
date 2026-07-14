'use client'

import { Mail, MessageSquare, Bell } from 'lucide-react'

interface NotificationChannelCardProps {
  channel: 'email' | 'sms' | 'popup'
  enabled: boolean
  onToggle: (enabled: boolean) => void
}

const CHANNEL_CONFIG = {
  email: { label: '이메일', Icon: Mail },
  sms: { label: 'SMS', Icon: MessageSquare },
  popup: { label: '화면 팝업', Icon: Bell },
}

export function NotificationChannelCard({ channel, enabled, onToggle }: NotificationChannelCardProps) {
  const { label, Icon } = CHANNEL_CONFIG[channel]

  return (
    <div className="flex items-center justify-between p-4 border border-gray-200 rounded-lg bg-white">
      <div className="flex items-center gap-3">
        <Icon className="w-5 h-5 text-gray-500" />
        <span className="text-sm font-medium text-gray-700">{label}</span>
      </div>
      <button
        type="button"
        onClick={() => onToggle(!enabled)}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 ${
          enabled ? 'bg-green-500' : 'bg-gray-300'
        }`}
        aria-pressed={enabled}
        aria-label={`${label} 알림 ${enabled ? '끄기' : '켜기'}`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
            enabled ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  )
}

export default NotificationChannelCard
