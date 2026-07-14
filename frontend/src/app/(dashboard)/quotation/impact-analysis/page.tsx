import { PageHeader } from '@/components/mes/layout/PageHeader'

export default function ImpactAnalysisPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="영향요인분석"
        subtitle="SHAP 기반 견적·품질 영향 주요 변수 도출 및 공정 조건 최적화 전략 제시"
      />
      <div className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
        영향요인분석 기능이 여기에 구현됩니다.
      </div>
    </div>
  )
}
