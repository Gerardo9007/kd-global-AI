import { PageHeader } from '@/components/mes/layout/PageHeader'

export default function ShipmentManagementPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="출하관리"
        subtitle="고객사·출하일자·납기정보 관리 및 ERP 연계 출하 지시·실적 통합 관리"
      />
      <div className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
        출하관리 기능이 여기에 구현됩니다.
      </div>
    </div>
  )
}
