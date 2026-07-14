import type { WorkStandard, WorkStandardStep } from '@/lib/api/endpoints/master'

interface VersionBadgeProps {
  version: string
  isCurrent: boolean
}

function VersionBadge({ version, isCurrent }: VersionBadgeProps) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="text-xs font-mono px-2 py-0.5 rounded bg-gray-100 text-gray-700 border">
        {version}
      </span>
      {isCurrent && (
        <span className="text-xs px-1.5 py-0.5 rounded bg-green-100 text-green-700 font-medium">
          현행
        </span>
      )}
    </span>
  )
}

interface StandardDocViewerProps {
  standard: WorkStandard
}

export function StandardDocViewer({ standard }: StandardDocViewerProps) {
  const steps: WorkStandardStep[] = standard.steps ?? []

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <h3 className="font-semibold text-base">{standard.title ?? '(제목 없음)'}</h3>
        <VersionBadge version={standard.version} isCurrent={standard.is_current} />
        <span className="text-xs text-gray-500">
          공정: <span className="font-mono">{standard.process_code}</span>
        </span>
      </div>

      {steps.length === 0 ? (
        <p className="text-sm text-gray-400 py-4 text-center">등록된 작업 단계가 없습니다.</p>
      ) : (
        <ol className="space-y-3">
          {steps.map((step: WorkStandardStep) => (
            <li key={step.seq} className="flex gap-4 p-3 bg-gray-50 rounded-lg border">
              <span className="flex-shrink-0 w-8 h-8 bg-blue-600 text-white rounded-full flex items-center justify-center text-sm font-bold">
                {step.seq}
              </span>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm">{step.title}</div>
                <div className="text-sm text-gray-600 mt-1">{step.description}</div>
                {step.condition && (
                  <div className="text-xs text-blue-700 mt-1.5 bg-blue-50 border border-blue-100 px-2 py-1 rounded inline-block">
                    조건: {step.condition}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      <div className="text-xs text-gray-400 pt-1">
        등록일: {new Date(standard.created_at).toLocaleDateString('ko-KR')}
      </div>
    </div>
  )
}
