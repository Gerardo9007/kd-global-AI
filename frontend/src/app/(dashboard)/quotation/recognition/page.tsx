'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { FilterBar } from '@/components/mes/input/FilterBar'
import m3Data from '@/mocks/data/m3.json'

interface FeatureEntry {
  drawing_id: string
  filename: string
  holes: number
  total_length_mm: number
  material_thickness_mm: number
  weld_length_mm: number
  surface_area_mm2: number
  shape: string
  detected_objects: string[]
  ml_score: number
  confidence: number
}

function buildFeatures(): FeatureEntry[] {
  return m3Data.analysisResults.map(ar => {
    const drawing = m3Data.drawings.find(d => d.id === ar.drawing_id)
    const f = ar.features ?? {}
    return {
      drawing_id: ar.drawing_id,
      filename: drawing?.filename ?? '—',
      holes: (f as Record<string, number>).holes ?? 0,
      total_length_mm: (f as Record<string, number>).total_length_mm ?? 0,
      material_thickness_mm: (f as Record<string, number>).material_thickness_mm ?? 0,
      weld_length_mm: (f as Record<string, number>).weld_length_mm ?? 0,
      surface_area_mm2: (f as Record<string, number>).surface_area_mm2 ?? 0,
      shape: (f as Record<string, string>).shape ?? '—',
      detected_objects: (f as { detected_objects?: string[] }).detected_objects ?? [],
      ml_score: Number(ar.ml_score ?? 0),
      confidence: Number(ar.confidence ?? 0),
    }
  })
}

const SHAPE_LABELS: Record<string, string> = {
  cylinder: '원통형',
  shaft:    '샤프트',
  plate:    '판재',
  frame:    '프레임',
}

export default function RecognitionPage() {
  const [features] = useState<FeatureEntry[]>(buildFeatures)
  const [search, setSearch] = useState('')

  const filtered = features.filter(f =>
    !search || f.filename.toLowerCase().includes(search.toLowerCase()) || f.shape.includes(search)
  )

  const avgConfidence = features.length > 0
    ? (features.reduce((a, f) => a + f.confidence, 0) / features.length).toFixed(1)
    : '0'

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        title="객체인식 결과관리"
        subtitle="인식된 객체(홀, 길이, 형상 등)를 데이터화하여 도면별 Feature로 저장·관리"
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard title="분석완료 도면" value={features.length}     unit="건" status="normal" />
        <SummaryCard title="평균 신뢰도"    value={Number(avgConfidence)} unit="%" status="normal" />
        <SummaryCard title="총 인식 객체"   value={features.reduce((a, f) => a + f.detected_objects.length, 0)} unit="개" status="normal" />
        <SummaryCard title="총 홀 수"        value={features.reduce((a, f) => a + f.holes, 0)}  unit="개" status="info" />
      </div>

      <FilterBar
        onSearch={setSearch}
        searchPlaceholder="파일명·형상으로 검색..."
        filters={[]}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map(f => (
          <div key={f.drawing_id} className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold text-sm">{f.filename}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {SHAPE_LABELS[f.shape] ?? f.shape} · AI점수 {f.ml_score}점 · 신뢰도 {f.confidence}%
                </p>
              </div>
              <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-medium">
                신뢰도 {f.confidence}%
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 text-sm">
              <div className="rounded-lg bg-muted/40 p-3 text-center">
                <p className="text-lg font-bold tabular-nums">{f.holes}</p>
                <p className="text-xs text-muted-foreground">홀 수</p>
              </div>
              <div className="rounded-lg bg-muted/40 p-3 text-center">
                <p className="text-lg font-bold tabular-nums">{(f.total_length_mm / 1000).toFixed(2)}</p>
                <p className="text-xs text-muted-foreground">전체 길이 (m)</p>
              </div>
              <div className="rounded-lg bg-muted/40 p-3 text-center">
                <p className="text-lg font-bold tabular-nums">{f.weld_length_mm}</p>
                <p className="text-xs text-muted-foreground">용접 길이 (mm)</p>
              </div>
              <div className="rounded-lg bg-muted/40 p-3 text-center">
                <p className="text-lg font-bold tabular-nums">{f.material_thickness_mm}</p>
                <p className="text-xs text-muted-foreground">판 두께 (mm)</p>
              </div>
              <div className="rounded-lg bg-muted/40 p-3 text-center col-span-2">
                <p className="text-lg font-bold tabular-nums">{(f.surface_area_mm2 / 1_000_000).toFixed(2)}</p>
                <p className="text-xs text-muted-foreground">표면적 (m²)</p>
              </div>
            </div>

            <div>
              <p className="text-xs text-muted-foreground mb-1.5">인식된 객체</p>
              <div className="flex flex-wrap gap-1.5">
                {f.detected_objects.map(obj => (
                  <span key={obj} className="text-xs bg-secondary text-secondary-foreground px-2 py-0.5 rounded-full">
                    {obj}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="col-span-2 rounded-xl border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
            분석 결과가 없습니다.
          </div>
        )}
      </div>
    </div>
  )
}
