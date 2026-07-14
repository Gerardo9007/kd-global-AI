interface SecurityEventBadgeProps {
  eventType: string
  size?: 'sm' | 'md'
}

const EVENT_CONFIG: Record<string, { className: string; label: string }> = {
  PERMISSION_DENIED: {
    className: 'bg-red-100 text-red-700 border border-red-200',
    label: '권한거부',
  },
  LOGIN_FAIL: {
    className: 'bg-orange-100 text-orange-700 border border-orange-200',
    label: '로그인실패',
  },
  LOGIN_SUCCESS: {
    className: 'bg-green-100 text-green-700 border border-green-200',
    label: '로그인성공',
  },
  DATA_CHANGE: {
    className: 'bg-blue-100 text-blue-700 border border-blue-200',
    label: '데이터변경',
  },
  SYSTEM_CHANGE: {
    className: 'bg-purple-100 text-purple-700 border border-purple-200',
    label: '시스템변경',
  },
}

const DEFAULT_CONFIG = {
  className: 'bg-gray-100 text-gray-600 border border-gray-200',
  label: '기타',
}

export function SecurityEventBadge({ eventType, size = 'md' }: SecurityEventBadgeProps) {
  const config = EVENT_CONFIG[eventType] ?? DEFAULT_CONFIG
  const sizeClass =
    size === 'sm' ? 'text-xs px-1.5 py-0.5 rounded' : 'text-sm px-2 py-1 rounded-md'

  return (
    <span className={`inline-flex items-center font-medium ${sizeClass} ${config.className}`}>
      {config.label}
    </span>
  )
}

export default SecurityEventBadge
