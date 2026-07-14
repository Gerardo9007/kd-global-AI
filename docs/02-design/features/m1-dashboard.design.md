# Design: m1-dashboard
> KD Global Tec MES — M1 AI 대시보드 구현 설계
> 작성일: 2026-06-08 | Plan 기반

---

## 구현 체크리스트 (20 Steps)

- [ ] Step 1: DB 마이그레이션 — 009_m1_dashboard.py (dashboard_settings, alarm_ack_log)
- [ ] Step 2: PostgreSQL 머티리얼라이즈드 뷰 4종 생성
- [ ] Step 3: Pydantic 스키마 — backend/app/schemas/dashboard_schema.py
- [ ] Step 4: 레포지토리 — backend/app/repositories/dashboard_repository.py
- [ ] Step 5: 서비스 — backend/app/services/dashboard_service.py
- [ ] Step 6: 라우터 스텁→실데이터 — backend/app/routers/dashboard_router.py (9 EP)
- [ ] Step 7: WebSocket 확장 — backend/app/ws/ (/ws/alarms, /ws/equipment/{id})
- [ ] Step 8: MSW Mock 데이터 — mocks/data/dashboard.json
- [ ] Step 9: MSW 핸들러 — mocks/handlers/dashboard.ts (9 핸들러)
- [ ] Step 10: 서비스 레이어 — lib/api/endpoints/dashboard.ts
- [ ] Step 11: KPICard 컴포넌트 (4대 요약 카드)
- [ ] Step 12: AlertBanner 컴포넌트 (critical 강제 배너)
- [ ] Step 13: EquipmentGrid 컴포넌트 (8개 설비 그리드)
- [ ] Step 14: AlarmFeed 컴포넌트 (알람 목록 + ack)
- [ ] Step 15: ProductionChart 컴포넌트 (공정별 생산량 막대)
- [ ] Step 16: RealtimeGauge 컴포넌트 (설비 가동률 RadialBar)
- [ ] Step 17: QualityTrendChart 컴포넌트 (불량 트렌드 꺾은선)
- [ ] Step 18: ShipmentStatus 컴포넌트 (출하 일정-생산 연계)
- [ ] Step 19: 메인 대시보드 페이지 (app/(dashboard)/page.tsx)
- [ ] Step 20: 서브페이지 6개 (/overview, /production, /equipment, /quality, /shipment, /alarms)

---

## 파일 구조

```
backend/
  alembic/versions/009_m1_dashboard.py
  app/
    schemas/dashboard_schema.py
    repositories/dashboard_repository.py
    services/dashboard_service.py
    routers/dashboard_router.py       (수정: stub → 실데이터)
    ws/
      manager.py                      (수정: /ws/alarms, /ws/equipment/{id})

frontend/src/
  mocks/
    data/dashboard.json
    handlers/dashboard.ts
    browser.ts                        (수정: dashboardHandlers 추가)
  lib/api/endpoints/dashboard.ts
  components/mes/dashboard/
    KPICard.tsx
    AlertBanner.tsx
    EquipmentGrid.tsx
    AlarmFeed.tsx
    ProductionChart.tsx
    RealtimeGauge.tsx
    QualityTrendChart.tsx
    ShipmentStatus.tsx
  app/(dashboard)/
    page.tsx                          (수정: 메인 대시보드)
    overview/page.tsx
    production/page.tsx
    equipment/page.tsx
    quality/page.tsx
    shipment/page.tsx
    alarms/page.tsx
```

---

## Step 1: DB 마이그레이션 (009_m1_dashboard.py)

```python
# dashboard_settings 테이블 (임계값 설정)
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("key", String(100), unique=True, nullable=False)  # e.g. "defect_rate_threshold"
Column("value", Float, nullable=False)
Column("unit", String(20))
Column("description", String(200))
Column("updated_by", UUID, ForeignKey("users.id"))
Column("updated_at", TIMESTAMP(timezone=True), server_default="NOW()", onupdate="NOW()")

# alarm_ack_log 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("alarm_id", UUID, ForeignKey("alarms.id"), nullable=False)
Column("acked_by", UUID, ForeignKey("users.id"), nullable=False)
Column("acked_at", TIMESTAMP(timezone=True), server_default="NOW()")
Column("note", Text)
```

---

## Step 2: 머티리얼라이즈드 뷰 4종

