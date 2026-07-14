'use client'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'

export interface FormFieldOption {
  value: string
  label: string
}

export interface FormField {
  name: string
  label: string
  type: 'text' | 'number' | 'select' | 'textarea'
  required?: boolean
  immutable?: boolean
  options?: FormFieldOption[]
  placeholder?: string
}

interface CodeEditorProps {
  fields: FormField[]
  onSubmit: (data: Record<string, unknown>) => void
  onCancel?: () => void
  defaultValues?: Record<string, unknown>
  mode: 'create' | 'edit'
  isSubmitting?: boolean
}

export function CodeEditor({
  fields,
  onSubmit,
  onCancel,
  defaultValues,
  mode,
  isSubmitting = false,
}: CodeEditorProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Record<string, unknown>>({ defaultValues })

  useEffect(() => {
    reset(defaultValues)
  }, [defaultValues, reset])

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {fields.map(field => {
        const isDisabled = isSubmitting || (mode === 'edit' && field.immutable)
        const error = errors[field.name]

        return (
          <div key={field.name} className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">
              {field.label}
              {field.required && <span className="text-red-500 ml-1">*</span>}
            </label>

            {field.type === 'select' ? (
              <select
                {...register(field.name, {
                  required: field.required ? `${field.label}은(는) 필수입니다` : false,
                })}
                disabled={isDisabled}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm
                  focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-500"
              >
                <option value="">{field.label} 선택...</option>
                {field.options?.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            ) : field.type === 'textarea' ? (
              <textarea
                {...register(field.name, {
                  required: field.required ? `${field.label}은(는) 필수입니다` : false,
                })}
                disabled={isDisabled}
                placeholder={field.placeholder}
                rows={3}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm
                  focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 resize-none"
              />
            ) : (
              <input
                {...register(field.name, {
                  required: field.required ? `${field.label}은(는) 필수입니다` : false,
                  valueAsNumber: field.type === 'number',
                })}
                type={field.type}
                disabled={isDisabled}
                placeholder={field.placeholder}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm
                  focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-500"
              />
            )}

            {error && (
              <p className="text-xs text-red-500">{String(error.message)}</p>
            )}
          </div>
        )
      })}

      <div className="flex gap-2 pt-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-md
            hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isSubmitting ? '처리 중...' : mode === 'create' ? '등록' : '저장'}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="px-4 py-2 text-sm font-medium border border-gray-300 rounded-md
              hover:bg-gray-50 disabled:opacity-50 transition-colors"
          >
            취소
          </button>
        )}
      </div>
    </form>
  )
}
