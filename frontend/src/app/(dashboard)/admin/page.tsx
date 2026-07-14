'use client'

import { useState, useMemo } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { SegmentControl } from '@/components/mes/input/SegmentControl'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { Button } from '@/components/ui/button'
import UserActionMenu from '@/components/mes/admin/UserActionMenu'
import RolePermissionMatrix from '@/components/mes/admin/RolePermissionMatrix'
import UserEditModal from '@/components/mes/admin/UserEditModal'
import { getArray, str } from '@/lib/mock-data'
import adminData from '@/mocks/data/admin.json'
import { adminApi } from '@/lib/api/endpoints/admin'
import type { StatusType } from '@/types/mes'

const TAB_OPTIONS = [
  { value: 'users', label: '사용자 목록' },
  { value: 'permissions', label: '권한 매트릭스' },
]

const ROLE_FILTER_OPTIONS = [
  { value: 'all', label: '전체 역할' },
  { value: 'system_admin', label: '시스템관리자' },
  { value: 'manager', label: '생산관리자' },
  { value: 'operator', label: '현장작업자' },
  { value: 'quality_mgr', label: '품질관리자' },
  { value: 'executive', label: '경영진' },
]

interface UserRow {
  id: string
  employeeNo: string
  name: string
  role: string
  roleId?: string
  department: string
  email?: string
  status: string
  lastLogin: string
}

const initialRoles = getArray(adminData, 'roles') as Array<{
  id: string
  code: string
  name: string
  permissions: Record<string, { create: boolean; read: boolean; update: boolean; delete: boolean }>
}>

const statusToType = (status: string): StatusType => {
  if (status === 'locked') return 'error'
  return 'normal'
}

function mapRow(u: Record<string, unknown>): UserRow {
  return {
    id: str(u.id ?? u.user_id),
    employeeNo: str(u.employeeNo ?? u.employee_no),
    name: str(u.name),
    role: str(u.role ?? u.role_code),
    roleId: str(u.roleId ?? u.role_id) || undefined,
    department: str(u.department),
    email: str(u.email) || undefined,
    status: str(u.status, 'normal'),
    lastLogin: str(u.lastLogin ?? u.last_login),
  }
}

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState('users')
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [rows, setRows] = useState<UserRow[]>(() =>
    getArray(adminData, 'users').map(mapRow)
  )
  const [editTarget, setEditTarget] = useState<UserRow | null>(null)
  const [modalOpen, setModalOpen] = useState(false)

  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      const matchesSearch =
        searchQuery === '' ||
        row.employeeNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
        row.name.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesRole = roleFilter === 'all' || row.role === roleFilter
      return matchesSearch && matchesRole
    })
  }, [rows, searchQuery, roleFilter])

  function openCreate() {
    setEditTarget(null)
    setModalOpen(true)
  }

  function openEdit(userId: string) {
    const target = rows.find((r) => r.id === userId) ?? null
    setEditTarget(target)
    setModalOpen(true)
  }

  async function handleSave(data: Partial<UserRow>) {
    if (editTarget) {
      await adminApi.updateUser(editTarget.id, {
        name: data.name,
        role_id: data.roleId,
        department: data.department,
        email: data.email,
      })
      setRows((prev) =>
        prev.map((r) => (r.id === editTarget.id ? { ...r, ...data } : r))
      )
    } else {
      const res = await adminApi.createUser({
        employee_no: data.employeeNo ?? '',
        name: data.name ?? '',
        role_id: data.roleId,
        department: data.department,
        email: data.email,
      })
      const created = res.data.data
      setRows((prev) => [...prev, mapRow(created as unknown as Record<string, unknown>)])
    }
  }

  async function handleResetPassword(userId: string) {
    await adminApi.resetPassword(userId)
  }

  async function handleToggleLock(userId: string) {
    const res = await adminApi.toggleLock(userId)
    const newStatus = res.data.data.status
    setRows((prev) =>
      prev.map((r) => (r.id === userId ? { ...r, status: newStatus } : r))
    )
  }

  async function handleDelete(userId: string) {
    await adminApi.deleteUser(userId)
    setRows((prev) => prev.filter((r) => r.id !== userId))
  }

  const COLUMNS: Column<UserRow>[] = [
    { key: 'employeeNo', header: '사번', width: '90px' },
    { key: 'name', header: '이름', sortable: true },
    { key: 'role', header: '역할' },
    { key: 'department', header: '부서' },
    {
      key: 'status',
      header: '상태',
      width: '90px',
      render: (v) => <StatusBadge status={statusToType(String(v))} size="sm" />,
    },
    { key: 'lastLogin', header: '마지막 로그인', sortable: true },
    {
      key: 'id',
      header: '액션',
      width: '60px',
      render: (_, row) => (
        <UserActionMenu
          userId={row.id}
          userName={row.name}
          status={row.status}
          onEdit={openEdit}
          onResetPassword={handleResetPassword}
          onToggleLock={handleToggleLock}
          onDelete={handleDelete}
        />
      ),
    },
  ]

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="사용자/시스템관리"
        subtitle="사용자 계정 및 권한 관리"
        actions={
          activeTab === 'users' ? (
            <Button size="sm" onClick={openCreate}>+ 사용자 추가</Button>
          ) : undefined
        }
      />

      <SegmentControl
        options={TAB_OPTIONS}
        value={activeTab}
        onChange={setActiveTab}
      />

      {activeTab === 'users' && (
        <>
          <FilterBar
            onSearch={setSearchQuery}
            searchPlaceholder="사번·이름 검색..."
            filters={[
              {
                key: 'role',
                label: '역할',
                placeholder: '전체 역할',
                options: ROLE_FILTER_OPTIONS,
                onChange: setRoleFilter,
              },
            ]}
          />
          <DataTable<UserRow>
            columns={COLUMNS}
            data={filteredRows}
            rowClassName={(row) => row.status === 'locked' ? 'bg-red-50' : undefined}
            pagination={{
              page: 1,
              pageSize: 10,
              total: filteredRows.length,
              onChange: () => {},
            }}
          />
        </>
      )}

      {activeTab === 'permissions' && (
        <RolePermissionMatrix roles={initialRoles} />
      )}

      <UserEditModal
        user={editTarget}
        roles={initialRoles}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
      />
    </div>
  )
}