```sql
-- 오늘 요약 (1분 갱신)
CREATE MATERIALIZED VIEW v_dashboard_summary_today AS
SELECT
  COUNT(CASE WHEN pr.status = 'completed' THEN 1 END) AS production_count,
  COALESCE(AVG(CASE WHEN pr.defect_count > 0 THEN pr.defect_count::float/pr.quantity ELSE 0 END)*100, 0) AS defect_rate,
  COUNT(CASE WHEN e.status = 'running' THEN 1 END)::float / NULLIF(COUNT(e.id), 0) * 100 AS equipment_utilization,
  COUNT(CASE WHEN s.status = 'delayed' THEN 1 END) AS shipment_delayed
FROM process_records pr
CROSS JOIN equipment e
LEFT JOIN shipments s ON s.planned_date = CURRENT_DATE
WHERE pr.started_at >= CURRENT_DATE;

-- 공정별 생산량 (1분 갱신)
CREATE MATERIALIZED VIEW v_production_by_process AS
SELECT process_code, COUNT(*) AS actual, SUM(target_qty) AS target
FROM process_records
WHERE started_at >= CURRENT_DATE
GROUP BY process_code;

-- 품질 트렌드 7일 (5분 갱신)
CREATE MATERIALIZED VIEW v_quality_trend AS
SELECT DATE(started_at) AS dt,
  AVG(defect_count::float/NULLIF(quantity,0))*100 AS defect_rate
FROM process_records
WHERE started_at >= CURRENT_DATE - INTERVAL '7 days'
GROUP BY DATE(started_at);

-- 출하 일정 (1분 갱신)
CREATE MATERIALIZED VIEW v_shipment_schedule AS
SELECT s.id, s.order_no, s.customer_name, s.planned_date,
  s.status, COALESCE(pr.progress, 0) AS production_progress
FROM shipments s
LEFT JOIN LATERAL (
  SELECT AVG(completion_rate)*100 AS progress
  FROM process_records WHERE order_no = s.order_no
) pr ON true
WHERE s.planned_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '7 days';
```

---

## Step 3: Pydantic 스키마 (dashboard_schema.py)

```python
from pydantic import BaseModel
from datetime import datetime
from typing import Optional, List

class KPIStatus(str, Enum):
    normal = "normal"
    warning = "warning"
    critical = "critical"

class KPICardData(BaseModel):
    value: float
    unit: str
    status: KPIStatus
    trend: float          # 전일 대비 변화율 (%)
    as_of: datetime

class DashboardSummaryResponse(BaseModel):
    production: KPICardData
    quality: KPICardData
    equipment: KPICardData
    shipment: KPICardData
    as_of: datetime

class EquipmentStatusItem(BaseModel):
    equipment_id: str
    equipment_name: str
    status: str           # running/warning/critical/offline
    utilization: float
    last_updated: datetime

class AlarmItem(BaseModel):
    id: str
    severity: str         # critical/warning/info
    message: str
    equipment_id: Optional[str]
    created_at: datetime
    acked: bool

class DashboardSettings(BaseModel):
    key: str
    value: float
    unit: str
    description: str
```

---

## Step 4: 레포지토리 (dashboard_repository.py)

```python
class DashboardRepository:
    async def get_summary(self, db: AsyncSession, redis: Redis) -> dict:
        cache_key = "dashboard:summary"
        cached = await redis.get(cache_key)
        if cached:
            return json.loads(cached)
        result = await db.execute(text("SELECT * FROM v_dashboard_summary_today"))
        data = result.mappings().first()
        thresholds = await self._get_thresholds(db)
        summary = self._build_summary(data, thresholds)
        await redis.setex(cache_key, 30, json.dumps(summary, default=str))
        return summary

    async def get_equipment_status(self, db: AsyncSession, redis: Redis) -> list:
        cache_key = "dashboard:equipment"
        cached = await redis.get(cache_key)
        if cached:
            return json.loads(cached)
        result = await db.execute(
            select(Equipment).where(Equipment.is_active == True)
        )
        equipment = result.scalars().all()
        data = [{"equipment_id": e.code, "equipment_name": e.name,
                 "status": e.status, "utilization": e.utilization or 0.0,
                 "last_updated": e.updated_at} for e in equipment]
        await redis.setex(cache_key, 15, json.dumps(data, default=str))
        return data

    async def ack_alarm(self, db: AsyncSession, alarm_id: str, user_id: str):
        await db.execute(
            update(Alarm).where(Alarm.id == alarm_id).values(acked=True)
        )
        log = AlarmAckLog(alarm_id=alarm_id, acked_by=user_id)
        db.add(log)
        await db.commit()
```

