import { apiClient } from '@/lib/api/client'

const BASE = '/admin'

// ── Types ──────────────────────────────────────────────────────────────────

export interface UserRow {
  user_id: string
  employee_no: string
  name: string
  email?: string
  department?: string
  role_id?: string
  role_code?: string
  role_name?: string
  status: string
  login_failures: number
  is_force_change_password: boolean
  last_login?: string
  created_at?: string
  updated_at?: string
}

export interface RoleRow {
  role_id: string
  code: string
  name: string
  permissions: Record<string, { create: boolean; read: boolean; update: boolean; delete: boolean }>
}

export interface AuditLogRow {
  id: string
  event_type: string
  severity: string
  user_id?: string
  user_name?: string
  ip?: string
  description?: string
  timestamp?: string
}

export interface NotificationSetting {
  id: string
  module_key: string
  threshold_key: string
  threshold_value?: number
  email_enabled: boolean
  sms_enabled: boolean
  popup_enabled: boolean
  recipients: string[]
}

export interface SystemSetting {
  key: string
  value: string
  description?: string
  updated_at?: string
}

// ── Users ──────────────────────────────────────────────────────────────────

export const adminApi = {
  // Users
  listUsers: (params?: { page?: number; page_size?: number; search?: string; role_code?: string }) =>
    apiClient.get<{ data: { items: UserRow[]; total: number; page: number } }>(`${BASE}/users`, { params }),

  getUser: (userId: string) =>
    apiClient.get<{ data: UserRow }>(`${BASE}/users/${userId}`),

  createUser: (body: { employee_no: string; name: string; role_id?: string; department?: string; email?: string }) =>
    apiClient.post<{ data: UserRow & { temp_password: string } }>(`${BASE}/users`, body),

  updateUser: (userId: string, body: { name?: string; role_id?: string; department?: string; email?: string; status?: string }) =>
    apiClient.put<{ data: UserRow }>(`${BASE}/users/${userId}`, body),

  deleteUser: (userId: string) =>
    apiClient.delete(`${BASE}/users/${userId}`),

  resetPassword: (userId: string) =>
    apiClient.patch<{ data: { user_id: string; temp_password: string } }>(`${BASE}/users/${userId}/password`),

  toggleLock: (userId: string) =>
    apiClient.patch<{ data: { user_id: string; status: string } }>(`${BASE}/users/${userId}/lock`),

  // Roles
  listRoles: () =>
    apiClient.get<{ data: { items: Pick<RoleRow, 'role_id' | 'code' | 'name'>[] } }>(`${BASE}/roles`),

  listRolesWithPermissions: () =>
    apiClient.get<{ data: { items: RoleRow[] } }>(`${BASE}/roles/permissions`),

  updateRolePermissions: (roleId: string, permissions: RoleRow['permissions']) =>
    apiClient.put<{ data: RoleRow }>(`${BASE}/roles/${roleId}/permissions`, { permissions }),

  // Audit Logs
  listAuditLogs: (params?: { page?: number; page_size?: number; event_type?: string }) =>
    apiClient.get<{ data: { items: AuditLogRow[]; total: number; page: number } }>(`${BASE}/audit-logs`, { params }),

  // Notification Settings
  listNotificationSettings: () =>
    apiClient.get<{ data: { items: NotificationSetting[] } }>(`${BASE}/notifications/settings`),

  updateNotificationSetting: (id: string, body: Partial<Pick<NotificationSetting, 'email_enabled' | 'sms_enabled' | 'popup_enabled' | 'threshold_value' | 'recipients'>>) =>
    apiClient.put<{ data: NotificationSetting }>(`${BASE}/notifications/settings/${id}`, body),

  // System Settings
  listSystemSettings: () =>
    apiClient.get<{ data: { items: SystemSetting[] } }>(`${BASE}/system/settings`),

  updateSystemSetting: (key: string, value: string) =>
    apiClient.put<{ data: SystemSetting }>(`${BASE}/system/settings/${key}`, { value }),
}
