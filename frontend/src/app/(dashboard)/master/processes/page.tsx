'use client'
import { useState, useMemo } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { MasterDataTable, type MasterColumn } from '@/components/mes/master/MasterDataTable'
import { CodeEditor, type FormField } from '@/components/mes/master/CodeEditor'
import {
  useProcesses,
  useCreateProcess,
  useUpdateProcess,
  type Process,
  type ProcessCreate,
  type ProcessUpdate,
} from '@/lib/api/endpoints/master'

const COLUMNS: MasterColumn<Process>[] = [
  {
    key: 'sequence',
    header: '순서',
    width: '70px',
    render: (v) => (
      <span className="inline-flex items-center justify-center w-7 h-7 bg-blue-600 text-white rounded-full text-xs font-bold">
        {String(v)}
      </span>
    ),
  },
  { key: 'code', header: '공정코드', width: '110px' },
  { key: 'name', header: '공정명' },
  {
    key: 'cycle_time_sec',
    header: '사이클타임',
    width: '110px',
    render: (v) => {
      if (v == null) return '-'
      const mins = Math.round(Number(v) / 60)
      return `${mins}분`
    },
  },
  {
    key: 'equipment_code',
    header: '담당설비',
    width: '110px',
    render: (v) => v ? (
      <span className="text-xs font-mono bg-gray-100 px-1.5 py-0.5 rounded">{String(v)}</span>
    ) : '-',
  },
]

const CREATE_FIELDS: FormField[] = [
  { name: 'code', label: '공정코드', type: 'text', required: true, placeholder: 'PRC006' },
  { name: 'name', label: '공정명', type: 'text', required: true, placeholder: '도장' },
  { name: 'sequence', label: '순서', type: 'number', required: true, placeholder: '6' },
  { name: 'cycle_time_sec', label: '사이클타임(초)', type: 'number', placeholder: '3600' },
  { name: 'equipment_code', label: '담당설비코드', type: 'text', placeholder: 'LASER-01' },
]

const EDIT_FIELDS: FormField[] = CREATE_FIELDS.map(f =>
  f.name === 'code' ? { ...f, immutable: true } : f
)

export default function ProcessesPage() {
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editTarget, setEditTarget] = useState<Process | null>(null)

  const { data, isLoading } = useProcesses()
  const createMutation = useCreateProcess()
  const updateMutation = useUpdateProcess()

  const rows = useMemo(() => {
    const items = (data?.items ?? []).slice().sort((a, b) => a.sequence - b.sequence)
    if (!search) return items
    const q = search.toLowerCase()
    return items.filter(r => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))
  }, [data, search])

  function handleEdit(row: Process) {
    setEditTarget(row)
    setShowForm(true)
  }

  function handleToggleActive(row: Process) {
    updateMutation.mutate({ id: row.id, data: { is_active: !row.is_active } })
  }

  async function handleSubmit(formData: Record<string, unknown>) {
    if (editTarget) {
      await updateMutation.mutateAsync({ id: editTarget.id, data: formData as unknown as ProcessUpdate })
    } else {
      await createMutation.mutateAsync(formData as unknown as ProcessCreate)
    }
    setShowForm(false)
    setEditTarget(null)
  }

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="공정 코드"
        subtitle={`전체 ${data?.total ?? 0}건 — 시퀀스 순 정렬`}
        actions={
          <button
            onClick={() => { setEditTarget(null); setShowForm(true) }}
            className="px-3 py-1.5 text-sm font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
          >
            + 공정 등록
          </button>
        }
      />

      {showForm && (
        <div className="rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-sm mb-4">
            {editTarget ? '공정 수정' : '공정 등록'}
          </h2>
          <CodeEditor
            fields={editTarget ? EDIT_FIELDS : CREATE_FIELDS}
            mode={editTarget ? 'edit' : 'create'}
            defaultValues={editTarget ? (editTarget as unknown as Record<string, unknown>) : undefined}
            onSubmit={handleSubmit}
            onCancel={() => { setShowForm(false); setEditTarget(null) }}
            isSubmitting={createMutation.isPending || updateMutation.isPending}
          />
        </div>
      )}

      <FilterBar onSearch={setSearch} searchPlaceholder="코드·공정명 검색..." />

      <MasterDataTable
        columns={COLUMNS}
        data={rows}
        onEdit={handleEdit}
        onToggleActive={handleToggleActive}
        loading={isLoading}
        emptyMessage="등록된 공정이 없습니다."
      />
    </div>
  )
}