---

## Step 5: 서비스 (dashboard_service.py)

```python
class DashboardService:
    def _build_summary(self, data: dict, thresholds: dict) -> dict:
        defect_threshold = thresholds.get("defect_rate_threshold", 3.0)
        equip_threshold = thresholds.get("equipment_utilization_threshold", 70.0)

        def get_status(value, warn_t, crit_t, higher_is_worse=True):
            if higher_is_worse:
                if value >= crit_t: return "critical"
                if value >= warn_t: return "warning"
            else:
                if value <= crit_t: return "critical"
                if value <= warn_t: return "warning"
            return "normal"

        return {
            "production": {"value": data["production_count"], "unit": "건",
                           "status": "normal", "trend": 0, "as_of": datetime.utcnow()},
            "quality": {"value": round(data["defect_rate"], 2), "unit": "%",
                        "status": get_status(data["defect_rate"], defect_threshold*0.7, defect_threshold),
                        "trend": 0, "as_of": datetime.utcnow()},
            "equipment": {"value": round(data["equipment_utilization"], 1), "unit": "%",
                          "status": get_status(data["equipment_utilization"], 80.0, equip_threshold, False),
                          "trend": 0, "as_of": datetime.utcnow()},
            "shipment": {"value": data["shipment_delayed"], "unit": "건",
                         "status": "critical" if data["shipment_delayed"] > 0 else "normal",
                         "trend": 0, "as_of": datetime.utcnow()},
            "as_of": datetime.utcnow()
        }
```

---

## Step 6: 라우터 (dashboard_router.py) — 9 엔드포인트

```python
router = APIRouter(prefix="/api/v1/dashboard", tags=["dashboard"])

@router.get("/summary")
async def get_summary(current_user=Depends(get_current_user), ...):
    # X-Cache 헤더 포함
    data = await dashboard_service.get_summary(db, redis)
    return JSONResponse(content=data, headers={"X-Cache": "HIT" if cached else "MISS"})

@router.get("/production-chart")   # Redis TTL 60s
@router.get("/equipment-status")   # Redis TTL 15s
@router.get("/quality-trend")      # Redis TTL 5min
@router.get("/shipment-schedule")  # Redis TTL 60s
@router.get("/settings")
@router.put("/settings")           # system_admin only
@router.get("/alarms")             # 활성 알람 목록

# 알람 ack (alarms router로 분리)
@router.patch("/alarms/{alarm_id}/ack")
async def ack_alarm(alarm_id: str, current_user=Depends(get_current_user), ...):
    await dashboard_repo.ack_alarm(db, alarm_id, str(current_user.id))
    return {"status": "acked"}
```

---

## Step 7: WebSocket 확장

```python
# ws/manager.py 확장
async def subscribe_alarms(websocket: WebSocket, user_id: str):
    """Redis Pub/Sub → WebSocket 브로드캐스트"""
    await manager.connect(websocket, channel="alarms")
    pubsub = redis.pubsub()
    await pubsub.subscribe("channel:alarms")
    async for message in pubsub.listen():
        if message["type"] == "message":
            await websocket.send_text(message["data"])

async def subscribe_equipment(websocket: WebSocket, equipment_id: str):
    await manager.connect(websocket, channel=f"equipment:{equipment_id}")
    pubsub = redis.pubsub()
    await pubsub.subscribe(f"channel:equipment:{equipment_id}")
    async for message in pubsub.listen():
        if message["type"] == "message":
            await websocket.send_text(message["data"])
```

---

## Step 8: MSW Mock 데이터 (dashboard.json)

