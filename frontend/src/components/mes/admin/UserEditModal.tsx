'use client'

import { useState, useEffect } from 'react'
import { MESModal } from '@/components/mes/overlay/MESModal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

interface User {
  id: string
  employeeNo: string
  name: string
  role: string
  roleId?: string
  department?: string
  email?: string
  status: string
}

interface Props {
  user: User | null
  roles: { id: string; name: string; code: string }[]
  open: boolean
  onClose: () => void
  onSave: (data: Partial<User>) => Promise<void>
}

interface FormState {
  employeeNo: string
  name: string
  roleId: string
  department: string
  email: string
}

interface FormErrors {
  name?: string
}

export default function UserEditModal({ user, roles, open, onClose, onSave }: Props) {
  const isEditMode = user !== null

  const defaultForm: FormState = {
    employeeNo: '',
    name: '',
    roleId: roles[0]?.id ?? '',
    department: '',
    email: '',
  }

  const [form, setForm] = useState<FormState>(defaultForm)
  const [errors, setErrors] = useState<FormErrors>({})
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (open) {
      if (user) {
        setForm({
          employeeNo: user.employeeNo,
          name: user.name,
          roleId: user.roleId ?? roles.find((r) => r.code === user.role)?.id ?? roles[0]?.id ?? '',
          department: user.department ?? '',
          email: user.email ?? '',
        })
      } else {
        setForm({ ...defaultForm, roleId: roles[0]?.id ?? '' })
      }
      setErrors({})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user])

  function validate(): boolean {
    const newErrors: FormErrors = {}
    if (!form.name.trim()) {
      newErrors.name = '이름을 입력해주세요.'
    }
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  async function handleSave() {
    if (!validate()) return
    setLoading(true)
    try {
      const selectedRole = roles.find((r) => r.id === form.roleId)
      const payload: Partial<User> = {
        name: form.name.trim(),
        roleId: form.roleId,
        role: selectedRole?.code ?? '',
        department: form.department.trim() || undefined,
        email: form.email.trim() || undefined,
        ...(!isEditMode && { employeeNo: form.employeeNo.trim() }),
      }
      await onSave(payload)
      onClose()
    } finally {
      setLoading(false)
    }
  }

  const footer = (
    <>
      <Button variant="outline" onClick={onClose} disabled={loading}>
        취소
      </Button>
      <Button onClick={handleSave} disabled={loading}>
        {loading ? '저장 중...' : '저장'}
      </Button>
    </>
  )

  return (
    <MESModal
      open={open}
      onClose={onClose}
      title={isEditMode ? '사용자 수정' : '사용자 추가'}
      size="md"
      footer={footer}
    >
      <div className="space-y-4">
        {/* 사번 */}
        <div className="space-y-1">
          <label className="text-sm font-medium leading-none" htmlFor="employeeNo">사번</label>
          <Input
            id="employeeNo"
            value={form.employeeNo}
            onChange={(e) => setForm((prev) => ({ ...prev, employeeNo: e.target.value }))}
            disabled={isEditMode}
            placeholder="예: EMP005"
          />
        </div>

        {/* 이름 */}
        <div className="space-y-1">
          <label className="text-sm font-medium leading-none" htmlFor="name">
            이름 <span className="text-destructive">*</span>
          </label>
          <Input
            id="name"
            value={form.name}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, name: e.target.value }))
              if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }))
            }}
            placeholder="사용자 이름"
          />
          {errors.name && (
            <p className="text-sm text-destructive">{errors.name}</p>
          )}
        </div>

        {/* 역할 */}
        <div className="space-y-1">
          <label className="text-sm font-medium leading-none" htmlFor="role">역할</label>
          <Select
            value={form.roleId}
            onValueChange={(value) => setForm((prev) => ({ ...prev, roleId: value }))}
          >
            <SelectTrigger id="role">
              <SelectValue placeholder="역할 선택" />
            </SelectTrigger>
            <SelectContent>
              {roles.map((role) => (
                <SelectItem key={role.id} value={role.id}>
                  {role.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* 부서 */}
        <div className="space-y-1">
          <label className="text-sm font-medium leading-none" htmlFor="department">부서</label>
          <Input
            id="department"
            value={form.department}
            onChange={(e) => setForm((prev) => ({ ...prev, department: e.target.value }))}
            placeholder="예: 생산팀"
          />
        </div>

        {/* 이메일 */}
        <div className="space-y-1">
          <label className="text-sm font-medium leading-none" htmlFor="email">이메일</label>
          <Input
            id="email"
            type="email"
            value={form.email}
            onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
            placeholder="user@example.com"
          />
        </div>
      </div>
    </MESModal>
  )
}
