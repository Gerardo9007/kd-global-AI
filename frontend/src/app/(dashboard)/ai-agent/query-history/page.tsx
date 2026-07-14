import { PageHeader } from '@/components/mes/layout/PageHeader'

export default function QueryHistoryPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="사용자 질문이력"
        subtitle="사용자 질의 내용 저장하여 반복 학습·개선 활용 — AI 성능 지속 향상"
      />
      <div className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
        사용자 질문이력 기능이 여기에 구현됩니다.
      </div>
    </div>
  )
}