```json
{
  "summary": {
    "production": { "value": 47, "unit": "건", "status": "normal", "trend": 5.2 },
    "quality": { "value": 2.1, "unit": "%", "status": "normal", "trend": -0.3 },
    "equipment": { "value": 87.5, "unit": "%", "status": "normal", "trend": 1.2 },
    "shipment": { "value": 1, "unit": "건", "status": "warning", "trend": 0 },
    "as_of": "2026-06-08T09:00:00Z"
  },
  "equipment": [
    { "equipment_id": "EQ001", "equipment_name": "레이저커팅기 #1", "status": "running", "utilization": 92.0 },
    { "equipment_id": "EQ002", "equipment_name": "CNC선반 #1", "status": "warning", "utilization": 68.0 },
    { "equipment_id": "EQ003", "equipment_name": "용접기 #1", "status": "running", "utilization": 88.0 },
    { "equipment_id": "EQ004", "equipment_name": "프레스 #1", "status": "critical", "utilization": 0.0 },
    { "equipment_id": "EQ005", "equipment_name": "밀링머신 #1", "status": "running", "utilization": 79.0 },
    { "equipment_id": "EQ006", "equipment_name": "드릴링 #1", "status": "running", "utilization": 85.0 },
    { "equipment_id": "EQ007", "equipment_name": "연삭기 #1", "status": "offline", "utilization": 0.0 },
    { "equipment_id": "EQ008", "equipment_name": "조립대 #1", "status": "running", "utilization": 91.0 }
  ],
  "alarms": [
    { "id": "ALM001", "severity": "critical", "message": "프레스 #1 과부하 감지", "equipment_id": "EQ004", "acked": false },
    { "id": "ALM002", "severity": "warning", "message": "CNC선반 #1 온도 상승", "equipment_id": "EQ002", "acked": false }
  ]
}
```

---

## Step 9: MSW 핸들러 (dashboard.ts)

```typescript
import { http, HttpResponse } from 'msw'
import dashboardData from '../data/dashboard.json'

export const dashboardHandlers = [
  http.get('/api/v1/dashboard/summary', () =>
    HttpResponse.json(dashboardData.summary)),
  http.get('/api/v1/dashboard/equipment-status', () =>
    HttpResponse.json(dashboardData.equipment)),
  http.get('/api/v1/dashboard/quality-trend', () =>
    HttpResponse.json(dashboardData.qualityTrend)),
  http.get('/api/v1/dashboard/production-chart', () =>
    HttpResponse.json(dashboardData.productionChart)),
  http.get('/api/v1/dashboard/shipment-schedule', () =>
    HttpResponse.json(dashboardData.shipmentSchedule)),
  http.get('/api/v1/alarms', () =>
    HttpResponse.json(dashboardData.alarms)),
  http.patch('/api/v1/alarms/:id/ack', ({ params }) =>
    HttpResponse.json({ status: 'acked', alarm_id: params.id })),
  http.get('/api/v1/dashboard/settings', () =>
    HttpResponse.json(dashboardData.settings)),
  http.put('/api/v1/dashboard/settings', () =>
    HttpResponse.json({ status: 'updated' })),
]
```

---

## Step 10: 서비스 레이어 (dashboard.ts)

```typescript
export const dashboardApi = {
  getSummary: () => apiClient.get<DashboardSummary>('/dashboard/summary'),
  getEquipmentStatus: () => apiClient.get<EquipmentItem[]>('/dashboard/equipment-status'),
  getQualityTrend: () => apiClient.get<QualityTrendItem[]>('/dashboard/quality-trend'),
  getProductionChart: (period: 'today'|'week'|'month') =>
    apiClient.get('/dashboard/production-chart', { params: { period } }),
  getShipmentSchedule: () => apiClient.get('/dashboard/shipment-schedule'),
  getAlarms: () => apiClient.get<AlarmItem[]>('/alarms'),
  ackAlarm: (alarmId: string) => apiClient.patch(`/alarms/${alarmId}/ack`),
  getSettings: () => apiClient.get('/dashboard/settings'),
  updateSettings: (data: Partial<DashboardSettings>) =>
    apiClient.put('/dashboard/settings', data),
}
```

---

## Step 11: KPICard 컴포넌트

```typescript
// components/mes/dashboard/KPICard.tsx
interface KPICardProps {
  variant: 'production' | 'quality' | 'equipment' | 'shipment'
  value: number
  unit: string
  status: 'normal' | 'warning' | 'critical'
  trend: number
  asOf: string
  onClick?: () => void
}

const statusColors = {
  normal: 'border-l-green-500',
  warning: 'border-l-yellow-500',
  critical: 'border-l-red-500',
}

export function KPICard({ variant, value, unit, status, trend, asOf, onClick }: KPICardProps) {
  return (
    <div
      className={cn(
        'bg-white rounded-lg p-4 border-l-4 shadow-sm cursor-pointer hover:shadow-md transition-shadow',
        statusColors[status]
      )}
      onClick={onClick}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm text-gray-500">{variantLabels[variant]}</span>
        <StatusBadge status={status} />
      </div>
      <div className="text-3xl font-bold text-gray-900">
        {value}<span className="text-sm font-normal text-gray-500 ml-1">{unit}</span>
      </div>
      <div className="flex items-center justify-between mt-2">
        <TrendArrow value={trend} />
        <span className="text-xs text-gray-400">{formatAsOf(asOf)}</span>
      </div>
    </div>
  )
}
```

