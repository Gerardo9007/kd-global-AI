'use client'

import { useState, useEffect } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { AlertBanner } from '@/components/mes/feedback/AlertBanner'
import { Button } from '@/components/ui/button'
import adminData from '@/mocks/data/admin.json'

// ---------------------------------------------------------------------------
// Helpers — pull initial values from mock systemSettings array
// ---------------------------------------------------------------------------
function getSetting(key: string): string {
  return adminData.systemSettings.find((s) => s.key === key)?.value ?? ''
}

// ---------------------------------------------------------------------------
// Section wrapper card
// ---------------------------------------------------------------------------
function SettingsCard({
  title,
  children,
  onSave,
}: {
  title: string
  children: React.ReactNode
  onSave: () => void
}) {
  return (
    <div className="bg-white rounded-lg border p-6 space-y-4">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      {children}
      <div className="flex justify-end pt-2">
        <Button onClick={onSave}>저장</Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Shared field row
// ---------------------------------------------------------------------------
function FieldRow({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <label className="text-sm text-muted-foreground w-48 shrink-0">{label}</label>
      <div className="flex-1">{children}</div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Shared number input
// ---------------------------------------------------------------------------
function NumberInput({
  value,
  onChange,
  min,
  max,
  suffix,
}: {
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  suffix?: string
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-28 rounded-md border border-input bg-background px-3 py-1.5 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
      />
      {suffix && <span className="text-sm text-muted-foreground">{suffix}</span>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Shared select
// ---------------------------------------------------------------------------
function SelectInput<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className="w-48 rounded-md border border-input bg-background px-3 py-1.5 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function AdminSettingsPage() {
  // ---- 인증 설정 ----
  const [accessTokenTtl, setAccessTokenTtl] = useState<number>(
    Number(getSetting('ACCESS_TOKEN_TTL_MINUTES')),
  )
  const [refreshTokenTtl, setRefreshTokenTtl] = useState<number>(
    Number(getSetting('REFRESH_TOKEN_TTL_DAYS')),
  )
  const [loginFailLock, setLoginFailLock] = useState<number>(
    Number(getSetting('LOGIN_FAIL_LOCK_COUNT')),
  )

  // ---- 데이터 관리 ----
  const [auditLogRetention, setAuditLogRetention] = useState<number>(
    Number(getSetting('AUDIT_LOG_RETENTION_DAYS')),
  )
  const [backupSchedule, setBackupSchedule] = useState<'daily' | 'weekly' | 'monthly'>(
    getSetting('BACKUP_SCHEDULE') as 'daily' | 'weekly' | 'monthly',
  )

  // ---- UI 설정 ----
  const [language, setLanguage] = useState<'ko' | 'en'>(
    getSetting('DEFAULT_LANGUAGE') as 'ko' | 'en',
  )
  const [dateFormat, setDateFormat] = useState<'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY'>(
    getSetting('DATE_FORMAT') as 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY',
  )

  // ---- success banner ----
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!successMessage) return
    const timer = setTimeout(() => setSuccessMessage(null), 3000)
    return () => clearTimeout(timer)
  }, [successMessage])

  const handleSave = (section: string) => {
    // In production this would call the API; here we just show a success banner.
    setSuccessMessage(`${section} 설정이 저장되었습니다.`)
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="시스템 설정"
        subtitle="인증·데이터 관리·UI 환경 설정을 관리합니다"
      />

      {successMessage && (
        <AlertBanner
          message={successMessage}
          onDismiss={() => setSuccessMessage(null)}
          className="bg-green-50 border-green-200 border-l-green-600 dark:bg-green-950/30 dark:border-green-800 dark:border-l-green-500"
        />
      )}

      {/* 인증 설정 */}
      <SettingsCard title="인증 설정" onSave={() => handleSave('인증')}>
        <FieldRow label="Access Token 만료 시간">
          <NumberInput
            value={accessTokenTtl}
            onChange={setAccessTokenTtl}
            min={5}
            max={1440}
            suffix="분"
          />
        </FieldRow>
        <FieldRow label="Refresh Token 만료 시간">
          <NumberInput
            value={refreshTokenTtl}
            onChange={setRefreshTokenTtl}
            min={1}
            max={30}
            suffix="일"
          />
        </FieldRow>
        <FieldRow label="로그인 실패 잠금 횟수">
          <NumberInput
            value={loginFailLock}
            onChange={setLoginFailLock}
            min={3}
            max={10}
            suffix="회"
          />
        </FieldRow>
      </SettingsCard>

      {/* 데이터 관리 */}
      <SettingsCard title="데이터 관리" onSave={() => handleSave('데이터 관리')}>
        <FieldRow label="감사 로그 보존 기간">
          <NumberInput
            value={auditLogRetention}
            onChange={setAuditLogRetention}
            min={30}
            max={365}
            suffix="일"
          />
        </FieldRow>
        <FieldRow label="자동 백업 주기">
          <SelectInput
            value={backupSchedule}
            onChange={setBackupSchedule}
            options={[
              { value: 'daily', label: '매일' },
              { value: 'weekly', label: '매주' },
              { value: 'monthly', label: '매월' },
            ]}
          />
        </FieldRow>
      </SettingsCard>

      {/* UI 설정 */}
      <SettingsCard title="UI 설정" onSave={() => handleSave('UI')}>
        <FieldRow label="기본 언어">
          <SelectInput
            value={language}
            onChange={setLanguage}
            options={[
              { value: 'ko', label: '한국어' },
              { value: 'en', label: 'English' },
            ]}
          />
        </FieldRow>
        <FieldRow label="날짜 형식">
          <SelectInput
            value={dateFormat}
            onChange={setDateFormat}
            options={[
              { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
              { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
              { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY' },
            ]}
          />
        </FieldRow>
      </SettingsCard>
    </div>
  )
}
