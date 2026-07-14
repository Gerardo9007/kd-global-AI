'use client'

import { toast } from 'sonner'
import { Toaster } from '@/components/ui/sonner'
import type { StatusType } from '@/types/mes'

const STATUS_ICONS: Record<StatusType, string> = {
  normal:   '●',
  warning:  '▲',
  critical: '■',
  info:     'ℹ',
  approved: '✓',
  pending:  '○',
}

export const mesToast = {
  normal:   (msg: string) => toast.success(msg, { icon: STATUS_ICONS.normal }),
  warning:  (msg: string) => toast.warning(msg, { icon: STATUS_ICONS.warning }),
  critical: (msg: string) => toast.error(msg, { icon: STATUS_ICONS.critical }),
  info:     (msg: string) => toast.info(msg, { icon: STATUS_ICONS.info }),
  approved: (msg: string) => toast.success(msg, { icon: STATUS_ICONS.approved }),
  success:  (msg: string) => toast.success(msg),
  error:    (msg: string) => toast.error(msg),
}

export { Toaster as MESToaster }
