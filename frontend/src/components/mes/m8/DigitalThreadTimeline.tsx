'use client'

import { cn } from '@/lib/utils'
import type { TimelineStep } from '@/lib/api/endpoints/data-mgmt'

interface Props {
  steps: TimelineStep[]
}

const SOURCE_COLORS: Record<string, string> = {
  m2: 'bg-blue-100 text-blue-700 border-blue-300',
  m3: 'bg-violet-100 text-violet-700 border-violet-300',
  m4: 'bg-orange-100 text-orange-700 border-orange-300',
  m5: 'bg-green-100 text-green-700 border-green-300',
}

const SOURCE_LABELS: Record<string, string> = {
  m2: 'M2 입고',
  m3: 'M3 수주',
  m4: 'M4 출하',
  m5: 'M5 공정',
}

function formatTimestamp(ts: string): string {
  try {
    return new Date(ts).toLocaleString('ko-KR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ts
  }
}

function DataSummary({ data }: { data: Record<string, unknown> }) {
  const entries = Object.entries(data).filter(
    ([k]) => !['id', '__sa_instance_state'].includes(k),
  )
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
      {entries.slice(0, 6).map(([k, v]) => (
        <div key={k} className="flex gap-1">
          <dt className="text-gray-400 shrink-0">{k}:</dt>
          <dd className="text-gray-700 truncate">{String(v ?? '-')}</dd>
        </div>
      ))}
    </dl>
  )
}

export function DigitalThreadTimeline({ steps }: Props) {
  if (!steps || steps.length === 0) {
    return (
      <div className="text-center text-gray-400 py-8 text-sm">
        타임라인 데이터가 없습니다
      </div>
    )
  }

  return (
    <ol className="relative border-l border-gray-200 ml-4 space-y-6">
      {steps.map((step, idx) => (
        <li key={idx} className="ml-6">
          {/* 타임라인 도트 */}
          <span
            className={cn(
              'absolute -left-3 flex h-6 w-6 items-center justify-center rounded-full ring-4 ring-white',
              SOURCE_COLORS[step.source] ?? 'bg-gray-100 text-gray-700 border-gray-300',
            )}
          >
            <span className="text-xs font-bold">
              {idx + 1}
            </span>
          </span>

          <div className="rounded-lg border bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'inline-block px-2 py-0.5 rounded text-xs font-medium border',
                    SOURCE_COLORS[step.source] ?? 'bg-gray-100 text-gray-700 border-gray-300',
                  )}
                >
                  {SOURCE_LABELS[step.source] ?? step.source.toUpperCase()}
                </span>
                <h4 className="text-sm font-semibold text-gray-800">{step.step}</h4>
              </div>
              <time className="text-xs text-gray-400">
                {formatTimestamp(step.timestamp)}
              </time>
            </div>
            <DataSummary data={step.data} />
          </div>
        </li>
      ))}
    </ol>
  )
}