---

## Step 12: AlertBanner 컴포넌트

```typescript
// components/mes/dashboard/AlertBanner.tsx
// critical 알람 강제 노출 — role="alert", 닫기 불가
export function AlertBanner({ alarms }: { alarms: AlarmItem[] }) {
  const critical = alarms.filter(a => a.severity === 'critical' && !a.acked)
  if (critical.length === 0) return null
  return (
    <div role="alert" className="bg-red-600 text-white px-4 py-3 flex items-center gap-3">
      <AlertCircle className="h-5 w-5 flex-shrink-0" />
      <span className="font-medium">위험 알람 {critical.length}건</span>
      <span className="text-sm">{critical[0].message}</span>
      {/* 닫기 버튼 없음 — BR-4 */}
    </div>
  )
}
```

---

## Step 13: EquipmentGrid 컴포넌트

```typescript
// components/mes/dashboard/EquipmentGrid.tsx
const statusConfig = {
  running: { bg: 'bg-green-100', border: 'border-green-300', text: '정상가동' },
  warning: { bg: 'bg-yellow-100', border: 'border-yellow-300', text: '주의' },
  critical: { bg: 'bg-red-100', border: 'border-red-300', text: '위험' },
  offline: { bg: 'bg-gray-100', border: 'border-gray-300', text: '오프라인' },
}

export function EquipmentGrid({ equipment }: { equipment: EquipmentItem[] }) {
  return (
    <div className="grid grid-cols-4 gap-3">
      {equipment.map(eq => {
        const cfg = statusConfig[eq.status]
        return (
          <div key={eq.equipment_id}
            className={cn('rounded-lg p-3 border-2', cfg.bg, cfg.border)}>
            <div className="text-sm font-medium truncate">{eq.equipment_name}</div>
            <div className="text-xs text-gray-500 mt-1">{cfg.text}</div>
            <div className="text-lg font-bold mt-1">{eq.utilization.toFixed(0)}%</div>
          </div>
        )
      })}
    </div>
  )
}
```

---

## Step 14: AlarmFeed 컴포넌트

```typescript
// components/mes/dashboard/AlarmFeed.tsx
export function AlarmFeed({ alarms, onAck }: { alarms: AlarmItem[], onAck: (id: string) => void }) {
  return (
    <div className="space-y-2 max-h-64 overflow-y-auto">
      {alarms.map(alarm => (
        <div key={alarm.id} className={cn(
          'flex items-center gap-3 p-3 rounded-lg border',
          alarm.severity === 'critical' ? 'border-red-200 bg-red-50' :
          alarm.severity === 'warning'  ? 'border-yellow-200 bg-yellow-50' : 'border-gray-200'
        )}>
          <StatusBadge status={alarm.severity} />
          <span className="flex-1 text-sm">{alarm.message}</span>
          {!alarm.acked && (
            <button onClick={() => onAck(alarm.id)}
              className="text-xs px-2 py-1 bg-white border rounded hover:bg-gray-50">
              확인
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
```

---

## Step 15-18: 차트 컴포넌트

```typescript
// ProductionChart — Recharts BarChart
export function ProductionChart({ data }: { data: ProductionChartItem[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data}>
        <XAxis dataKey="process_name" />
        <YAxis />
        <Tooltip />
        <Legend />
        <Bar dataKey="target" fill="#e5e7eb" name="목표" />
        <Bar dataKey="actual" fill="#3b82f6" name="실적" />
        <ReferenceLine y={0} stroke="#000" />
      </BarChart>
    </ResponsiveContainer>
  )
}

// RealtimeGauge — RadialBarChart
export function RealtimeGauge({ value, label }: { value: number, label: string }) {
  return (
    <ResponsiveContainer width="100%" height={120}>
      <RadialBarChart innerRadius="60%" outerRadius="80%"
        data={[{ value, fill: value >= 80 ? '#22c55e' : value >= 60 ? '#f59e0b' : '#ef4444' }]}>
        <RadialBar dataKey="value" background />
        <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle"
          className="text-xl font-bold">{value}%</text>
      </RadialBarChart>
    </ResponsiveContainer>
  )
}

// QualityTrendChart — LineChart
export function QualityTrendChart({ data, threshold }: { data: TrendItem[], threshold: number }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data}>
        <XAxis dataKey="dt" />
        <YAxis />
        <Tooltip />
        <Line dataKey="defect_rate" stroke="#3b82f6" dot={{ fill: '#3b82f6' }} />
        <ReferenceLine y={threshold} stroke="#ef4444" strokeDasharray="4 4" label="기준" />
      </LineChart>
    </ResponsiveContainer>
  )
}
```

