'use client'

import { useState } from 'react'
import { Shell } from '@/components/mes/layout/Shell'
import { AlertBanner } from '@/components/mes/feedback/AlertBanner'
import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import { SummaryCard } from '@/components/mes/display/SummaryCard'
import { ProgressBar } from '@/components/mes/display/ProgressBar'
import { SegmentControl } from '@/components/mes/input/SegmentControl'
import { FilterBar } from '@/components/mes/input/FilterBar'
import { DataTable, type Column } from '@/components/mes/data/DataTable'
import { BarChart } from '@/components/mes/data/BarChart'
import { MESModal } from '@/components/mes/overlay/MESModal'
import { IoTGauge } from '@/components/mes/display/IoTGauge'
import { Stepper } from '@/components/mes/display/Stepper'
import { Button } from '@/components/ui/button'
import { mesToast } from '@/components/mes/feedback/Toast'
import type { StatusType } from '@/types/mes'

interface SampleRow {
  id: string
  name: string
  status: StatusType
  value: number
  date: string
}

const SAMPLE_DATA: SampleRow[] = [
  { id: 'R001', name: '반응기 #1', status: 'normal', value: 98, date: '2026-05-28' },
  { id: 'R002', name: '교반기 #2', status: 'warning', value: 72, date: '2026-05-28' },
  { id: 'R003', name: '건조기 #1', status: 'critical', value: 31, date: '2026-05-27' },
  { id: 'R004', name: '반응기 #2', status: 'approved', value: 100, date: '2026-05-27' },
  { id: 'R005', name: '교반기 #1', status: 'pending', value: 0, date: '2026-05-26' },
]

const COLUMNS: Column<SampleRow>[] = [
  { key: 'id', header: '장비 ID', width: '100px', sortable: true },
  { key: 'name', header: '장비명', sortable: true },
  {
    key: 'status', header: '상태',
    render: (v) => <StatusBadge status={v as StatusType} />,
  },
  {
    key: 'value', header: '가동률',
    render: (v) => <ProgressBar value={v as number} status={v as number >= 90 ? 'normal' : v as number >= 60 ? 'warning' : 'critical'} animate={false} />,
  },
  { key: 'date', header: '최종 점검일', sortable: true },
]

const CHART_DATA = [
  { label: '반응기', value: 42 },
  { label: '교반기', value: 38 },
  { label: '건조기', value: 27 },
  { label: '압력용기', value: 19 },
  { label: '기타', value: 12 },
]

const PERIOD_OPTIONS = [
  { value: 'today', label: '오늘' },
  { value: 'week', label: '주' },
  { value: 'month', label: '월' },
]

const QUOTE_STEPS = [
  { title: '기본정보', description: '고객·품목' },
  { title: 'CAD 분석', description: 'DWG 업로드' },
  { title: 'AI 견적', description: '자동 산출' },
  { title: 'BOM 검토', description: '부품 확인' },
  { title: '승인 요청', description: '내부 결재' },
  { title: '확정', description: '견적서 발행' },
]

