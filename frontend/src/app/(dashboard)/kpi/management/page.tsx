'use client'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { KPITable } from '@/components/mes/m10/KPITable'
import {
  useKPITargets,
  useUpsertKPITarget,
  type KPITarget,
} from '@/lib/api/endpoints/kpi'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const schema = z.object({
  kpi_type:       z.string().min(1, '필수'),
  kpi_metric:     z.string().min(1, '필수'),
  period_type:    z.string().min(1, '필수'),
  target_value:   z.coerce.number().positive('양수여야 합니다'),
  unit:           z.string().optional(),
  effective_from: z.string().min(1, '필수'),
  effective_to:   z.string().optional(),
  description:    z.string().optional(),
})

type FormData = z.infer<typeof schema>

export default function KPIManagementPage() {
  const { data: targets, isLoading } = useKPITargets()
  const { mutate, isPending } = useUpsertKPITarget()
  const [editTarget, setEditTarget] = useState<KPITarget | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  const handleEdit = (row: KPITarget) => {
    setEditTarget(row)
    reset({
      kpi_type:       row.kpi_type,
      kpi_metric:     row.kpi_metric,
      period_type:    row.period_type,
      target_value:   row.target_value,
      unit:           row.unit ?? '',
      effective_from: row.effective_from,
      effective_to:   row.effective_to ?? '',
      description:    row.description ?? '',
    })
  }

  const onSubmit = (data: FormData) => {
    mutate(
      {
        id: editTarget?.id ?? 0,
        ...data,
        unit:         data.unit        || null,
        effective_to: data.effective_to || null,
        description:  data.description  || null,
      } as KPITarget,
      {
        onSuccess: () => {
          reset()
          setEditTarget(null)
        },
      },
    )
  }

  const columns = [
    { key: 'kpi_type'       as const, header: 'KPI 유형',   align: 'center' as const },
    { key: 'kpi_metric'     as const, header: '지표',        align: 'left'   as const },
    { key: 'target_value'   as const, header: '목표값',      align: 'right'  as const },
    { key: 'unit'           as const, header: '단위',        align: 'center' as const },
    { key: 'effective_from' as const, header: '적용 시작',   align: 'center' as const },
    { key: 'description'    as const, header: '설명',        align: 'left'   as const },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="KPI 목표값 관리"
        subtitle="system_admin 전용 — KPI 목표값 등록 및 수정"
      />

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="bg-card rounded-lg border p-4 grid grid-cols-1 md:grid-cols-3 gap-3"
      >
        <div className="space-y-1">
          <Input placeholder="KPI 유형 (delivery, quality, ...)" {...register('kpi_type')} />
          {errors.kpi_type && <p className="text-xs text-red-500">{errors.kpi_type.message}</p>}
        </div>
        <div className="space-y-1">
          <Input placeholder="지표 (delivery_rate, defect_rate, ...)" {...register('kpi_metric')} />
          {errors.kpi_metric && <p className="text-xs text-red-500">{errors.kpi_metric.message}</p>}
        </div>
        <div className="space-y-1">
          <Input placeholder="기간 유형 (monthly, quarterly)" {...register('period_type')} />
          {errors.period_type && <p className="text-xs text-red-500">{errors.period_type.message}</p>}
        </div>
        <div className="space-y-1">
          <Input type="number" step="0.01" placeholder="목표값" {...register('target_value')} />
          {errors.target_value && <p className="text-xs text-red-500">{errors.target_value.message}</p>}
        </div>
        <Input placeholder="단위 (%, hours, ...)" {...register('unit')} />
        <div className="space-y-1">
          <Input type="date" {...register('effective_from')} />
          {errors.effective_from && <p className="text-xs text-red-500">{errors.effective_from.message}</p>}
        </div>
        <Input
          placeholder="설명"
          className="md:col-span-2"
          {...register('description')}
        />
        <div className="flex gap-2">
          <Button type="submit" disabled={isPending} className="flex-1">
            {editTarget ? '수정' : '등록'}
          </Button>
          {editTarget && (
            <Button
              type="button"
              variant="outline"
              onClick={() => { reset(); setEditTarget(null) }}
            >
              취소
            </Button>
          )}
        </div>
      </form>

      <KPITable
        data={(targets ?? []) as unknown as Record<string, unknown>[]}
        columns={columns as any}
        onRowClick={(row: any) => handleEdit(row as KPITarget)}
        emptyText={isLoading ? '로딩 중...' : '등록된 KPI 목표값이 없습니다'}
      />
    </div>
  )
}
