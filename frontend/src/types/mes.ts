export type StatusType = 'normal' | 'warning' | 'critical' | 'info' | 'approved' | 'pending'

export type ModuleCode = 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'M6' | 'M7' | 'M8' | 'M9' | 'M10'

// ---------------------------------------------------------------------------
// Role types (5-level permission system)
// ---------------------------------------------------------------------------

export type MESRole =
  | 'admin'      // 시스템 관리자 — 전체 접근
  | 'manager'    // 공장 관리자 — 조회·승인
  | 'engineer'   // 엔지니어 — 공정·설비·AI
  | 'operator'   // 작업자 — 공정 실적 입력
  | 'sales'      // 영업 — 수주·견적·출하
  | 'warehouse'  // 창고 — 입고·재고
  | 'viewer'     // 뷰어 — 읽기 전용

// ---------------------------------------------------------------------------
// Navigation types
// ---------------------------------------------------------------------------

export interface NavChild {
  /** 서브메뉴 고유 경로 식별자 (예: "M1-1") */
  id: string
  label: string
  path: string
  /** lucide-react 아이콘 컴포넌트 이름 (사용처에서 동적 resolve) */
  icon: string
  roles: MESRole[]
}

export interface NavItem {
  /** 모듈 고유 ID (예: "M1") */
  id: ModuleCode
  /** 모듈 코드 — id와 동일, 권한 맵 key로 활용 */
  code: ModuleCode
  label: string
  /** 최상위 경로 (서브메뉴 미선택 시 기본 랜딩) */
  path: string
  /** lucide-react 아이콘 컴포넌트 이름 */
  icon: string
  roles: MESRole[]
  children: NavChild[]
  /** 정렬 순서 */
  order?: number
  /** 조건부 노출 제어 */
  hidden?: boolean
}

// ---------------------------------------------------------------------------
// Existing types — preserved for backward compatibility
// ---------------------------------------------------------------------------

export interface MESUser {
  id: string
  name: string
  /** MESRole 타입으로 강화 (string 허용 유지) */
  role: MESRole | string
  initials: string
  modulePermissions: ModuleCode[]
}

export interface MESAlarm {
  id: string
  level: 'critical' | 'warning'
  message: string
  module: ModuleCode
  timestamp: Date
  acknowledged: boolean
}

/** @deprecated NavItem / NavChild 로 이전 예정 */
export interface LNBMenuItem {
  href: string
  icon: string
  label: string
  moduleCode: ModuleCode
}

/** @deprecated NAVIGATION (navigation.ts) 에서 파생된 데이터를 사용하세요 */
export const LNB_MENU_ITEMS: LNBMenuItem[] = [
  { href: '/dashboard', icon: '📊', label: 'AI 대시보드',    moduleCode: 'M1' },
  { href: '/inventory', icon: '📦', label: '입고재고관리',    moduleCode: 'M2' },
  { href: '/quotation', icon: '💰', label: '수주견적AI',      moduleCode: 'M3' },
  { href: '/shipment',  icon: '🚚', label: '출하물류관리',    moduleCode: 'M4' },
  { href: '/process',   icon: '⚙️', label: '공정관리',        moduleCode: 'M5' },
  { href: '/admin',     icon: '👥', label: '사용자/시스템',   moduleCode: 'M6' },
  { href: '/master',    icon: '📋', label: '기준정보관리',    moduleCode: 'M7' },
  { href: '/data-mgmt', icon: '🗄️', label: '데이터관리',     moduleCode: 'M8' },
  { href: '/ai-agent',  icon: '🤖', label: 'AI Agent',        moduleCode: 'M9' },
  { href: '/kpi',       icon: '📈', label: 'KPI 관리',        moduleCode: 'M10' },
]

export const STATUS_CONFIG: Record<StatusType, { icon: string; label: string; className: string }> = {
  normal:   { icon: '●', label: '정상', className: 'text-mes-normal bg-mes-normal/10 border-mes-normal' },
  warning:  { icon: '▲', label: '주의', className: 'text-mes-warning bg-mes-warning/10 border-mes-warning' },
  critical: { icon: '■', label: '위험', className: 'text-mes-critical bg-mes-critical/10 border-mes-critical' },
  info:     { icon: 'ℹ', label: '정보', className: 'text-mes-info bg-mes-info/10 border-mes-info' },
  approved: { icon: '✓', label: '승인', className: 'text-green-700 bg-green-100 border-green-300' },
  pending:  { icon: '○', label: '대기', className: 'text-gray-500 bg-gray-100 border-gray-300' },
}
