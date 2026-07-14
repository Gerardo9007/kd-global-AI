'use client'

import { useEffect } from 'react'

export function MSWInit() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_USE_MSW !== 'true') return
    import('../mocks/browser').then(({ worker }) => {
      worker.start({ onUnhandledRequest: 'bypass' })
    })
  }, [])
  return null
}
