import { PageHeader } from '@/components/mes/layout/PageHeader'

export default function AIRecommendationsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="알림 및 추천"
        subtitle="이상 발생 시 즉시 알림 및 개선 조건 추천 — 실시간 대응 체계 구축"
      />
      <div className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
        알림 및 추천 기능이 여기에 구현됩니다.
      </div>
    </div>
  )
}
