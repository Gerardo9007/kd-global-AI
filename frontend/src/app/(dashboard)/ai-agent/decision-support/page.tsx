import { PageHeader } from '@/components/mes/layout/PageHeader'

export default function DecisionSupportPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="의사결정 지원"
        subtitle="공정·품질 관련 의사결정을 위한 AI 기반 추천 정보 및 판단 지원"
      />
      <div className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
        의사결정 지원 기능이 여기에 구현됩니다.
      </div>
    </div>
  )
}
