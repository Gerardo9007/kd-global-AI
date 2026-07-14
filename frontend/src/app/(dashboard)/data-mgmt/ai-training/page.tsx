'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TrainingDataTable } from '@/components/mes/m8/TrainingDataTable'
import { useDatasets, useCreateDataset } from '@/lib/api/endpoints/data-mgmt'

const MODULE_OPTIONS = ['m2', 'm3', 'm4', 'm5']

export default function AITrainingDataPage() {
  const { data: datasets, isLoading } = useDatasets()
  const createMutation = useCreateDataset()

  const [showForm, setShowForm] = useState(false)
  const [formData, setFormData] = useState({
    name: '',
    version: 'v1',
    module_scope: [] as string[],
    date_from: '',
    date_to: '',
    row_count: '',
  })

  function toggleModule(mod: string) {
    setFormData(prev => ({
      ...prev,
      module_scope: prev.module_scope.includes(mod)
        ? prev.module_scope.filter(m => m !== mod)
        : [...prev.module_scope, mod],
    }))
  }

  function handleSubmit() {
    if (!formData.name || !formData.version) return
    createMutation.mutate(
      {
        name: formData.name,
        version: formData.version,
        module_scope: formData.module_scope,
        date_from: formData.date_from || undefined,
        date_to: formData.date_to || undefined,
        row_count: formData.row_count ? parseInt(formData.row_count, 10) : undefined,
      },
      {
        onSuccess: () => {
          setShowForm(false)
          setFormData({ name: '', version: 'v1', module_scope: [], date_from: '', date_to: '', row_count: '' })
        },
      },
    )
  }

  // 품질 지표 평균 계산
  const validated = (datasets ?? []).filter(d => d.status === 'validated')
  const avgAccuracy = validated.length
    ? (validated.reduce((s, d) => s + (d.accuracy ?? 0), 0) / validated.length).toFixed(1)
    : '-'
  const avgConsistency = validated.length
    ? (validated.reduce((s, d) => s + (d.consistency ?? 0), 0) / validated.length).toFixed(1)
    : '-'
  const avgLinkage = validated.length
    ? (validated.reduce((s, d) => s + (d.linkage ?? 0), 0) / validated.length).toFixed(1)
    : '-'

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="AI학습 데이터관리"
        subtitle="ML 모델 학습용 데이터셋 관리·업데이트 — 데이터 품질 향상으로 AI 성능 개선"
      />

      {/* 품질 지표 요약 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-lg border bg-white p-4 text-center">
          <p className="text-xs text-gray-500 mb-1">등록 데이터셋</p>
          <p className="text-2xl font-bold text-gray-900">{datasets?.length ?? 0}</p>
        </div>
        <div className="rounded-lg border bg-white p-4 text-center">
          <p className="text-xs text-gray-500 mb-1">평균 정확성</p>
          <p className="text-2xl font-bold text-green-600">{avgAccuracy}{avgAccuracy !== '-' ? '%' : ''}</p>
        </div>
        <div className="rounded-lg border bg-white p-4 text-center">
          <p className="text-xs text-gray-500 mb-1">평균 정합성</p>
          <p className="text-2xl font-bold text-blue-600">{avgConsistency}{avgConsistency !== '-' ? '%' : ''}</p>
        </div>
        <div className="rounded-lg border bg-white p-4 text-center">
          <p className="text-xs text-gray-500 mb-1">평균 연계성</p>
          <p className="text-2xl font-bold text-violet-600">{avgLinkage}{avgLinkage !== '-' ? '%' : ''}</p>
        </div>
      </div>

      {/* 데이터셋 목록 */}
      <div className="rounded-lg border bg-white p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-gray-800">AI 학습 데이터셋 목록</h3>
          <Button size="sm" onClick={() => setShowForm(!showForm)}>
            {showForm ? '취소' : '+ 신규 데이터셋'}
          </Button>
        </div>

        {/* 신규 데이터셋 생성 폼 */}
        {showForm && (
          <div className="mb-4 p-4 bg-gray-50 rounded-lg border space-y-3">
            <h4 className="text-sm font-medium text-gray-700">신규 데이터셋 등록</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-gray-500 block mb-1">데이터셋명 *</label>
                <Input
                  placeholder="예: 견적 원가 예측용 v4"
                  value={formData.name}
                  onChange={e => setFormData(f => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">버전 *</label>
                <Input
                  placeholder="예: v1"
                  value={formData.version}
                  onChange={e => setFormData(f => ({ ...f, version: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">시작일</label>
                <Input
                  type="date"
                  value={formData.date_from}
                  onChange={e => setFormData(f => ({ ...f, date_from: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">종료일</label>
                <Input
                  type="date"
                  value={formData.date_to}
                  onChange={e => setFormData(f => ({ ...f, date_to: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">행 수</label>
                <Input
                  type="number"
                  placeholder="예: 24000"
                  value={formData.row_count}
                  onChange={e => setFormData(f => ({ ...f, row_count: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-gray-500 block mb-2">모듈 범위</label>
              <div className="flex gap-2">
                {MODULE_OPTIONS.map(mod => (
                  <button
                    key={mod}
                    onClick={() => toggleModule(mod)}
                    className={`px-3 py-1 text-sm rounded border transition-colors ${
                      formData.module_scope.includes(mod)
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-gray-700 border-gray-300'
                    }`}
                  >
                    {mod.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={handleSubmit}
                disabled={!formData.name || !formData.version || createMutation.isPending}
              >
                {createMutation.isPending ? '저장 중...' : '저장'}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setShowForm(false)}>
                취소
              </Button>
            </div>
          </div>
        )}

        <TrainingDataTable datasets={datasets ?? []} isLoading={isLoading} />
      </div>
    </div>
  )
}
