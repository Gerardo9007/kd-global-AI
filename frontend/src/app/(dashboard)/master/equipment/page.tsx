'use client'
import { useState, useMemo } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { MasterDataTable, type MasterColumn } from '@/components/mes/master/MasterDataTable'
import { CodeEditor, type FormField } from '@/components/mes/master/CodeEditor'
import {
  useEquipmentMaster,
  useCreateEquipmentMaster,
  useUpdateEquipmentMaster,
  type EquipmentMaster,
  type EquipmentMasterCreate,
  type EquipmentMasterUpdate,
} from '@/lib/api/endpoints/master'

const STATUS_MAP: Record<string, { label: string; cls: string }> = {
  running: { label: '가동중', cls: 'bg-green-100 text-green-700' },
  idle: { label: '대기', cls: 'bg-gray-100 text-gray-600' },
  maintenance: { label: '정비중', cls: 'bg-amber-100 text-amber-700' },
  fault: { label: '고장', cls: 'bg-red-100 text-red-700' },
}

const COLUMNS: MasterColumn<EquipmentMaster>[] = [
  { key: 'code', header: '설비코드', width: '120px' },
  { key: 'name', header: '설비명' },
  {
    key: 'process_code',
    header: '공정코드',
    width: '110px',
    render: (v) => v ? (
      <span className="text-xs font-mono bg-gray-100 px-1.5 py-0.5 rounded">{String(v)}</span>
    ) : '-',
  },
  {
    key: 'plc_ip',
    header: 'PLC IP',
    width: '140px',
    render: (v) => v ? (
      <span className="text-xs font-mono text-blue-700">{String(v)}</span>
    ) : '-',
  },
  {
    key: 'status',
    header: '상태',
    width: '90px',
    render: (v) => {
      const s = STATUS_MAP[String(v)] ?? { label: String(v), cls: 'bg-gray-100 text-gray-600' }
      return <span className={`text-xs px-2 py-0.5 rounded font-medium ${s.cls}`}>{s.label}</span>
    },
  },
]

const CREATE_FIELDS: FormField[] = [
  { name: 'code', label: '설비코드', type: 'text', required: true, placeholder: 'LASER-02' },
  { name: 'name', label: '설비명', type: 'text', required: true, placeholder: '레이저커팅기2' },
  { name: 'process_code', label: '공정코드', type: 'text', placeholder: 'PRC001' },
  { name: 'plc_ip', label: 'PLC IP', type: 'text', placeholder: '192.168.1.104' },
  {
    name: 'status', label: '상태', type: 'select',
    options: [
      { value: 'idle', label: '대기' },
      { value: 'running', label: '가동중' },
      { value: 'maintenance', label: '정비중' },
      { value: 'fault', label: '고장' },
    ],
  },
]

const EDIT_FIELDS: FormField[] = CREATE_FIELDS.map(f =>
  f.name === 'code' ? { ...f, immutable: true } : f
)

export default function EquipmentPage() {
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editTarget, setEditTarget] = useState<EquipmentMaster | null>(null)

  const { data, isLoading } = useEquipmentMaster()
  const createMutation = useCreateEquipmentMaster()
  const updateMutation = useUpdateEquipmentMaster()

  const rows = useMemo(() => {
    const items = data?.items ?? []
    if (!search) return items
    const q = search.toLowerCase()
    return items.filter(r => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))
  }, [data, search])

  function handleEdit(row: EquipmentMaster) {
    setEditTarget(row)
    setShowForm(true)
  }

  function handleToggleActive(row: EquipmentMaster) {
    updateMutation.mutate({ id: row.id, data: { is_active: !row.is_active } })
  }

  async function handleSubmit(formData: Record<string, unknown>) {
    if (editTarget) {
      await updateMutation.mutateAsync({ id: editTarget.id, data: formData as unknown as EquipmentMasterUpdate })
    } else {
      await createMutation.mutateAsync(formData as unknown as EquipmentMasterCreate)
    }
    setShowForm(false)
    setEditTarget(null)
  }

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="설비 마스터"
        subtitle={`전체 ${data?.total ?? 0}건`}
        actions={
          <button
            onClick={() => { setEditTarget(null); setShowForm(true) }}
            className="px-3 py-1.5 text-sm font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
          >
            + 설비 등록
          </button>
        }
      />

      {showForm && (
        <div className="rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-sm mb-4">
            {editTarget ? '설비 수정' : '설비 등록'}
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

      <FilterBar onSearch={setSearch} searchPlaceholder="코드·설비명 검색..." />

      <MasterDataTable
        columns={COLUMNS}
        data={rows}
        onEdit={handleEdit}
        onToggleActive={handleToggleActive}
        loading={isLoading}
        emptyMessage="등록된 설비가 없습니다."
      />
    </div>
  )
}
