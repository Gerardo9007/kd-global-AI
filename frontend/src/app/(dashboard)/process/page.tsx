'use client'
import { PageHeader } from '@/components/mes/layout/PageHeader'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { IoTGauge } from '@/components/mes/display/IoTGauge'
import { Button } from '@/components/ui/button'
import { getArray, str, num } from '@/lib/mock-data'
import processData from '@/mocks/data/process.json'
import type { StatusType } from '@/types/mes'

const rows = getArray(processData, 'records').map(p => ({
  id:        str(p.id),
  process:   str(p.process ?? p.processName),
  lot:       str(p.lot ?? p.lotNo),
  operator:  str(p.operator),
  qty:       num(p.qty),
  status:    str(p.status, 'normal'),
  startTime: str(p.startTime ?? p.start_time),
}))

const COLUMNS: Column[] = [
  { key: 'id',        header: '실적번호', width: '110px' },
  { key: 'process',   header: '공정',     sortable: true },
  { key: 'lot',       header: 'LOT 번호', width: '150px' },
  { key: 'operator',  header: '작업자' },
  { key: 'qty',       header: '생산수량', width: '90px' },
  { key: 'status',    header: '상태',     width: '80px', render: (v) => <StatusBadge status={v as StatusType} size="sm" /> },
  { key: 'startTime', header: '작업시간', sortable: true },
]

export default function ProcessPage() {
  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <PageHeader title="공정관리" subtitle="실적 등록 및 실시간 IoT 모니터링" actions={<Button size="sm">+ 실적 등록</Button>} />
      <div className="grid grid-cols-4 gap-3">
        <IoTGauge label="온도" value={175} unit="°C" min={0} max={250} warningThreshold={160} criticalThreshold={200} connected timestamp={new Date()} />
        <IoTGauge label="압력" value={8.2} unit="bar" min={0} max={15} warningThreshold={10} criticalThreshold={13} connected timestamp={new Date()} />
        <IoTGauge label="RPM" value={1850} unit="rpm" min={0} max={3000} warningThreshold={2500} criticalThreshold={2800} connected timestamp={new Date()} />
        <IoTGauge label="진동" value={0} unit="mm/s" min={0} max={10} warningThreshold={6} criticalThreshold={8} connected={false} />
      </div>
      <FilterBar onSearch={() => {}} searchPlaceholder="LOT·공정 검색..." />
      <DataTable columns={COLUMNS} data={rows} pagination={{ page: 1, pageSize: 10, total: rows.length, onChange: () => {} }} />
    </div>
  )
}