---

## Step 19: 메인 대시보드 페이지

```typescript
// app/(dashboard)/page.tsx
'use client'
import { useQuery, useMutation } from '@tanstack/react-query'
import { dashboardApi } from '@/lib/api/endpoints/dashboard'

export default function DashboardPage() {
  const { data: summary } = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: dashboardApi.getSummary,
    refetchInterval: 30_000,
    staleTime: 25_000,
  })
  const { data: equipment } = useQuery({
    queryKey: ['dashboard', 'equipment'],
    queryFn: dashboardApi.getEquipmentStatus,
    refetchInterval: 15_000,
  })
  const { data: alarms } = useQuery({
    queryKey: ['dashboard', 'alarms'],
    queryFn: dashboardApi.getAlarms,
  })
  const ackMutation = useMutation({ mutationFn: dashboardApi.ackAlarm })

  // 기간 필터 상태
  const [period, setPeriod] = useSearchParam<'today'|'week'|'month'>('period', 'today')

  return (
    <div className="space-y-6 p-6">
      <AlertBanner alarms={alarms ?? []} />
      <div className="flex items-center justify-between">
        <PageHeader title="AI 대시보드" />
        <SegmentControl
          options={[{value:'today',label:'오늘'},{value:'week',label:'주'},{value:'month',label:'월'}]}
          value={period} onChange={setPeriod}
        />
      </div>
      {/* 4대 요약 카드 */}
      <div className="grid grid-cols-4 gap-4">
        {summary && ['production','quality','equipment','shipment'].map(v => (
          <KPICard key={v} variant={v as any} {...summary[v]}
            onClick={() => router.push(`/${v}`)} />
        ))}
      </div>
      {/* 차트 영역 */}
      <div className="grid grid-cols-2 gap-4">
        <Card title="공정별 생산량">
          <ProductionChartContainer period={period} />
        </Card>
        <Card title="설비 가동 현황">
          <EquipmentGrid equipment={equipment ?? []} />
        </Card>
        <Card title="불량 트렌드 (7일)">
          <QualityTrendContainer />
        </Card>
        <Card title="출하 일정">
          <ShipmentStatusContainer />
        </Card>
      </div>
      {/* 알람 피드 */}
      <Card title="활성 알람">
        <AlarmFeed alarms={alarms ?? []}
          onAck={(id) => ackMutation.mutate(id)} />
      </Card>
    </div>
  )
}
```

---

## Step 20: 서브페이지

| 라우트 | 파일 | 주요 컴포넌트 |
|--------|------|-------------|
| `/overview` | `overview/page.tsx` | KPICard×4 + 전체 현황 요약 |
| `/production` | `production/page.tsx` | ProductionChart + 공정별 상세 테이블 |
| `/equipment` | `equipment/page.tsx` | EquipmentGrid + RealtimeGauge×8 |
| `/quality` | `quality/page.tsx` | QualityTrendChart + LOT별 불량 테이블 |
| `/shipment` | `shipment/page.tsx` | ShipmentStatus + 납기 리스크 목록 |
| `/alarms` | `alarms/page.tsx` | AlarmFeed 전체 + 이력 테이블 |

---

## 완료 기준 (Gap Analysis 전 자체 점검)

| 항목 | 체크 |
|------|------|
| 4대 KPI 카드 렌더링 (3초 이내) | ☐ |
| critical 배너 닫기 불가 (BR-4) | ☐ |
| 기간 필터 전 카드·차트 동기화 | ☐ |
| EquipmentGrid 8개 설비 표시 | ☐ |
| AlarmFeed ack 처리 + audit 기록 | ☐ |
| 빈 상태 UI (데이터 0건) | ☐ |
| asOf 기준시각 항상 노출 | ☐ |
| TypeScript strict 오류 없음 | ☐ |
