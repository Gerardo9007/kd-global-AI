import { PageHeader } from '@/components/mes/layout/PageHeader'

export default function AIAnalysisPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="생산/품질 분석"
        subtitle="AI가 데이터를 자동 분석하여 문제점·개선 방향 제시 및 관리자 의사결정 지원"
      />
      <div className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
        생산/품질 분석 기능이 여기에 구현됩니다.
      </div>
    </div>
  )
}
