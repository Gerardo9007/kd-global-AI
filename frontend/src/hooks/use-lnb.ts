'use client'

import { useState, useEffect, useCallback } from 'react'
import { usePathname } from 'next/navigation'
import { NAVIGATION } from '@/config/navigation'

// ---------------------------------------------------------------------------
// 서브메뉴 열림/닫힘 상태 관리
// ---------------------------------------------------------------------------

type OpenMap = Record<string, boolean>

function buildInitialOpenMap(pathname: string): OpenMap {
  const map: OpenMap = {}
  for (const item of NAVIGATION) {
    if (item.children.length > 0 && pathname.startsWith(item.path)) {
      map[item.path] = true
    }
  }
  return map
}

export function useLNBAccordion() {
  const pathname = usePathname()
  const [openMap, setOpenMap] = useState<OpenMap>(() => buildInitialOpenMap(pathname))

  // 경로 변경 시 해당 섹션 자동 펼침 (이미 열린 항목은 유지)
  useEffect(() => {
    setOpenMap((prev) => {
      const next = { ...prev }
      for (const item of NAVIGATION) {
        if (item.children.length > 0 && pathname.startsWith(item.path)) {
          next[item.path] = true
        }
      }
      return next
    })
  }, [pathname])

  const toggle = useCallback((href: string) => {
    setOpenMap((prev) => ({ ...prev, [href]: !prev[href] }))
  }, [])

  const isOpen = useCallback(
    (href: string) => !!openMap[href],
    [openMap]
  )

  return { isOpen, toggle }
}

// ---------------------------------------------------------------------------
// LNB collapsed 상태 (localStorage 영속)
// ---------------------------------------------------------------------------

export function useLNB() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem('mes-lnb-collapsed')
    if (saved !== null) setCollapsed(saved === 'true')
  }, [])

  const toggle = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev
      localStorage.setItem('mes-lnb-collapsed', String(next))
      return next
    })
  }, [])

  const openMobile = useCallback(() => setMobileOpen(true), [])
  const closeMobile = useCallback(() => setMobileOpen(false), [])

  return { collapsed, toggle, mobileOpen, openMobile, closeMobile }
}
