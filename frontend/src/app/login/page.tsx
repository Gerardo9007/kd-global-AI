'use client'

import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { authApi } from '@/lib/api/endpoints/auth'
import { useAuthStore } from '@/stores/auth.store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MSWInit } from '../msw-init'

const schema = z.object({
  employee_no: z.string().min(1, '사번을 입력하세요'),
  password:    z.string().min(8, '비밀번호는 8자 이상입니다'),
})
type FormData = z.infer<typeof schema>

export default function LoginPage() {
  const router = useRouter()
  const login  = useAuthStore((s) => s.login)
  const [error, setError] = useState('')

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: FormData) => {
    setError('')
    try {
      const res = await authApi.login(data)
      login(res.data.data.access_token, res.data.data.user)
      router.push('/dashboard')
    } catch {
      setError('사번 또는 비밀번호가 올바르지 않습니다.')
    }
  }

  return (
    <>
      <MSWInit />
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-full max-w-sm rounded-2xl border border-border bg-card shadow-lg p-8 space-y-6">
          {/* 로고 */}
          <div className="text-center">
            <div className="text-2xl font-bold text-primary">경동글로벌텍</div>
            <div className="text-sm text-muted-foreground mt-1">MES 스마트공장 시스템</div>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1">
              <label className="text-sm font-medium">사번</label>
              <Input placeholder="사번 입력" {...register('employee_no')} />
              {errors.employee_no && <p className="text-xs text-mes-critical">{errors.employee_no.message}</p>}
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium">비밀번호</label>
              <Input type="password" placeholder="비밀번호 입력" {...register('password')} />
              {errors.password && <p className="text-xs text-mes-critical">{errors.password.message}</p>}
            </div>

            {error && (
              <p className="text-xs text-mes-critical bg-mes-critical/10 border border-mes-critical rounded-md px-3 py-2">
                {error}
              </p>
            )}

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? '로그인 중...' : '로그인'}
            </Button>
          </form>

          <p className="text-center text-xs text-muted-foreground">
            개발 환경: 아무 사번 + 8자 이상 비밀번호
          </p>
        </div>
      </div>
    </>
  )
}
