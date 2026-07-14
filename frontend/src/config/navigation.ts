import type { ModuleCode, MESRole, NavItem } from '@/types/mes'

export const ALL_ROLES: MESRole[] = [
  'admin', 'manager', 'engineer', 'operator', 'sales', 'warehouse', 'viewer',
]

export const NAVIGATION: NavItem[] = [
  // -------------------------------------------------------------------------
  // M1 — AI 대시보드
  // -------------------------------------------------------------------------
  {
    id: 'M1', code: 'M1', label: 'AI 대시보드',
    path: '/dashboard', icon: 'LayoutDashboard', roles: ALL_ROLES, order: 1,
    children: [
      { id: 'M1-1', label: '생산현황분석',      path: '/dashboard/production', icon: 'Factory',    roles: ALL_ROLES },
      { id: 'M1-2', label: '품질현황분석',      path: '/dashboard/quality',    icon: 'ShieldCheck', roles: ALL_ROLES },
      { id: 'M1-3', label: '설비상태 모니터링', path: '/dashboard/equipment',  icon: 'Cpu',         roles: ALL_ROLES },
      { id: 'M1-4', label: '출하현황분석',      path: '/dashboard/shipment',   icon: 'TruckIcon',   roles: ALL_ROLES },
    ],
  },

  // -------------------------------------------------------------------------
  // M2 — 입고재고관리
  // -------------------------------------------------------------------------
  {
    id: 'M2', code: 'M2', label: '입고재고관리',
    path: '/inventory', icon: 'PackageOpen',
    roles: ['admin', 'manager', 'warehouse', 'viewer'], order: 2,
    children: [
      { id: 'M2-1', label: '입고관리',        path: '/inventory/receiving',       icon: 'PackagePlus',  roles: ['admin', 'manager', 'warehouse', 'viewer'] },
      { id: 'M2-2', label: '원자재 이력조회', path: '/inventory/materials',       icon: 'Layers',       roles: ['admin', 'manager', 'warehouse', 'viewer'] },
      { id: 'M2-3', label: '입고 데이터관리', path: '/inventory/data',            icon: 'ClipboardList', roles: ['admin', 'manager', 'warehouse'] },
      { id: 'M2-4', label: '공급처 품질분석', path: '/inventory/supplier-quality', icon: 'Building2',   roles: ['admin', 'manager', 'warehouse', 'viewer'] },
      { id: 'M2-5', label: '입고 AI Agent',   path: '/inventory/ai-agent',        icon: 'Bot',          roles: ALL_ROLES },
    ],
  },

  // -------------------------------------------------------------------------
  // M3 — 수주견적AI관리
  // -------------------------------------------------------------------------
  {
    id: 'M3', code: 'M3', label: '수주견적AI관리',
    path: '/quotation', icon: 'FileSearch',
    roles: ['admin', 'manager', 'sales', 'engineer', 'viewer'], order: 3,
    children: [
      { id: 'M3-1', label: 'CAD도면분석',       path: '/quotation/cad-analysis',    icon: 'Upload',      roles: ['admin', 'manager', 'sales', 'engineer'] },
      { id: 'M3-2', label: '객체인식 결과관리', path: '/quotation/recognition',     icon: 'ScanLine',    roles: ['admin', 'manager', 'sales', 'engineer'] },
      { id: 'M3-3', label: '견적자동산출',      path: '/quotation/auto-quote',      icon: 'FilePen',     roles: ['admin', 'manager', 'sales', 'viewer'] },
      { id: 'M3-4', label: 'BOM자동생성',       path: '/quotation/bom',             icon: 'GitBranch',   roles: ['admin', 'manager', 'engineer', 'sales'] },
      { id: 'M3-5', label: 'ML분석',            path: '/quotation/ml-analysis',     icon: 'TrendingUp',  roles: ['admin', 'manager', 'engineer'] },
      { id: 'M3-6', label: '영향요인분석',      path: '/quotation/impact-analysis', icon: 'BarChart3',   roles: ['admin', 'manager', 'engineer', 'viewer'] },
    ],
  },

  // -------------------------------------------------------------------------
  // M4 — 출하물류관리
  // -------------------------------------------------------------------------
  {
    id: 'M4', code: 'M4', label: '출하물류관리',
    path: '/shipment', icon: 'Truck',
    roles: ['admin', 'manager', 'sales', 'warehouse', 'viewer'], order: 4,
    children: [
      { id: 'M4-1', label: '출하관리',       path: '/shipment/management',  icon: 'CalendarDays',   roles: ['admin', 'manager', 'sales', 'warehouse'] },
      { id: 'M4-2', label: 'LOT추적관리',    path: '/shipment/lot-tracking', icon: 'ScanLine',       roles: ['admin', 'manager', 'sales', 'warehouse', 'viewer'] },
      { id: 'M4-3', label: '검사결과관리',   path: '/shipment/inspection',   icon: 'ClipboardCheck', roles: ['admin', 'manager', 'warehouse'] },
      { id: 'M4-4', label: '클레임분석',     path: '/shipment/claims',       icon: 'AlertTriangle',  roles: ['admin', 'manager', 'sales'] },
      { id: 'M4-5', label: '출하 AI Agent',  path: '/shipment/ai-agent',     icon: 'Bot',            roles: ALL_ROLES },
    ],
  },

  // -------------------------------------------------------------------------
  // M5 — 공정관리
  // -------------------------------------------------------------------------
  {
    id: 'M5', code: 'M5', label: '공정관리',
    path: '/process', icon: 'Settings',
    roles: ['admin', 'manager', 'engineer', 'operator', 'viewer'], order: 5,
    children: [
      { id: 'M5-1', label: '공정실적관리',         path: '/process/performance',    icon: 'ClipboardList',   roles: ['admin', 'manager', 'engineer', 'operator', 'viewer'] },
      { id: 'M5-2', label: '공정 데이터 모니터링', path: '/process/data-monitoring', icon: 'Activity',        roles: ['admin', 'manager', 'engineer', 'operator', 'viewer'] },
      { id: 'M5-3', label: '작업조건관리',         path: '/process/work-conditions', icon: 'SlidersHorizontal', roles: ['admin', 'manager', 'engineer'] },
      { id: 'M5-4', label: '공정이력조회',         path: '/process/history',         icon: 'History',         roles: ['admin', 'manager', 'engineer', 'viewer'] },
      { id: 'M5-5', label: '공정데이터분석',       path: '/process/data-analysis',   icon: 'AreaChart',       roles: ['admin', 'manager', 'engineer', 'viewer'] },
    ],
  },

  // -------------------------------------------------------------------------
  // M6 — 사용자/시스템관리
  // -------------------------------------------------------------------------
  {
    id: 'M6', code: 'M6', label: '사용자/시스템관리',
    path: '/admin', icon: 'Users', roles: ['admin'], order: 6,
    children: [
      { id: 'M6-1', label: '사용자 관리', path: '/admin/users',         icon: 'UserCog',   roles: ['admin'] },
      { id: 'M6-2', label: '로그 관리',   path: '/admin/logs',          icon: 'ScrollText', roles: ['admin'] },
      { id: 'M6-3', label: '알림 설정',   path: '/admin/notifications', icon: 'BellRing',  roles: ['admin'] },
      { id: 'M6-4', label: '시스템 설정', path: '/admin/settings',      icon: 'Settings2', roles: ['admin'] },
    ],
  },

  // -------------------------------------------------------------------------
  // M7 — 기준정보관리
  // -------------------------------------------------------------------------
  {
    id: 'M7', code: 'M7', label: '기준정보관리',
    path: '/master', icon: 'Database',
    roles: ['admin', 'manager', 'engineer', 'viewer'], order: 7,
    children: [
      { id: 'M7-1', label: '품질기준 관리', path: '/master/quality-standards', icon: 'ShieldCheck', roles: ['admin', 'manager', 'engineer'] },
      { id: 'M7-2', label: '작업표준관리',  path: '/master/work-standards',    icon: 'Wrench',      roles: ['admin', 'manager', 'engineer'] },
      { id: 'M7-3', label: '코드관리',      path: '/master/codes',             icon: 'Tag',         roles: ['admin'] },
    ],
  },

  // -------------------------------------------------------------------------
  // M8 — 데이터관리
  // -------------------------------------------------------------------------
  {
    id: 'M8', code: 'M8', label: '데이터관리',
    path: '/data-mgmt', icon: 'HardDrive',
    roles: ['admin', 'manager', 'viewer'], order: 8,
    children: [
      { id: 'M8-1', label: '데이터통합관리',    path: '/data-mgmt/integration',  icon: 'Link2',        roles: ['admin', 'manager'] },
      { id: 'M8-2', label: '데이터조회',        path: '/data-mgmt/search',        icon: 'BarChart3',    roles: ['admin', 'manager', 'viewer'] },
      { id: 'M8-3', label: '데이터시각화',      path: '/data-mgmt/visualization', icon: 'AreaChart',    roles: ['admin', 'manager', 'viewer'] },
      { id: 'M8-4', label: '데이터 다운로드',   path: '/data-mgmt/download',      icon: 'CheckCircle2', roles: ['admin', 'manager', 'viewer'] },
      { id: 'M8-5', label: 'AI학습 데이터관리', path: '/data-mgmt/ai-training',   icon: 'BrainCircuit', roles: ['admin', 'manager', 'engineer'] },
    ],
  },

  // -------------------------------------------------------------------------
  // M9 — AI Agent 통합관리
  // -------------------------------------------------------------------------
  {
    id: 'M9', code: 'M9', label: 'AI Agent 통합관리',
    path: '/ai-agent', icon: 'Bot',
    roles: ['admin', 'manager', 'engineer', 'viewer'], order: 9,
    children: [
      { id: 'M9-1', label: '통합 AI질의',    path: '/ai-agent/unified-query',    icon: 'BrainCircuit', roles: ALL_ROLES },
      { id: 'M9-2', label: '생산/품질 분석', path: '/ai-agent/analysis',         icon: 'TrendingUp',   roles: ['admin', 'manager', 'engineer', 'viewer'] },
      { id: 'M9-3', label: '의사결정 지원',  path: '/ai-agent/decision-support', icon: 'AreaChart',    roles: ['admin', 'manager', 'viewer'] },
      { id: 'M9-4', label: '알림 및 추천',   path: '/ai-agent/recommendations',  icon: 'BellRing',     roles: ['admin', 'manager', 'engineer', 'viewer'] },
      { id: 'M9-5', label: '사용자 질문이력', path: '/ai-agent/query-history',   icon: 'History',      roles: ['admin', 'manager', 'engineer', 'viewer'] },
    ],
  },

  // -------------------------------------------------------------------------
  // M10 — KPI 관리
  // -------------------------------------------------------------------------
  {
    id: 'M10', code: 'M10', label: 'KPI 관리',
    path: '/kpi', icon: 'LineChart',
    roles: ['admin', 'manager', 'viewer'], order: 10,
    children: [
      { id: 'M10-1', label: '생산성 KPI 조회', path: '/kpi/productivity', icon: 'Factory',     roles: ['admin', 'manager', 'viewer'] },
      { id: 'M10-2', label: '품질 KPI 조회',   path: '/kpi/quality',      icon: 'ShieldCheck', roles: ['admin', 'manager', 'viewer'] },
      { id: 'M10-3', label: 'KPI 관리',        path: '/kpi/management',   icon: 'Target',      roles: ['admin', 'manager'] },
    ],
  },
]

// ---------------------------------------------------------------------------
// Helper utilities
// ---------------------------------------------------------------------------

export function getNavigationByRole(role: MESRole): NavItem[] {
  return NAVIGATION.filter((item) => item.roles.includes(role)).map((item) => ({
    ...item,
    children: item.children.filter((child) => child.roles.includes(role)),
  }))
}

export function findNavItemByPath(path: string): NavItem | undefined {
  return NAVIGATION.find(
    (item) => path === item.path || path.startsWith(item.path + '/'),
  )
}

export function findNavChildByPath(
  path: string,
): import('@/types/mes').NavChild | undefined {
  for (const item of NAVIGATION) {
    const child = item.children.find(
      (c) => path === c.path || path.startsWith(c.path + '/'),
    )
    if (child) return child
  }
  return undefined
}

export function findNavItemByCode(code: ModuleCode): NavItem | undefined {
  return NAVIGATION.find((item) => item.code === code)
}
