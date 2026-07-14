'use client'
import { useState, useMemo } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { MasterDataTable, type MasterColumn } from '@/components/mes/master/MasterDataTable'
import { CodeEditor, type FormField } from '@/components/mes/master/CodeEditor'
import {
  useCustomers,
  useCreateCustomer,
  useUpdateCustomer,
  type Customer,
  type CustomerCreate,
  type CustomerUpdate,
} from '@/lib/api/endpoints/master'

const TYPE_OPTIONS = [
  { value: 'all', label: '전체' },
  { value: 'client', label: '고객사' },
  { value: 'supplier', label: '공급사' },
]

const COLUMNS: MasterColumn<Customer>[] = [
  { key: 'code', header: '코드', width: '110px' },
  { key: 'name', header: '거래처명' },
  {
    key: 'type',
    header: '유형',
    width: '80px',
    render: (v) => (
      <span className={`text-xs px-2 py-0.5 rounded font-medium ${v === 'client' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'}`}>
        {v === 'client' ? '고객사' : '공급사'}
      </span>
    ),
  },
  { key: 'bizno', header: '사업자번호', width: '130px', render: (v) => v ? String(v) : '-' },
  { key: 'contact_name', header: '담당자', width: '100px', render: (v) => v ? String(v) : '-' },
  { key: 'contact_phone', header: '연락처', width: '130px', render: (v) => v ? String(v) : '-' },
  { key: 'payment_terms', header: '결제조건', render: (v) => v ? String(v) : '-' },
]

const CREATE_FIELDS: FormField[] = [
  { name: 'code', label: '거래처코드', type: 'text', required: true, placeholder: 'CUS001' },
  { name: 'name', label: '거래처명', type: 'text', required: true, placeholder: '현대중공업' },
  {
    name: 'type', label: '유형', type: 'select', required: true,
    options: [{ value: 'client', label: '고객사' }, { value: 'supplier', label: '공급사' }],
  },
  { name: 'bizno', label: '사업자번호', type: 'text', placeholder: '123-45-67890' },
  { name: 'contact_name', label: '담당자', type: 'text', placeholder: '홍길동' },
  { name: 'contact_phone', label: '연락처', type: 'text', placeholder: '02-1234-5678' },
  { name: 'payment_terms', label: '결제조건', type: 'text', placeholder: '월말 30일' },
]

const EDIT_FIELDS: FormField[] = CREATE_FIELDS.map(f =>
  f.name === 'code' ? { ...f, immutable: true } : f
)

export default function CustomersPage() {
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [showForm, setShowForm] = useState(false)
  const [editTarget, setEditTarget] = useState<Customer | null>(null)

  const { data, isLoading } = useCustomers()
  const createMutation = useCreateCustomer()
  const updateMutation = useUpdateCustomer()

  const rows = useMemo(() => {
    const items = data?.items ?? []
    return items.filter(r => {
      const q = search.toLowerCase()
      const matchSearch = !q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)
      const matchType = typeFilter === 'all' || r.type === typeFilter
      return matchSearch && matchType
    })
  }, [data, search, typeFilter])

  function handleEdit(row: Customer) {
    setEditTarget(row)
    setShowForm(true)
  }

  function handleToggleActive(row: Customer) {
    updateMutation.mutate({ id: row.id, data: { is_active: !row.is_active } })
  }

  async function handleSubmit(formData: Record<string, unknown>) {
    if (editTarget) {
      await updateMutation.mutateAsync({ id: editTarget.id, data: formData as unknown as CustomerUpdate })
    } else {
      await createMutation.mutateAsync(formData as unknown as CustomerCreate)
    }
    setShowForm(false)
    setEditTarget(null)
  }

  function handleCancel() {
    setShowForm(false)
    setEditTarget(null)
  }

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="거래처 관리"
        subtitle={`전체 ${data?.total ?? 0}건`}
        actions={
          <button
            onClick={() => { setEditTarget(null); setShowForm(true) }}
            className="px-3 py-1.5 text-sm font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
          >
            + 거래처 등록
          </button>
        }
      />

      {showForm && (
        <div className="rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-sm mb-4">
            {editTarget ? '거래처 수정' : '거래처 등록'}
          </h2>
          <CodeEditor
            fields={editTarget ? EDIT_FIELDS : CREATE_FIELDS}
            mode={editTarget ? 'edit' : 'create'}
            defaultValues={editTarget ? (editTarget as unknown as Record<string, unknown>) : undefined}
            onSubmit={handleSubmit}
            onCancel={handleCancel}
            isSubmitting={createMutation.isPending || updateMutation.isPending}
          />
        </div>
      )}

      <FilterBar
        onSearch={setSearch}
        searchPlaceholder="코드·거래처명 검색..."
        filters={[
          { key: 'type', label: '유형', placeholder: '전체', options: TYPE_OPTIONS, onChange: setTypeFilter },
        ]}
      />

      <MasterDataTable
        columns={COLUMNS}
        data={rows}
        onEdit={handleEdit}
        onToggleActive={handleToggleActive}
        loading={isLoading}
        emptyMessage="등록된 거래처가 없습니다."
      />
    </div>
  )
}
