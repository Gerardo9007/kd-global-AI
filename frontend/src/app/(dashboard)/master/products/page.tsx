'use client'
import { useState, useMemo } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { MasterDataTable, type MasterColumn } from '@/components/mes/master/MasterDataTable'
import { CodeEditor, type FormField } from '@/components/mes/master/CodeEditor'
import {
  useProducts,
  useCreateProduct,
  useUpdateProduct,
  type Product,
  type ProductCreate,
  type ProductUpdate,
} from '@/lib/api/endpoints/master'

const COLUMNS: MasterColumn<Product>[] = [
  { key: 'code', header: '제품코드', width: '110px' },
  { key: 'name', header: '제품명' },
  { key: 'material', header: '재질', width: '90px', render: (v) => v ? String(v) : '-' },
  {
    key: 'thickness',
    header: '두께(mm)',
    width: '90px',
    render: (v) => v != null ? `${v}t` : '-',
  },
  {
    key: 'capacity',
    header: '용량(L)',
    width: '90px',
    render: (v) => v != null ? Number(v).toLocaleString() : '-',
  },
  { key: 'unit', header: '단위', width: '60px' },
  {
    key: 'cost',
    header: '단가',
    width: '110px',
    render: (v) => v != null ? `${Number(v).toLocaleString()}원` : '-',
  },
]

const CREATE_FIELDS: FormField[] = [
  { name: 'code', label: '제품코드', type: 'text', required: true, placeholder: 'PRD001' },
  { name: 'name', label: '제품명', type: 'text', required: true, placeholder: '반응기 본체' },
  {
    name: 'material', label: '재질', type: 'select',
    options: [
      { value: 'STS304', label: 'STS304' },
      { value: 'STS316', label: 'STS316' },
      { value: 'SS400', label: 'SS400' },
      { value: 'CARBON', label: '탄소강' },
    ],
  },
  { name: 'thickness', label: '두께(mm)', type: 'number', placeholder: '10' },
  { name: 'capacity', label: '용량(L)', type: 'number', placeholder: '5000' },
  {
    name: 'unit', label: '단위', type: 'select',
    options: [{ value: 'EA', label: 'EA' }, { value: 'SET', label: 'SET' }, { value: 'KG', label: 'KG' }],
  },
  { name: 'cost', label: '단가(원)', type: 'number', placeholder: '12000000' },
]

const EDIT_FIELDS: FormField[] = CREATE_FIELDS.map(f =>
  f.name === 'code' ? { ...f, immutable: true } : f
)

export default function ProductsPage() {
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editTarget, setEditTarget] = useState<Product | null>(null)

  const { data, isLoading } = useProducts()
  const createMutation = useCreateProduct()
  const updateMutation = useUpdateProduct()

  const rows = useMemo(() => {
    const items = data?.items ?? []
    if (!search) return items
    const q = search.toLowerCase()
    return items.filter(r => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))
  }, [data, search])

  function handleEdit(row: Product) {
    setEditTarget(row)
    setShowForm(true)
  }

  function handleToggleActive(row: Product) {
    updateMutation.mutate({ id: row.id, data: { is_active: !row.is_active } })
  }

  async function handleSubmit(formData: Record<string, unknown>) {
    if (editTarget) {
      await updateMutation.mutateAsync({ id: editTarget.id, data: formData as unknown as ProductUpdate })
    } else {
      await createMutation.mutateAsync(formData as unknown as ProductCreate)
    }
    setShowForm(false)
    setEditTarget(null)
  }

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="제품 카탈로그"
        subtitle={`전체 ${data?.total ?? 0}건`}
        actions={
          <button
            onClick={() => { setEditTarget(null); setShowForm(true) }}
            className="px-3 py-1.5 text-sm font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
          >
            + 제품 등록
          </button>
        }
      />

      {showForm && (
        <div className="rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-sm mb-4">
            {editTarget ? '제품 수정' : '제품 등록'}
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

      <FilterBar onSearch={setSearch} searchPlaceholder="코드·제품명 검색..." />

      <MasterDataTable
        columns={COLUMNS}
        data={rows}
        onEdit={handleEdit}
        onToggleActive={handleToggleActive}
        loading={isLoading}
        emptyMessage="등록된 제품이 없습니다."
      />
    </div>
  )
}
