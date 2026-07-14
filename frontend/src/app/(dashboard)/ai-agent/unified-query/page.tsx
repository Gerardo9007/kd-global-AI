import { PageHeader } from '@/components/mes/layout/PageHeader'

export default function UnifiedAIQueryPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="통합 AI질의"
        subtitle="자연어로 생산·품질·출하 등 전 공정 정보 조회 (RAG + LLM)"
      />
      <div className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
        통합 AI질의 기능이 여기에 구현됩니다.
      </div>
    </div>
  )
}