export default function DemoPage() {
  const [period, setPeriod] = useState('today')
  const [modalOpen, setModalOpen] = useState(false)
  const [alertVisible, setAlertVisible] = useState(true)
  const [stepperStep, setStepperStep] = useState(2)

  return (
    <Shell criticalAlarmCount={3} notificationCount={7}>
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">디자인 시스템 데모</h1>
            <p className="text-sm text-muted-foreground mt-1">KD Global Tec MES — Phase 5 컴포넌트 검증</p>
          </div>
          <SegmentControl options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />
        </div>

        {/* AlertBanner */}
        {alertVisible && (
          <AlertBanner
            message="반응기 #3 온도 임계치 초과 — 즉시 확인 필요"
            detail="현재 온도: 187°C / 임계치: 180°C"
            timestamp="14:23:05"
            actions={[{ label: '상세 보기', onClick: () => setModalOpen(true) }]}
            onDismiss={() => setAlertVisible(false)}
          />
        )}

        {/* StatusBadge 샘플 */}
        <div className="flex flex-wrap gap-2">
          {(['normal','warning','critical','info','approved','pending'] as StatusType[]).map(s => (
            <StatusBadge key={s} status={s} />
          ))}
        </div>

        {/* SummaryCard 4개 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SummaryCard title="금일 생산량" value={127} unit="대" status="normal" delta={{ value: 12, label: '전일 대비' }} icon="🏭" />
          <SummaryCard title="불량률" value="2.3" unit="%" status="warning" delta={{ value: 0.4, label: '전일 대비' }} icon="⚠️" />
          <SummaryCard title="설비 가동률" value={94.1} unit="%" status="normal" delta={{ value: -1.2, label: '전일 대비' }} icon="⚙️" />
          <SummaryCard title="출하 예정" value={38} unit="건" status="critical" icon="🚚" />
        </div>

        {/* BarChart + IoTGauge */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <BarChart data={CHART_DATA} title="제품 유형별 수주 건수" unit="건" height={200} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <IoTGauge label="온도" value={175} unit="°C" min={0} max={200} warningThreshold={160} criticalThreshold={180} connected timestamp={new Date()} />
            <IoTGauge label="압력" value={8.2} unit="bar" min={0} max={15} warningThreshold={10} criticalThreshold={13} connected timestamp={new Date()} />
            <IoTGauge label="RPM" value={0} unit="rpm" min={0} max={3000} warningThreshold={2500} criticalThreshold={2800} connected={false} />
          </div>
        </div>

        {/* FilterBar + DataTable */}
        <div>
          <FilterBar
            onSearch={(q) => console.log('search:', q)}
            searchPlaceholder="장비명 검색..."
            filters={[{
              key: 'status', label: '상태', placeholder: '전체 상태',
              options: [
                { value: 'normal', label: '정상' },
                { value: 'warning', label: '주의' },
                { value: 'critical', label: '위험' },
              ],
              onChange: (v) => console.log('filter:', v),
            }]}
            actions={<Button size="sm">+ 장비 등록</Button>}
          />
          <DataTable
            columns={COLUMNS}
            data={SAMPLE_DATA}
            pagination={{ page: 1, pageSize: 10, total: SAMPLE_DATA.length, onChange: () => {} }}
          />
        </div>

        {/* Stepper */}
        <div className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-sm font-semibold mb-4">수주견적 진행 단계</h2>
          <Stepper steps={QUOTE_STEPS} currentStep={stepperStep} onStepClick={setStepperStep} />
          <div className="flex gap-2 mt-6 justify-center">
            <Button variant="outline" size="sm" onClick={() => setStepperStep(s => Math.max(0, s-1))}>이전</Button>
            <Button size="sm" onClick={() => setStepperStep(s => Math.min(QUOTE_STEPS.length-1, s+1))}>다음</Button>
          </div>
        </div>

        {/* ProgressBar 샘플 */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-3">
          <h2 className="text-sm font-semibold">ProgressBar</h2>
          <ProgressBar value={92} status="normal" />
          <ProgressBar value={65} status="warning" />
          <ProgressBar value={28} status="critical" size="lg" />
        </div>
      </div>

      {/* Toast + Modal 데모 */}
      <div className="flex gap-2 mt-4 flex-wrap">
        <Button onClick={() => setModalOpen(true)} variant="outline">모달 열기</Button>
        <Button onClick={() => mesToast.normal('생산 실적이 저장되었습니다.')} variant="outline" className="text-mes-normal border-mes-normal">정상 토스트</Button>
        <Button onClick={() => mesToast.warning('재고 임박: 철판 A 잔량 15%')} variant="outline" className="text-mes-warning border-mes-warning">주의 토스트</Button>
        <Button onClick={() => mesToast.critical('반응기 #3 온도 임계치 초과!')} variant="outline" className="text-mes-critical border-mes-critical">위험 토스트</Button>
      </div>

      <MESModal open={modalOpen} onClose={() => setModalOpen(false)} title="반응기 #3 상세 알람">
        <div className="space-y-3">
          <AlertBanner message="온도 임계치 초과" detail="187°C / 임계치 180°C" />
          <p className="text-sm text-muted-foreground">즉시 조치가 필요한 설비 이상이 감지되었습니다.</p>
        </div>
      </MESModal>
    </Shell>
  )
}
