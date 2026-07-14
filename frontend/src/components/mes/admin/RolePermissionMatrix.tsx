'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface RolePermission {
  create: boolean
  read: boolean
  update: boolean
  delete: boolean
}

interface RoleData {
  id: string
  code: string
  name: string
  permissions: Record<string, RolePermission>
}

interface Props {
  roles: RoleData[]
  onSave?: (roleId: string, permissions: Record<string, RolePermission>) => Promise<void>
  readOnly?: boolean
}

const MODULE_LABELS: Record<string, string> = {
  m1: 'AI 대시보드',
  m2: '입고재고관리',
  m3: '수주견적AI',
  m4: '출하물류',
  m5: '공정관리',
  m6: '사용자관리',
  m7: '기준정보',
  m8: '데이터관리',
  m9: 'AI Agent',
  m10: 'KPI관리',
}

const MODULE_KEYS = Object.keys(MODULE_LABELS)
const CRUD_KEYS: Array<keyof RolePermission> = ['create', 'read', 'update', 'delete']
const CRUD_LABELS: Record<keyof RolePermission, string> = {
  create: 'C',
  read: 'R',
  update: 'U',
  delete: 'D',
}

function defaultPermission(): RolePermission {
  return { create: false, read: false, update: false, delete: false }
}

export default function RolePermissionMatrix({ roles, onSave, readOnly = false }: Props) {
  const [localPerms, setLocalPerms] = useState<Record<string, Record<string, RolePermission>>>(
    () =>
      Object.fromEntries(
        roles.map((role) => [
          role.id,
          Object.fromEntries(
            MODULE_KEYS.map((mod) => [mod, role.permissions[mod] ?? defaultPermission()])
          ),
        ])
      )
  )
  const [saving, setSaving] = useState<Record<string, boolean>>({})

  const togglePerm = (
    roleId: string,
    moduleKey: string,
    crud: keyof RolePermission
  ) => {
    if (readOnly) return
    setLocalPerms((prev) => ({
      ...prev,
      [roleId]: {
        ...prev[roleId],
        [moduleKey]: {
          ...prev[roleId][moduleKey],
          [crud]: !prev[roleId][moduleKey][crud],
        },
      },
    }))
  }

  const handleSave = async (roleId: string) => {
    if (!onSave) return
    setSaving((prev) => ({ ...prev, [roleId]: true }))
    try {
      await onSave(roleId, localPerms[roleId])
    } finally {
      setSaving((prev) => ({ ...prev, [roleId]: false }))
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="border-collapse w-full text-sm">
          {/* Header */}
          <thead>
            <tr className="bg-muted/50">
              <th
                className="sticky left-0 z-20 bg-muted/50 border border-border px-3 py-2 text-left font-semibold text-foreground min-w-[130px] whitespace-nowrap"
              >
                모듈
              </th>
              {roles.map((role) => (
                <th
                  key={role.id}
                  className="border border-border px-3 py-2 text-center font-semibold text-foreground min-w-[160px] whitespace-nowrap"
                >
                  <div className="flex flex-col items-center gap-0.5">
                    <span className="text-xs text-muted-foreground">{role.code}</span>
                    <span>{role.name}</span>
                  </div>
                </th>
              ))}
            </tr>
            {/* CRUD sub-header */}
            <tr className="bg-muted/30">
              <th className="sticky left-0 z-20 bg-muted/30 border border-border px-3 py-1 text-left text-xs text-muted-foreground">
                권한
              </th>
              {roles.map((role) => (
                <th key={role.id} className="border border-border px-2 py-1">
                  <div className="grid grid-cols-4 gap-1">
                    {CRUD_KEYS.map((crud) => (
                      <span
                        key={crud}
                        className="text-center text-xs font-medium text-muted-foreground"
                      >
                        {CRUD_LABELS[crud]}
                      </span>
                    ))}
                  </div>
                </th>
              ))}
            </tr>
          </thead>

          {/* Body */}
          <tbody>
            {MODULE_KEYS.map((mod, rowIdx) => (
              <tr
                key={mod}
                className={cn(
                  'hover:bg-gray-50 transition-colors',
                  rowIdx % 2 === 0 ? 'bg-background' : 'bg-muted/10'
                )}
              >
                {/* Module label — sticky first column */}
                <td className="sticky left-0 z-10 border border-border px-3 py-2 font-medium text-foreground whitespace-nowrap bg-inherit">
                  <span className="text-xs text-muted-foreground mr-1.5 uppercase">{mod}</span>
                  {MODULE_LABELS[mod]}
                </td>

                {/* Permission checkboxes per role */}
                {roles.map((role) => {
                  const perm = localPerms[role.id]?.[mod] ?? defaultPermission()
                  return (
                    <td
                      key={role.id}
                      className="border border-border px-2 py-2"
                    >
                      <div className="grid grid-cols-4 gap-1 justify-items-center">
                        {CRUD_KEYS.map((crud) => (
                          <input
                            key={crud}
                            type="checkbox"
                            checked={perm[crud]}
                            disabled={readOnly}
                            onChange={() => togglePerm(role.id, mod, crud)}
                            className={cn(
                              'h-4 w-4 rounded border-gray-300 accent-primary',
                              readOnly ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                            )}
                            aria-label={`${role.name} ${MODULE_LABELS[mod]} ${CRUD_LABELS[crud]}`}
                          />
                        ))}
                      </div>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>

          {/* Footer — save buttons */}
          {!readOnly && (
            <tfoot>
              <tr className="bg-muted/20 border-t-2 border-border">
                <td className="sticky left-0 z-10 bg-muted/20 border border-border px-3 py-2 text-xs text-muted-foreground font-medium">
                  저장
                </td>
                {roles.map((role) => (
                  <td key={role.id} className="border border-border px-2 py-2 text-center">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={saving[role.id]}
                      onClick={() => handleSave(role.id)}
                      className="w-full max-w-[120px] text-xs"
                    >
                      {saving[role.id] ? (
                        <span className="flex items-center justify-center gap-1.5">
                          <svg
                            className="animate-spin h-3.5 w-3.5 text-primary"
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                          >
                            <circle
                              className="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              strokeWidth="4"
                            />
                            <path
                              className="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z"
                            />
                          </svg>
                          저장 중…
                        </span>
                      ) : (
                        '저장'
                      )}
                    </Button>
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  )
}
