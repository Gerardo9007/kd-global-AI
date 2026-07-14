'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { useQueryHistory, useSubmitFeedback } from '@/lib/api/endpoints/ai-agent'
import type { QueryHistoryItem } from '@/lib/api/endpoints/ai-agent'

const PAGE_SIZE = 20

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function ConfidenceBadge({ score }: { score: number }) {
  const pct = Math.round(score * 100)
  const color =
    score >= 0.8
      ? 'bg-green-50 text-green-700 border-green-200'
      : score >= 0.6
        ? 'bg-yellow-50 text-yellow-700 border-yellow-200'
        : 'bg-red-50 text-red-700 border-red-200'
  return (
    <span className={cn('text-xs px-2 py-0.5 rounded-full border font-medium', color)}>
      {pct}%
    </span>
  )
}

function FeedbackButtons({
  item,
  onFeedback,
  isPending,
}: {
  item: QueryHistoryItem
  onFeedback: (queryId: string, feedback: 'up' | 'down') => void
  isPending: boolean
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        aria-label="도움이 됨"
        disabled={isPending || item.feedback !== null}
        onClick={() => onFeedback(item.id, 'up')}
        className={cn(
          'p-1 rounded text-base transition-colors',
          item.feedback === 'up'
            ? 'text-green-600'
            : 'text-muted-foreground hover:text-green-600 disabled:opacity-40 disabled:cursor-not-allowed',
        )}
      >
        👍
      </button>
      <button
        aria-label="도움이 안 됨"
        disabled={isPending || item.feedback !== null}
        onClick={() => onFeedback(item.id, 'down')}
        className={cn(
          'p-1 rounded text-base transition-colors',
          item.feedback === 'down'
            ? 'text-red-600'
            : 'text-muted-foreground hover:text-red-600 disabled:opacity-40 disabled:cursor-not-allowed',
        )}
      >
        👎
      </button>
    </div>
  )
}

export function QueryHistoryTable() {
  const [page, setPage] = useState(1)
  const { data, isLoading, isError } = useQueryHistory(page, PAGE_SIZE)
  const { mutate: submitFeedback, isPending: isFeedbackPending } = useSubmitFeedback()

  const totalPages = data ? Math.ceil(data.total / PAGE_SIZE) : 1

  const handleFeedback = (queryId: string, feedback: 'up' | 'down') => {
    submitFeedback({ queryId, feedback })
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground text-sm">
        불러오는 중...
      </div>
    )
  }

  if (isError) {
    return (
      <div className="flex items-center justify-center py-16 text-red-500 text-sm">
        데이터를 가져오는 중 오류가 발생했습니다. 다시 시도해 주세요.
      </div>
    )
  }

  const items = data?.items ?? []

  return (
    <div className="space-y-4">
      {/* 테이블 */}
      <div className="rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted text-muted-foreground text-xs uppercase tracking-wide">
              <th className="px-4 py-3 text-left w-[35%]">질의 내용</th>
              <th className="px-4 py-3 text-left">응답 요약</th>
              <th className="px-4 py-3 text-center w-20">신뢰도</th>
              <th className="px-4 py-3 text-center w-20">피드백</th>
              <th className="px-4 py-3 text-right w-36">질의 시각</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">
                  질의 이력이 없습니다.
                </td>
              </tr>
            ) : (
              items.map(item => (
                <tr key={item.id} className="bg-card hover:bg-muted/40 transition-colors">
                  {/* 질의 내용 */}
                  <td className="px-4 py-3 align-top">
                    <p className="font-medium text-foreground line-clamp-2 leading-snug">
                      {item.query_text}
                    </p>
                    {item.module_context.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {item.module_context.map(m => (
                          <span
                            key={m}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 border border-blue-100"
                          >
                            {m.toUpperCase()}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>

                  {/* 응답 요약 */}
                  <td className="px-4 py-3 align-top">
                    <p className="text-muted-foreground line-clamp-2 leading-snug">
                      {item.response_text}
                    </p>
                  </td>

                  {/* 신뢰도 */}
                  <td className="px-4 py-3 align-top text-center">
                    <ConfidenceBadge score={item.confidence_score} />
                  </td>

                  {/* 피드백 */}
                  <td className="px-4 py-3 align-top text-center">
                    <FeedbackButtons
                      item={item}
                      onFeedback={handleFeedback}
                      isPending={isFeedbackPending}
                    />
                  </td>

                  {/* 질의 시각 */}
                  <td className="px-4 py-3 align-top text-right text-xs text-muted-foreground whitespace-nowrap">
                    {formatDateTime(item.created_at)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* 페이지네이션 */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            전체 {data?.total ?? 0}건 중 {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, data?.total ?? 0)}번
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className={cn(
                'px-3 py-1.5 rounded-md border text-xs font-medium transition-colors',
                'border-border text-foreground hover:bg-muted',
                'disabled:opacity-40 disabled:cursor-not-allowed',
              )}
            >
              이전
            </button>

            {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
              const pageNum = totalPages <= 7
                ? i + 1
                : page <= 4
                  ? i + 1
                  : page >= totalPages - 3
                    ? totalPages - 6 + i
                    : page - 3 + i
              return (
                <button
                  key={pageNum}
                  onClick={() => setPage(pageNum)}
                  className={cn(
                    'w-8 h-8 rounded-md border text-xs font-medium transition-colors',
                    pageNum === page
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'border-border text-foreground hover:bg-muted',
                  )}
                >
                  {pageNum}
                </button>
              )
            })}

            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className={cn(
                'px-3 py-1.5 rounded-md border text-xs font-medium transition-colors',
                'border-border text-foreground hover:bg-muted',
                'disabled:opacity-40 disabled:cursor-not-allowed',
              )}
            >
              다음
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
