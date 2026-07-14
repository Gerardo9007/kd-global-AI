'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, useEffect, useCallback } from 'react'
import {
  LayoutDashboard,
  PackageOpen,
  PackagePlus,
  PackageSearch,
  Layers,
  Building2,
  ClipboardList,
  FileSearch,
  Upload,
  FilePen,
  GitBranch,
  BadgeCheck,
  Truck,
  CalendarDays,
  ScanLine,
  ClipboardCheck,
  AlertTriangle,
  Settings,
  Settings2,
  Activity,
  SlidersHorizontal,
  History,
  Users,
  UserCog,
  ShieldCheck,
  ScrollText,
  Database,
  Package,
  Wrench,
  Tag,
  HardDrive,
  BarChart3,
  Link2,
  DatabaseBackup,
  CheckCircle2,
  Bot,
  ChartArea,
  BrainCircuit,
  BellRing,
  TrendingUp,
  LineChart,
  Target,
  CalendarSearch,
  FileChartColumn,
  Factory,
  Cpu,
  ChevronDown,
  Circle,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useAuthStore } from '@/stores/auth.store'
import { NAVIGATION } from '@/config/navigation'
import type { MESRole, NavItem as NavItemType, NavChild } from '@/types/mes'

// ---------------------------------------------------------------------------
// 아이콘 이름(string) → lucide-react 컴포넌트 매핑
// navigation.ts 의 icon 필드는 문자열이므로 여기서 동적 resolve 한다.
// ---------------------------------------------------------------------------

const ICON_MAP: Record<string, LucideIcon> = {
  LayoutDashboard,
  PackageOpen,
  PackagePlus,
  PackageSearch,
  Layers,
  Building2,
  ClipboardList,
  FileSearch,
  Upload,
  FilePen,
  GitBranch,
  BadgeCheck,
  Truck,
  TruckIcon: Truck,
  CalendarDays,
  ScanLine,
  ClipboardCheck,
  AlertTriangle,
  Settings,
  Settings2,
  Activity,
  SlidersHorizontal,
  History,
  Users,
  UserCog,
  ShieldCheck,
  ScrollText,
  Database,
  Package,
  Wrench,
  Tag,
  HardDrive,
  BarChart3,
  Link2,
  DatabaseBackup,
  CheckCircle2,
  Bot,
  AreaChart: ChartArea,
  BrainCircuit,
  BellRing,
  TrendingUp,
  LineChart,
  Target,
  CalendarSearch,
  FileBarChart: FileChartColumn,
  Factory,
  Cpu,
}

function resolveIcon(name: string): LucideIcon {
  return ICON_MAP[name] ?? Circle
}

// ---------------------------------------------------------------------------
// 권한 확인 헬퍼 — 사용자 roles(string[]) 가 메뉴의 허용 roles 와 교집합이 있는지
// ---------------------------------------------------------------------------

function hasAccess(userRoles: string[], requiredRoles: MESRole[]): boolean {
  if (!requiredRoles || requiredRoles.length === 0) return true
  return requiredRoles.some((r) => userRoles.includes(r))
}

// ---------------------------------------------------------------------------
// SubMenuItem
// ---------------------------------------------------------------------------

interface SubMenuItemProps {
  item: NavChild
  isActive: boolean
}

function SubMenuItem({ item, isActive }: SubMenuItemProps) {
  return (
    <Link
      href={item.path}
      className={cn(
        'flex items-center gap-2 pl-11 pr-4 py-1.5 text-xs transition-colors duration-100 no-underline',
        isActive
          ? 'text-primary font-semibold bg-primary/5'
          : 'text-muted-foreground hover:text-primary hover:bg-muted'
      )}
    >
      <span
        className={cn(
          'h-1 w-1 rounded-full flex-shrink-0',
          isActive ? 'bg-primary' : 'bg-muted-foreground/50'
        )}
      />
      {item.label}
    </Link>
  )
}

// ---------------------------------------------------------------------------
// NavItem (부모 메뉴 + 아코디언)
// ---------------------------------------------------------------------------

interface NavItemProps {
  item: NavItemType
  collapsed: boolean
  userRoles: string[]
}

