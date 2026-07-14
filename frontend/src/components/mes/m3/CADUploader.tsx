'use client'

import { useState, useRef } from 'react'
import { Upload, FileText, X, CheckCircle2, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface UploadedFile {
  file: File
  status: 'ready' | 'uploading' | 'done' | 'error'
  errorMsg?: string
}

interface CADUploaderProps {
  onUpload: (file: File) => Promise<{ drawing_id: string }>
  accept?: string
  maxSizeMB?: number
  disabled?: boolean
}

const FORMAT_LABELS: Record<string, string> = {
  'image/vnd.dwg': 'DWG',
  'application/pdf': 'PDF',
  'image/vnd.dxf': 'DXF',
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function CADUploader({
  onUpload,
  accept = '.dwg,.pdf,.dxf',
  maxSizeMB = 50,
  disabled = false,
}: CADUploaderProps) {
  const [dragging, setDragging] = useState(false)
  const [files, setFiles] = useState<UploadedFile[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  function validateFile(file: File): string | null {
    const maxBytes = maxSizeMB * 1024 * 1024
    if (file.size > maxBytes) return `파일 크기가 ${maxSizeMB}MB를 초과합니다.`
    const ext = file.name.split('.').pop()?.toLowerCase()
    if (!ext || !['dwg', 'pdf', 'dxf'].includes(ext)) return '지원하지 않는 파일 형식입니다. (DWG, PDF, DXF)'
    return null
  }

  function addFiles(newFiles: FileList | null) {
    if (!newFiles) return
    const entries: UploadedFile[] = Array.from(newFiles).map(file => {
      const err = validateFile(file)
      return { file, status: err ? 'error' : 'ready', errorMsg: err ?? undefined }
    })
    setFiles(prev => [...prev, ...entries])
  }

  async function handleUpload(idx: number) {
    const entry = files[idx]
    if (!entry || entry.status !== 'ready') return
    setFiles(prev => prev.map((f, i) => i === idx ? { ...f, status: 'uploading' } : f))
    try {
      await onUpload(entry.file)
      setFiles(prev => prev.map((f, i) => i === idx ? { ...f, status: 'done' } : f))
    } catch {
      setFiles(prev => prev.map((f, i) => i === idx ? { ...f, status: 'error', errorMsg: '업로드 실패. 다시 시도해 주세요.' } : f))
    }
  }

  function removeFile(idx: number) {
    setFiles(prev => prev.filter((_, i) => i !== idx))
  }

  return (
    <div className="space-y-4">
      <div
        className={cn(
          'rounded-xl border-2 border-dashed p-10 flex flex-col items-center justify-center gap-3 transition-colors cursor-pointer',
          dragging ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50',
          disabled && 'opacity-50 pointer-events-none',
        )}
        onDragOver={e => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files) }}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="h-8 w-8 text-muted-foreground" />
        <div className="text-center">
          <p className="text-sm font-medium">도면 파일을 드래그하거나 클릭하여 업로드</p>
          <p className="text-xs text-muted-foreground mt-1">DWG · PDF · DXF 지원 · 최대 {maxSizeMB}MB</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple
          className="hidden"
          onChange={e => addFiles(e.target.files)}
          disabled={disabled}
        />
      </div>

      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((entry, idx) => {
            const ext = entry.file.name.split('.').pop()?.toLowerCase() ?? ''
            const fmtLabel = FORMAT_LABELS[`image/vnd.${ext}`] ?? FORMAT_LABELS[`application/${ext}`] ?? ext.toUpperCase()
            return (
              <li key={idx} className={cn(
                'flex items-center gap-3 rounded-lg border px-4 py-3 text-sm',
                entry.status === 'error' && 'border-destructive/40 bg-destructive/5',
                entry.status === 'done'  && 'border-green-400/40 bg-green-50/50',
              )}>
                <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="truncate font-medium">{entry.file.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {fmtLabel} · {formatBytes(entry.file.size)}
                    {entry.errorMsg && <span className="text-destructive ml-2">{entry.errorMsg}</span>}
                  </p>
                </div>
                {entry.status === 'uploading' && <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />}
                {entry.status === 'done' && <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />}
                {entry.status === 'ready' && (
                  <Button size="sm" variant="outline" onClick={e => { e.stopPropagation(); handleUpload(idx) }}>
                    업로드
                  </Button>
                )}
                <button
                  className="shrink-0 text-muted-foreground hover:text-foreground"
                  onClick={e => { e.stopPropagation(); removeFile(idx) }}
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