function NavItem({ item, collapsed, userRoles }: NavItemProps) {
  const pathname = usePathname()
  const Icon = resolveIcon(item.icon)

  const isParentActive =
    pathname === item.path || pathname.startsWith(item.path + '/')

  const visibleChildren = item.children.filter((c) =>
    hasAccess(userRoles, c.roles)
  )
  const hasChildren = visibleChildren.length > 0

  const [open, setOpen] = useState(isParentActive && hasChildren)

  useEffect(() => {
    if (isParentActive && hasChildren) setOpen(true)
  }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleToggle = useCallback(
    (e: React.MouseEvent) => {
      if (hasChildren && !collapsed) {
        e.preventDefault()
        setOpen((prev) => !prev)
      }
    },
    [hasChildren, collapsed]
  )

  if (collapsed) {
    const linkEl = (
      <Link
        href={item.path}
        className={cn(
          'flex items-center justify-center py-2 w-full transition-colors duration-100 border-l-[3px]',
          isParentActive
            ? 'border-primary bg-primary/5 text-primary'
            : 'border-transparent text-muted-foreground hover:bg-muted hover:text-primary'
        )}
        style={{ minHeight: '40px' }}
      >
        <Icon size={18} strokeWidth={1.75} />
      </Link>
    )

    return (
      <Tooltip>
        <TooltipTrigger render={linkEl} />
        <TooltipContent side="right">{item.label}</TooltipContent>
      </Tooltip>
    )
  }

  return (
    <div>
      <Link
        href={hasChildren ? '#' : item.path}
        onClick={hasChildren ? handleToggle : undefined}
        className={cn(
          'flex items-center gap-3 px-4 py-2 text-sm border-l-[3px] transition-all duration-100 no-underline',
          isParentActive && !hasChildren
            ? 'border-primary bg-primary/5 text-primary font-semibold'
            : isParentActive && hasChildren
            ? 'border-primary text-primary font-semibold'
            : 'border-transparent text-muted-foreground hover:bg-muted hover:text-primary'
        )}
      >
        <Icon size={18} strokeWidth={1.75} className="flex-shrink-0" />
        <span className="flex-1 truncate">{item.label}</span>
        {hasChildren && (
          <span
            className={cn(
              'transition-transform duration-200',
              open ? 'rotate-0' : '-rotate-90'
            )}
          >
            <ChevronDown size={14} strokeWidth={2} />
          </span>
        )}
      </Link>

      {hasChildren && (
        <div
          className={cn(
            'overflow-hidden transition-all duration-200',
            open ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'
          )}
          aria-hidden={!open}
        >
          {visibleChildren.map((sub) => (
            <SubMenuItem
              key={sub.path}
              item={sub}
              isActive={
                pathname === sub.path || pathname.startsWith(sub.path + '/')
              }
            />
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// 모바일 오버레이 backdrop
// ---------------------------------------------------------------------------

interface MobileOverlayProps {
  open: boolean
  onClose: () => void
}

function MobileOverlay({ open, onClose }: MobileOverlayProps) {
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden"
      onClick={onClose}
      aria-hidden="true"
    />
  )
}

// ---------------------------------------------------------------------------
// LNB 메인 컴포넌트
// ---------------------------------------------------------------------------

interface LNBProps {
  collapsed?: boolean
  mobileOpen?: boolean
  onMobileClose?: () => void
}

export function LNB({ collapsed = false, mobileOpen = false, onMobileClose }: LNBProps) {
  const { user } = useAuthStore()
  const userRoles: string[] = user?.roles ?? []

  const visibleMenus = NAVIGATION.filter(
    (item) => !item.hidden && hasAccess(userRoles, item.roles)
  )

  const navContent = (
    <nav
      className={cn(
        'mes-lnb-area sticky flex flex-col gap-0.5 overflow-y-auto border-r border-border bg-card py-3',
        'transition-all duration-200',
        'max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-50 max-lg:shadow-xl',
        mobileOpen ? 'max-lg:translate-x-0' : 'max-lg:-translate-x-full'
      )}
      style={{
        top: 'var(--mes-gnb-height)',
        height: 'calc(100vh - var(--mes-gnb-height))',
        width: collapsed ? 'var(--mes-lnb-width-collapsed)' : 'var(--mes-lnb-width)',
      }}
    >
      {visibleMenus.map((item) => (
        <NavItem
          key={item.id}
          item={item}
          collapsed={collapsed}
          userRoles={userRoles}
        />
      ))}
    </nav>
  )

  return (
    <>
      <MobileOverlay open={mobileOpen} onClose={onMobileClose ?? (() => {})} />
      {navContent}
    </>
  )
}
