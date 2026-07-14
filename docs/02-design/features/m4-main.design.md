# Design: m4-main (출하물류관리)
> KD Global Tec MES — M4 출하물류관리 구현 설계
> 작성일: 2026-06-07 | Plan 기반

---

## 구현 체크리스트 (15 Steps)

- [ ] Step 1: DB 마이그레이션 — alembic/versions/007_m4_shipments.py
- [ ] Step 2: ORM 모델 — backend/app/models/shipment.py
- [ ] Step 3: Pydantic 스키마 — backend/app/schemas/shipment.py
- [ ] Step 4: 백엔드 라우터 — backend/app/routers/shipment.py (14 EP)
- [ ] Step 5: main.py에 shipment 라우터 등록
- [ ] Step 6: MSW Mock 데이터 — mocks/data/shipment.json
- [ ] Step 7: MSW 핸들러 — mocks/handlers/shipment.ts (14 핸들러)
- [ ] Step 8: 서비스 레이어 — lib/api/endpoints/shipment.ts
- [ ] Step 9: ShipmentForm 컴포넌트
- [ ] Step 10: DeliveryTimeline 컴포넌트
- [ ] Step 11: QualityGateChecklist 컴포넌트
- [ ] Step 12: TrackingStatusCard 컴포넌트
- [ ] Step 13: DeliveryRateGauge 컴포넌트
- [ ] Step 14: 5개 페이지 구현 (plan, performance, quality-gate, tracking, ai-agent)
- [ ] Step 15: MSW browser.ts에 shipmentHandlers 등록

---

## 파일 구조

```
backend/
  alembic/versions/007_m4_shipments.py         # Step 1
  app/
    models/shipment.py                          # Step 2
    schemas/shipment.py                         # Step 3
    routers/shipment.py                         # Step 4 (14 EP)
    main.py                                     # Step 5 (수정)

frontend/src/
  mocks/
    data/shipment.json                          # Step 6
    handlers/shipment.ts                        # Step 7 (신규)
    browser.ts                                  # Step 15 (수정)
  lib/api/endpoints/shipment.ts                # Step 8
  components/mes/shipment/
    ShipmentForm.tsx                            # Step 9
    DeliveryTimeline.tsx                        # Step 10
    QualityGateChecklist.tsx                    # Step 11
    TrackingStatusCard.tsx                      # Step 12
    DeliveryRateGauge.tsx                       # Step 13
  app/(dashboard)/shipment/
    plan/page.tsx                               # Step 14
    performance/page.tsx                        # Step 14
    quality-gate/page.tsx                       # Step 14
    tracking/page.tsx                           # Step 14
    ai-agent/page.tsx                           # Step 14
```

---

## Step 1: DB 마이그레이션 (007_m4_shipments.py)

```python
# shipments 테이블
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("shipment_no",   String(30),  unique=True, nullable=False)   # SHP-YYYYMM-001
Column("order_id",      UUID, ForeignKey("orders.id"), nullable=True)
Column("customer_id",   UUID, ForeignKey("customers.id"), nullable=False)
Column("customer_name", String(100), nullable=False)               # 비정규화 — 조회 성능
Column("planned_date",  Date,    nullable=False)
Column("actual_date",   Date,    nullable=True)
Column("status",        String(30),  default="planned")
# planned / quality_pending / quality_pass / dispatched / in_transit / delivered / cancelled
Column("carrier",       String(100), nullable=True)
Column("tracking_no",   String(100), nullable=True)
Column("destination",   String(300), nullable=False)
Column("note",          Text,    nullable=True)
Column("created_at",    TIMESTAMP(timezone=True), server_default="NOW()")
Column("updated_at",    TIMESTAMP(timezone=True), server_default="NOW()", onupdate="NOW()")

# shipment_items 테이블
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("shipment_id",   UUID, ForeignKey("shipments.id", ondelete="CASCADE"), nullable=False)
Column("product_id",    UUID, ForeignKey("products.id"), nullable=True)
Column("lot_id",        String(30), nullable=True)                 # M2 LOT 연계 (LOT-YYYYMM-XXX)
Column("item_name",     String(200), nullable=False)
Column("quantity",      Float,   nullable=False)
Column("unit",          String(20),  default="ea")
Column("weight_kg",     Float,   nullable=True)
Column("note",          Text,    nullable=True)

# quality_checks 테이블
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("shipment_id",   UUID, ForeignKey("shipments.id", ondelete="CASCADE"), nullable=False)
Column("check_type",    String(50),  nullable=False)
# appearance(외관) / dimension(치수) / pressure(기밀) / coating(도장) / document(서류)
Column("item_name",     String(200), nullable=False)
Column("standard",      String(300), nullable=True)                # 합격 기준 설명
Column("result",        String(20),  default="pending")            # pending / pass / fail
Column("inspector_id",  UUID, ForeignKey("users.id"), nullable=True)
Column("checked_at",    TIMESTAMP(timezone=True), nullable=True)
Column("note",          Text,    nullable=True)
```

**MongoDB 컬렉션: shipment_tracking**
```json
{
  "shipment_id": "shp-001",
  "events": [
    {
      "stage": "dispatched",
      "label": "출고 완료",
      "location": "경동글로벌텍 공장",
      "occurred_at": "2026-06-02T09:00:00Z",
      "note": "화물차량 5톤 상차 완료"
    }
  ],
  "current_location": "경부고속도로 북부",
  "estimated_arrival": "2026-06-03T14:00:00Z",
  "updated_at": "2026-06-02T12:30:00Z"
}
```

**MongoDB 컬렉션: delivery_performance**
```json
{
  "period": "2026-06",
  "customer_id": null,
  "total_count": 12,
  "on_time_count": 11,
  "on_time_rate": 91.7,
  "avg_delay_days": 0.3,
  "target_rate": 95.0,
  "computed_at": "2026-06-07T00:00:00Z"
}
```

**시드 데이터**:
- shipments 5건 (delivered 2건 / in_transit 1건 / quality_pending 1건 / planned 1건)
- shipment_items 각 2~3품목
- quality_checks: quality_pending 건에 5개 기본 항목 (pass 3 / pending 2)
- customers 3건 시드 (한국화학 / 대한기계 / 서울산업)

---

## Step 2: ORM 모델 (models/shipment.py)

```python
class Shipment(Base):
    __tablename__ = "shipments"
    id / shipment_no / order_id / customer_id / customer_name
    planned_date / actual_date / status
    carrier / tracking_no / destination / note
    created_at / updated_at
    items:          Mapped[list["ShipmentItem"]]  = relationship(cascade="all, delete-orphan")
    quality_checks: Mapped[list["QualityCheck"]]  = relationship(cascade="all, delete-orphan")

    @property
    def is_on_time(self) -> Optional[bool]:
        if self.actual_date is None:
            return None
        return self.actual_date <= self.planned_date

    @property
    def item_count(self) -> int:
        return len(self.items)

class ShipmentItem(Base):
    __tablename__ = "shipment_items"
    id / shipment_id / product_id / lot_id
    item_name / quantity / unit / weight_kg / note
    shipment: Mapped["Shipment"] = relationship(back_populates="items")

class QualityCheck(Base):
    __tablename__ = "quality_checks"
    id / shipment_id / check_type / item_name / standard
    result / inspector_id / checked_at / note
    shipment: Mapped["Shipment"] = relationship(back_populates="quality_checks")
```

---

## Step 3: Pydantic 스키마 (schemas/shipment.py)

```python
# --- 출하 계획 ---
class ShipmentItemCreate(BaseModel):
    product_id: Optional[str] = None
    lot_id: Optional[str] = None         # M2 LOT 연계
    item_name: str
    quantity: float
    unit: str = "ea"
    weight_kg: Optional[float] = None
    note: Optional[str] = None

class ShipmentCreate(BaseModel):
    order_id: Optional[str] = None
    customer_id: str
    planned_date: date
    destination: str
    carrier: Optional[str] = None
    note: Optional[str] = None
    items: list[ShipmentItemCreate] = []

class ShipmentUpdate(BaseModel):
    planned_date: Optional[date] = None
    destination: Optional[str] = None
    carrier: Optional[str] = None
    tracking_no: Optional[str] = None
    note: Optional[str] = None

class ShipmentItemOut(BaseModel):
    id: str
    shipment_id: str
    lot_id: Optional[str]
    item_name: str
    quantity: float
    unit: str
    weight_kg: Optional[float]
    note: Optional[str]

class ShipmentOut(BaseModel):
    id: str
    shipment_no: str                     # SHP-YYYYMM-001
    customer_name: str
    planned_date: str
    actual_date: Optional[str]
    status: str                          # planned/.../delivered/cancelled
    carrier: Optional[str]
    tracking_no: Optional[str]
    destination: str
    item_count: int
    is_on_time: Optional[bool]           # actual_date <= planned_date
    items: list[ShipmentItemOut] = []
    created_at: str
    updated_at: str

class ShipmentListOut(BaseModel):
    items: list[ShipmentOut]
    total: int
    page: int
    page_size: int

# --- 품질 게이트 ---
class QualityCheckItemInput(BaseModel):
    check_id: str
    result: Literal["pass", "fail"]
    note: Optional[str] = None

class QualityCheckSubmit(BaseModel):
    checks: list[QualityCheckItemInput]

class QualityCheckOut(BaseModel):
    id: str
    check_type: str                      # appearance/dimension/pressure/coating/document
    item_name: str
    standard: Optional[str]
    result: str                          # pending / pass / fail
    inspector_name: Optional[str]
    checked_at: Optional[str]
    note: Optional[str]

class QualityGateOut(BaseModel):
    shipment_id: str
    checks: list[QualityCheckOut]
    gate_passed: bool                    # 전 항목 pass 여부
    pending_count: int
    fail_count: int

# --- 배송 추적 ---
class TrackingEventOut(BaseModel):
    stage: str                           # dispatched/picked_up/in_transit/arrived/delivered
    label: str
    location: Optional[str]
    occurred_at: str
    note: Optional[str]

class TrackingOut(BaseModel):
    shipment_id: str
    events: list[TrackingEventOut]
    current_location: Optional[str]
    estimated_arrival: Optional[str]
    updated_at: str

# --- 납기 실적 ---
class DeliveryPerformanceOut(BaseModel):
    period: str                          # "2026-06" 형식
    total_count: int
    on_time_count: int
    on_time_rate: float                  # %
    avg_delay_days: float
    target_rate: float = 95.0

class CustomerDelayOut(BaseModel):
    customer_name: str
    total_count: int
    delay_count: int
    avg_delay_days: float

class PerformanceSummaryOut(BaseModel):
    monthly: list[DeliveryPerformanceOut]
    by_customer: list[CustomerDelayOut]

# --- 출하 현황 요약 ---
class ShipmentSummaryOut(BaseModel):
    today_planned: int                   # 오늘 출하 예정
    delayed: int                         # 지연 건수
    completed_this_month: int            # 이번 달 완료
    on_time_rate: float                  # 이번 달 납기 준수율

# --- AI Chat ---
class AiChatRequest(BaseModel):
    message: str
    shipment_id: Optional[str] = None
    session_id: Optional[str] = None

class AiChatResponse(BaseModel):
    answer: str
    sources: list[str] = []
    session_id: str
```

---

## Step 4: 백엔드 라우터 (routers/shipment.py, 14 엔드포인트)

```
GET  /api/v1/shipments/summary
  Response: ShipmentSummaryOut
  Logic: 오늘 planned_date 건수, actual_date > planned_date 건수, 이번달 완료, 준수율 계산
  Note: /shipments/{id} 충돌 방지 — summary/performance 고정 경로를 라우터 파일 맨 위에 등록

GET  /api/v1/shipments/performance
  Query: period (3m | 6m | 12m, 기본 3m)
  Response: PerformanceSummaryOut
  Logic: MongoDB delivery_performance 컬렉션 기간 범위 조회
         캐시 미스 시 shipments 테이블에서 기간별 집계 후 MongoDB 저장 (upsert)

GET  /api/v1/shipments
  Query: page, page_size, status, customer_name, date_from, date_to
  Response: ShipmentListOut

POST /api/v1/shipments
  Body:  ShipmentCreate
  Response: ShipmentOut (HTTP 201)
  Logic:
    1. shipment_no 자동 부여 — 당월 MAX SEQ 조회 후 +1: SHP-YYYYMM-{SEQ:03d}
    2. items 함께 저장
    3. quality_checks 5개 기본 항목 자동 INSERT (DEFAULT_QUALITY_CHECKS)
    4. status 초기값 = "planned"

GET  /api/v1/shipments/{id}
  Response: ShipmentOut (items 포함)

PUT  /api/v1/shipments/{id}
  Body:  ShipmentUpdate
  Response: ShipmentOut
  Logic: status in [dispatched, in_transit, delivered] 이면 수정 불가 → HTTP 403

GET  /api/v1/shipments/{id}/items
  Response: list[ShipmentItemOut]

POST /api/v1/shipments/{id}/items
  Body:  ShipmentItemCreate
  Response: ShipmentItemOut (HTTP 201)
  Logic: status in [dispatched, in_transit, delivered] 이면 → HTTP 403

GET  /api/v1/shipments/{id}/quality-check
  Response: QualityGateOut
  Logic: quality_checks 목록 + gate_passed(전 항목 result=pass) 계산

POST /api/v1/shipments/{id}/quality-check
  Body:  QualityCheckSubmit
  Response: QualityGateOut
  Logic:
    - 각 check_id별 result 업데이트 + inspector_id=현재사용자 + checked_at=NOW()
    - 전 항목 pass 완료 시 shipment.status → "quality_pass" 자동 전환

POST /api/v1/shipments/{id}/dispatch
  Response: ShipmentOut (status=dispatched)
  Logic:
    - quality_checks에 result=pending|fail 존재 시 HTTP 422 (R-M4-11)
    - status: quality_pass → dispatched
    - MongoDB shipment_tracking에 "dispatched" 이벤트 append

POST /api/v1/shipments/{id}/complete
  Response: ShipmentOut (status=delivered)
  Logic:
    - status=in_transit → delivered
    - actual_date = today
    - MongoDB tracking에 "delivered" 이벤트 append
    - MongoDB delivery_performance 해당 월 집계 upsert

GET  /api/v1/shipments/{id}/tracking
  Response: TrackingOut
  Logic: MongoDB shipment_tracking 컬렉션 조회

POST /api/v1/shipments/ai-chat
  Body:  AiChatRequest
  Response: AiChatResponse
  Logic: Mock RAG 응답 (context=shipment)
         shipment_id 전달 시 해당 건 납기 위험도 분석 포함
```

**품질 게이트 기본 항목 자동 생성 상수**:
```python
DEFAULT_QUALITY_CHECKS = [
    {"check_type": "appearance", "item_name": "외관 검사",  "standard": "스크래치·변형·도장 불량 없음"},
    {"check_type": "dimension",  "item_name": "치수 검사",  "standard": "도면 공차 ±0.5mm 이내"},
    {"check_type": "pressure",   "item_name": "기밀 시험",  "standard": "0.6MPa 30분 압력 유지"},
    {"check_type": "coating",    "item_name": "도장 검사",  "standard": "도막 두께 80μm 이상"},
    {"check_type": "document",   "item_name": "서류 확인",  "standard": "성적서·검사표·납품서 구비"},
]
```

---

## Step 5: main.py 라우터 등록

```python
# backend/app/main.py 에 아래 2줄 추가 (통합 단계에서 실제 수정)
from app.routers import shipment

app.include_router(shipment.router, prefix="/api/v1/shipments", tags=["shipments"])
```

---

## Step 6: MSW Mock 데이터 (mocks/data/shipment.json)

```json
{
  "shipments": [
    {
      "id": "shp-001",
      "shipment_no": "SHP-202606-001",
      "customer_name": "(주)한국화학",
      "planned_date": "2026-06-02",
      "actual_date": "2026-06-02",
      "status": "delivered",
      "carrier": "한진택배",
      "tracking_no": "HJ-2026060201234",
      "destination": "경기도 화성시 공장동 123",
      "item_count": 3,
      "is_on_time": true,
      "created_at": "2026-06-01T09:00:00Z",
      "updated_at": "2026-06-02T17:00:00Z",
      "items": [
        { "id": "item-001", "shipment_id": "shp-001", "lot_id": "LOT-202605-STL-001", "item_name": "반응기 본체 R-2026-001", "quantity": 1, "unit": "식", "weight_kg": 2800, "note": null },
        { "id": "item-002", "shipment_id": "shp-001", "lot_id": null, "item_name": "플랜지 SET", "quantity": 8, "unit": "개", "weight_kg": 120, "note": null },
        { "id": "item-003", "shipment_id": "shp-001", "lot_id": null, "item_name": "볼트·너트 SET", "quantity": 1, "unit": "식", "weight_kg": 15, "note": null }
      ]
    },
    {
      "id": "shp-002",
      "shipment_no": "SHP-202606-002",
      "customer_name": "(주)대한기계",
      "planned_date": "2026-06-05",
      "actual_date": "2026-06-07",
      "status": "delivered",
      "carrier": "CJ대한통운",
      "tracking_no": "CJ-2026060598765",
      "destination": "인천광역시 남동구 산업단지",
      "item_count": 2,
      "is_on_time": false,
      "created_at": "2026-06-03T10:00:00Z",
      "updated_at": "2026-06-07T14:00:00Z",
      "items": [
        { "id": "item-004", "shipment_id": "shp-002", "lot_id": "LOT-202605-STL-002", "item_name": "교반기 임펠러 A-2026-005", "quantity": 1, "unit": "식", "weight_kg": 450, "note": null },
        { "id": "item-005", "shipment_id": "shp-002", "lot_id": null, "item_name": "샤프트 어셈블리", "quantity": 1, "unit": "식", "weight_kg": 80, "note": null }
      ]
    },
    {
      "id": "shp-003",
      "shipment_no": "SHP-202606-003",
      "customer_name": "(주)한국화학",
      "planned_date": "2026-06-08",
      "actual_date": null,
      "status": "in_transit",
      "carrier": "한진택배",
      "tracking_no": "HJ-2026060834567",
      "destination": "경기도 화성시 공장동 123",
      "item_count": 1,
      "is_on_time": null,
      "created_at": "2026-06-05T11:00:00Z",
      "updated_at": "2026-06-07T09:00:00Z",
      "items": [
        { "id": "item-006", "shipment_id": "shp-003", "lot_id": "LOT-202606-STL-001", "item_name": "열교환기 HE-2026-003", "quantity": 1, "unit": "식", "weight_kg": 1200, "note": "정밀 부품 주의" }
      ]
    },
    {
      "id": "shp-004",
      "shipment_no": "SHP-202606-004",
      "customer_name": "(주)서울산업",
      "planned_date": "2026-06-10",
      "actual_date": null,
      "status": "quality_pending",
      "carrier": null,
      "tracking_no": null,
      "destination": "서울특별시 금천구 가산디지털단지",
      "item_count": 2,
      "is_on_time": null,
      "created_at": "2026-06-06T14:00:00Z",
      "updated_at": "2026-06-06T14:00:00Z",
      "items": [
        { "id": "item-007", "shipment_id": "shp-004", "lot_id": "LOT-202606-STL-002", "item_name": "건조기 드럼 D-2026-002", "quantity": 1, "unit": "식", "weight_kg": 980, "note": null },
        { "id": "item-008", "shipment_id": "shp-004", "lot_id": null, "item_name": "구동 모터 어셈블리", "quantity": 1, "unit": "식", "weight_kg": 75, "note": null }
      ]
    },
    {
      "id": "shp-005",
      "shipment_no": "SHP-202606-005",
      "customer_name": "(주)대한기계",
      "planned_date": "2026-06-15",
      "actual_date": null,
      "status": "planned",
      "carrier": null,
      "tracking_no": null,
      "destination": "인천광역시 남동구 산업단지",
      "item_count": 0,
      "is_on_time": null,
      "created_at": "2026-06-07T08:00:00Z",
      "updated_at": "2026-06-07T08:00:00Z",
      "items": []
    }
  ],
  "qualityChecks": {
    "shp-004": [
      { "id": "qc-001", "check_type": "appearance", "item_name": "외관 검사", "standard": "스크래치·변형·도장 불량 없음", "result": "pass",    "inspector_name": "김검사", "checked_at": "2026-06-06T15:00:00Z", "note": null },
      { "id": "qc-002", "check_type": "dimension",  "item_name": "치수 검사", "standard": "도면 공차 ±0.5mm 이내",       "result": "pass",    "inspector_name": "김검사", "checked_at": "2026-06-06T15:10:00Z", "note": null },
      { "id": "qc-003", "check_type": "pressure",   "item_name": "기밀 시험", "standard": "0.6MPa 30분 압력 유지",       "result": "pass",    "inspector_name": "김검사", "checked_at": "2026-06-06T15:30:00Z", "note": null },
      { "id": "qc-004", "check_type": "coating",    "item_name": "도장 검사", "standard": "도막 두께 80μm 이상",         "result": "pending", "inspector_name": null,     "checked_at": null,                   "note": null },
      { "id": "qc-005", "check_type": "document",   "item_name": "서류 확인", "standard": "성적서·검사표·납품서 구비",    "result": "pending", "inspector_name": null,     "checked_at": null,                   "note": null }
    ]
  },
  "tracking": {
    "shp-001": {
      "shipment_id": "shp-001",
      "events": [
        { "stage": "dispatched", "label": "출고 완료",   "location": "경동글로벌텍 공장",    "occurred_at": "2026-06-02T08:00:00Z", "note": "화물차량 5톤 상차 완료" },
        { "stage": "picked_up",  "label": "픽업 완료",   "location": "수원 집하장",          "occurred_at": "2026-06-02T10:00:00Z", "note": null },
        { "stage": "in_transit", "label": "운송 중",     "location": "경부고속도로 천안",    "occurred_at": "2026-06-02T12:00:00Z", "note": null },
        { "stage": "arrived",    "label": "도착지 도착", "location": "화성 배송센터",        "occurred_at": "2026-06-02T15:00:00Z", "note": null },
        { "stage": "delivered",  "label": "인도 완료",   "location": "경기도 화성시 공장동", "occurred_at": "2026-06-02T17:00:00Z", "note": "담당자 이수령 확인" }
      ],
      "current_location": "경기도 화성시 공장동 123",
      "estimated_arrival": null,
      "updated_at": "2026-06-02T17:00:00Z"
    },
    "shp-003": {
      "shipment_id": "shp-003",
      "events": [
        { "stage": "dispatched", "label": "출고 완료", "location": "경동글로벌텍 공장",     "occurred_at": "2026-06-07T08:00:00Z", "note": null },
        { "stage": "picked_up",  "label": "픽업 완료", "location": "수원 집하장",           "occurred_at": "2026-06-07T09:30:00Z", "note": null },
        { "stage": "in_transit", "label": "운송 중",   "location": "서해안고속도로 서평택", "occurred_at": "2026-06-07T11:00:00Z", "note": "정밀부품 완충 포장 확인" }
      ],
      "current_location": "서해안고속도로 서평택IC 부근",
      "estimated_arrival": "2026-06-08T10:00:00Z",
      "updated_at": "2026-06-07T11:30:00Z"
    }
  },
  "performance": [
    { "period": "2026-01", "total_count": 8,  "on_time_count": 8,  "on_time_rate": 100.0, "avg_delay_days": 0.0, "target_rate": 95.0 },
    { "period": "2026-02", "total_count": 10, "on_time_count": 9,  "on_time_rate": 90.0,  "avg_delay_days": 1.2, "target_rate": 95.0 },
    { "period": "2026-03", "total_count": 12, "on_time_count": 11, "on_time_rate": 91.7,  "avg_delay_days": 0.8, "target_rate": 95.0 },
    { "period": "2026-04", "total_count": 9,  "on_time_count": 9,  "on_time_rate": 100.0, "avg_delay_days": 0.0, "target_rate": 95.0 },
    { "period": "2026-05", "total_count": 11, "on_time_count": 10, "on_time_rate": 90.9,  "avg_delay_days": 1.5, "target_rate": 95.0 },
    { "period": "2026-06", "total_count": 2,  "on_time_count": 1,  "on_time_rate": 50.0,  "avg_delay_days": 2.0, "target_rate": 95.0 }
  ],
  "summary": {
    "today_planned": 1,
    "delayed": 1,
    "completed_this_month": 2,
    "on_time_rate": 50.0
  },
  "customerDelay": [
    { "customer_name": "(주)한국화학", "total_count": 8, "delay_count": 0, "avg_delay_days": 0.0 },
    { "customer_name": "(주)대한기계", "total_count": 6, "delay_count": 2, "avg_delay_days": 1.8 },
    { "customer_name": "(주)서울산업", "total_count": 4, "delay_count": 1, "avg_delay_days": 0.5 }
  ]
}
```

---

## Step 7: MSW 핸들러 (mocks/handlers/shipment.ts)

```typescript
import { http, HttpResponse } from 'msw'
import data from '../data/shipment.json'

const BASE = 'http://localhost:8000/api/v1'

export const shipmentHandlers = [

  // 고정 경로 먼저 — /{id} 충돌 방지
  http.get(`${BASE}/shipments/summary`, () => {
    return HttpResponse.json(data.summary)
  }),

  http.get(`${BASE}/shipments/performance`, ({ request }) => {
    const url = new URL(request.url)
    const period = url.searchParams.get('period') ?? '3m'
    const months = period === '12m' ? 12 : period === '6m' ? 6 : 3
    const monthly = data.performance.slice(-months)
    return HttpResponse.json({ monthly, by_customer: data.customerDelay })
  }),

  http.get(`${BASE}/shipments`, ({ request }) => {
    const url = new URL(request.url)
    const status   = url.searchParams.get('status')
    const customer = url.searchParams.get('customer_name')
    let items = [...data.shipments]
    if (status)   items = items.filter(s => s.status === status)
    if (customer) items = items.filter(s => s.customer_name.includes(customer))
    const page     = parseInt(url.searchParams.get('page') ?? '1')
    const pageSize = parseInt(url.searchParams.get('page_size') ?? '20')
    const paged    = items.slice((page - 1) * pageSize, page * pageSize)
    return HttpResponse.json({ items: paged, total: items.length, page, page_size: pageSize })
  }),

  http.post(`${BASE}/shipments`, async ({ request }) => {
    const body = await request.json() as any
    const now  = new Date().toISOString()
    const seq  = String(data.shipments.length + 1).padStart(3, '0')
    const ym   = now.slice(0, 7).replace('-', '')
    return HttpResponse.json({
      id: `shp-${Date.now()}`,
      shipment_no: `SHP-${ym}-${seq}`,
      customer_name: body.customer_name ?? '고객사',
      planned_date: body.planned_date,
      actual_date: null,
      status: 'planned',
      carrier: body.carrier ?? null,
      tracking_no: null,
      destination: body.destination,
      item_count: (body.items ?? []).length,
      is_on_time: null,
      items: (body.items ?? []).map((item: any, i: number) => ({
        id: `item-new-${i}`, shipment_id: `shp-${Date.now()}`, ...item,
      })),
      created_at: now,
      updated_at: now,
    }, { status: 201 })
  }),

  http.get(`${BASE}/shipments/:id`, ({ params }) => {
    const s = data.shipments.find(s => s.id === params.id)
    return s ? HttpResponse.json(s) : new HttpResponse(null, { status: 404 })
  }),

  http.put(`${BASE}/shipments/:id`, async ({ params, request }) => {
    const s = data.shipments.find(s => s.id === params.id)
    if (!s) return new HttpResponse(null, { status: 404 })
    if (['dispatched', 'in_transit', 'delivered'].includes(s.status)) {
      return HttpResponse.json({ detail: '출하 진행 중인 건은 수정할 수 없습니다' }, { status: 403 })
    }
    const body = await request.json() as any
    return HttpResponse.json({ ...s, ...body, updated_at: new Date().toISOString() })
  }),

  http.get(`${BASE}/shipments/:id/items`, ({ params }) => {
    const s = data.shipments.find(s => s.id === params.id)
    return s ? HttpResponse.json(s.items) : new HttpResponse(null, { status: 404 })
  }),

  http.post(`${BASE}/shipments/:id/items`, async ({ params, request }) => {
    const s = data.shipments.find(s => s.id === params.id)
    if (!s) return new HttpResponse(null, { status: 404 })
    if (['dispatched', 'in_transit', 'delivered'].includes(s.status)) {
      return HttpResponse.json({ detail: '출하 진행 중인 건에는 품목을 추가할 수 없습니다' }, { status: 403 })
    }
    const body = await request.json() as any
    return HttpResponse.json({ id: `item-${Date.now()}`, shipment_id: params.id, ...body }, { status: 201 })
  }),

  http.get(`${BASE}/shipments/:id/quality-check`, ({ params }) => {
    const checks = (data.qualityChecks as any)[params.id as string] ?? []
    const pendingCount = checks.filter((c: any) => c.result === 'pending').length
    const failCount    = checks.filter((c: any) => c.result === 'fail').length
    return HttpResponse.json({
      shipment_id: params.id,
      checks,
      gate_passed: pendingCount === 0 && failCount === 0,
      pending_count: pendingCount,
      fail_count: failCount,
    })
  }),

  http.post(`${BASE}/shipments/:id/quality-check`, async ({ params, request }) => {
    const body    = await request.json() as any
    const checks  = (data.qualityChecks as any)[params.id as string] ?? []
    const updated = checks.map((c: any) => {
      const input = (body.checks ?? []).find((i: any) => i.check_id === c.id)
      if (!input) return c
      return { ...c, result: input.result, note: input.note ?? c.note, checked_at: new Date().toISOString(), inspector_name: '현재사용자' }
    })
    const pendingCount = updated.filter((c: any) => c.result === 'pending').length
    const failCount    = updated.filter((c: any) => c.result === 'fail').length
    return HttpResponse.json({
      shipment_id: params.id,
      checks: updated,
      gate_passed: pendingCount === 0 && failCount === 0,
      pending_count: pendingCount,
      fail_count: failCount,
    })
  }),

  // 품질 게이트 검증 포함
  http.post(`${BASE}/shipments/:id/dispatch`, ({ params }) => {
    const s      = data.shipments.find(s => s.id === params.id)
    if (!s) return new HttpResponse(null, { status: 404 })
    const checks = (data.qualityChecks as any)[params.id as string] ?? []
    const blocked = checks.some((c: any) => c.result === 'pending' || c.result === 'fail')
    if (blocked) {
      return HttpResponse.json(
        { detail: '미완료 또는 불합격 품질 검사 항목이 있습니다. 출하를 진행할 수 없습니다.' },
        { status: 422 }
      )
    }
    return HttpResponse.json({ ...s, status: 'dispatched', updated_at: new Date().toISOString() })
  }),

  http.post(`${BASE}/shipments/:id/complete`, ({ params }) => {
    const s = data.shipments.find(s => s.id === params.id)
    if (!s) return new HttpResponse(null, { status: 404 })
    const today = new Date().toISOString().slice(0, 10)
    return HttpResponse.json({
      ...s,
      status: 'delivered',
      actual_date: today,
      is_on_time: today <= s.planned_date,
      updated_at: new Date().toISOString(),
    })
  }),

  http.get(`${BASE}/shipments/:id/tracking`, ({ params }) => {
    const tracking = (data.tracking as any)[params.id as string]
    if (tracking) return HttpResponse.json(tracking)
    return HttpResponse.json({
      shipment_id: params.id,
      events: [],
      current_location: null,
      estimated_arrival: null,
      updated_at: new Date().toISOString(),
    })
  }),

  http.post(`${BASE}/shipments/ai-chat`, async ({ request }) => {
    const body = await request.json() as any
    const replies: Record<string, string> = {
      '납기': '이번 달 납기 지연 위험 건은 SHP-202606-003 (열교환기, 6/8 예정) 1건입니다. 현재 운송 중이며 예정대로 도착 예상입니다.',
      '운송사': '최근 3개월 납기 준수율 기준으로 한진택배(100%)가 가장 우수합니다. CJ대한통운은 평균 1.8일 지연이 발생했습니다.',
      '지연': '이번 달 지연 발생 건: SHP-202606-002 (대한기계, 2일 지연). 원인: 생산 완료 지연으로 출하 예정일 초과.',
      '출하': '오늘 출하 예정 건: SHP-202606-004 (서울산업, 건조기). 현재 품질검사 2항목 미완료 상태입니다.',
    }
    const question = body.message ?? ''
    const key    = Object.keys(replies).find(k => question.includes(k))
    const answer = key ? replies[key] : '출하물류 관련 질문에 답변드립니다. 납기·운송사·지연·출하 현황 등을 질문해 주세요.'
    return HttpResponse.json({
      answer,
      sources: ['shipment_records', 'delivery_performance'],
      session_id: body.session_id ?? `session-${Date.now()}`,
    })
  }),
]
```

---

## Step 8: 서비스 레이어 (lib/api/endpoints/shipment.ts)

```typescript
import { apiClient } from '../client'

export const shipmentApi = {
  // 목록 / 요약
  list: (params?: {
    page?: number; page_size?: number;
    status?: string; customer_name?: string; date_from?: string; date_to?: string
  }) => apiClient.get('/shipments', { params }),

  getSummary:     ()                          => apiClient.get('/shipments/summary'),
  getPerformance: (period?: '3m'|'6m'|'12m') =>
    apiClient.get('/shipments/performance', { params: { period } }),

  // CRUD
  create: (body: {
    customer_id: string; planned_date: string; destination: string;
    carrier?: string; note?: string; items?: object[]
  }) => apiClient.post('/shipments', body),

  get:    (id: string)              => apiClient.get(`/shipments/${id}`),
  update: (id: string, body: object) => apiClient.put(`/shipments/${id}`, body),

  // 품목
  listItems: (id: string)              => apiClient.get(`/shipments/${id}/items`),
  addItem:   (id: string, body: object) => apiClient.post(`/shipments/${id}/items`, body),

  // 상태 전환
  dispatch: (id: string) => apiClient.post(`/shipments/${id}/dispatch`),
  complete: (id: string) => apiClient.post(`/shipments/${id}/complete`),

  // 품질 게이트
  getQuality:    (id: string) => apiClient.get(`/shipments/${id}/quality-check`),
  submitQuality: (id: string, body: {
    checks: { check_id: string; result: 'pass'|'fail'; note?: string }[]
  }) => apiClient.post(`/shipments/${id}/quality-check`, body),

  // 배송 추적
  getTracking: (id: string) => apiClient.get(`/shipments/${id}/tracking`),

  // AI Chat
  aiChat: (body: { message: string; shipment_id?: string; session_id?: string }) =>
    apiClient.post('/shipments/ai-chat', body),
}
```

---

## Step 9: ShipmentForm 컴포넌트

```tsx
// 경로: components/mes/shipment/ShipmentForm.tsx

interface ShipmentFormProps {
  open: boolean
  initialData?: Partial<ShipmentOut>   // 수정 모드 초기값
  onClose: () => void
  onSave:  (data: ShipmentCreate) => void
}

// MESModal 컴포넌트 래핑
// 섹션 1 — 기본 정보:
//   - 고객사 Select (customers 목록에서 로드, 필수)
//   - 계획 출하일 DatePicker (오늘 이후 날짜만 선택 가능, 필수)
//   - 배송지 Textarea (필수)
//   - 운송사 Select (한진택배 / CJ대한통운 / 로젠 / 직송, optional)
//   - 비고 Textarea (optional)
//
// 섹션 2 — 출하 품목 (동적 추가):
//   [+ 품목 추가] 버튼 → 빈 품목 행 append
//   각 행:
//     품목명 Input (필수) | LOT번호 Input (optional) |
//     수량 NumberInput | 단위 Select (식/개/kg/ea) |
//     중량(kg) NumberInput (optional) | [삭제 X] 버튼
//   최소 1개 품목 미충족 시 저장 버튼 비활성
//
// 저장 검증:
//   - 고객사·계획출하일·배송지 필수
//   - items 배열 최소 1개 (품목명·수량 필수)
//
// 저장:
//   신규: shipmentApi.create(body) → HTTP 201 → shipment_no 토스트 표시
//   수정: shipmentApi.update(id, body)
```

---

## Step 10: DeliveryTimeline 컴포넌트

```tsx
// 경로: components/mes/shipment/DeliveryTimeline.tsx

type DeliveryStage = 'dispatched' | 'picked_up' | 'in_transit' | 'arrived' | 'delivered'

interface DeliveryTimelineProps {
  events: TrackingEventOut[]
  currentStatus: string        // shipment.status
  estimatedArrival?: string | null
}

// 5단계 정의:
const STAGES: { id: DeliveryStage; label: string }[] = [
  { id: 'dispatched', label: '출고 완료'   },
  { id: 'picked_up',  label: '픽업 완료'   },
  { id: 'in_transit', label: '운송 중'     },
  { id: 'arrived',    label: '도착지 도착' },
  { id: 'delivered',  label: '인도 완료'   },
]

// 수직 타임라인 렌더링:
//   완료 단계 (events에 해당 stage 존재):
//     filled green circle + 실선 연결 + 발생일시·위치·비고 텍스트
//   현재 진행 단계:
//     animated pulse circle (blue) + "현재 위치: {event.location}"
//   미완료 단계:
//     empty gray circle + 점선 연결
//
// estimatedArrival 배지 (in_transit 단계 우측):
//   "예상 도착: {estimatedArrival 날짜}" 표시
//   today > estimatedArrival → 빨간 배지 "지연 예상"
//
// 참조: M2 LotTimeline 동일 패턴, 단계 수 4→5 확장
```

---

## Step 11: QualityGateChecklist 컴포넌트

```tsx
// 경로: components/mes/shipment/QualityGateChecklist.tsx

interface QualityGateChecklistProps {
  gate: QualityGateOut
  onSubmit: (checks: { check_id: string; result: 'pass'|'fail'; note?: string }[]) => void
  readOnly?: boolean    // dispatched 이상이면 true
  loading?: boolean
}

// 렌더링:
// <Card title="출하 전 품질 검사">
//   {gate.fail_count > 0 &&
//     <AlertBanner type="error" message={`${gate.fail_count}개 항목 불합격 — 출하 차단 (R-M4-13)`} />}
//   {gate.pending_count > 0 && gate.fail_count === 0 &&
//     <AlertBanner type="warning" message={`${gate.pending_count}개 항목 미검사 — 출하 불가 (R-M4-11)`} />}
//
//   <table>
//     헤더: 구분 | 항목명 | 합격기준 | 결과 | 검사자 | 검사일시 | 비고
//     각 행:
//       구분: check_type 배지
//         appearance→blue / dimension→purple / pressure→orange / coating→teal / document→gray
//       결과(readOnly=false): pass/fail 라디오 버튼
//       결과(readOnly=true):  pass→녹색 배지 / fail→빨간 배지 / pending→회색 배지
//       행 배경:
//         result=pass    → bg-green-50
//         result=fail    → bg-red-50
//         result=pending → bg-white
//
//   <footer>
//     게이트 상태 배지:
//       gate_passed=true  → 녹색 "게이트 통과" 배지
//       gate_passed=false → 회색 "검사 진행 중 {통과수}/{전체수}" 배지
//     [일괄 저장] 버튼 (readOnly=false, 변경사항 있을 때 활성)
```

---

## Step 12: TrackingStatusCard 컴포넌트

```tsx
// 경로: components/mes/shipment/TrackingStatusCard.tsx

interface TrackingStatusCardProps {
  shipment: ShipmentOut
  tracking?: TrackingOut | null
  onClick?: () => void
}

// Card 컴포넌트 래핑 (clickable)
//
// <Header>
//   [출하번호 bold] [StatusBadge(status)] 우측 정렬
//   고객사명 | 배송지 (1줄 truncate ellipsis)
//
// <Body>
//   현재 위치: {tracking?.current_location ?? '위치 정보 없음'} (회색 italic)
//   운송사:    {shipment.carrier ?? '미지정'}
//   송장번호:  {shipment.tracking_no ?? '-'}
//
// <Footer>
//   계획 출하일: {shipment.planned_date}
//   예상 도착:   {tracking?.estimated_arrival ?? '-'}
//   {isDelayed && <Badge variant="red">지연 예상</Badge>}
//
// isDelayed 계산:
//   tracking?.estimated_arrival 존재 &&
//   new Date(tracking.estimated_arrival) > new Date(shipment.planned_date)
//
// 지연 예상 건: Card 테두리 border-red-300 강조
```

---

## Step 13: DeliveryRateGauge 컴포넌트

```tsx
// 경로: components/mes/shipment/DeliveryRateGauge.tsx

interface DeliveryRateGaugeProps {
  rate: number       // 현재 납기 준수율 0~100
  target: number     // 목표 준수율 (기본 95.0)
  period: string     // 표시용 기간 레이블 ("2026년 6월")
  totalCount: number
  onTimeCount: number
}

// SVG 반원형 게이지 (viewBox="0 0 200 110"):
//   배경 arc: 회색 반원 (strokeWidth=16, stroke=#e5e7eb)
//   실적 arc: rate 비율로 dashoffset 계산
//     rate >= target      → stroke=#22c55e (green)
//     rate >= target - 10 → stroke=#eab308 (yellow)
//     rate <  target - 10 → stroke=#ef4444 (red)
//   목표선 마커:
//     target 비율 위치에 노란 삼각형 마커
//     "목표 {target}%" 레이블
//
//   중앙 텍스트:
//     큰 숫자: "{rate.toFixed(1)}%" (font-size 32, bold)
//     작은 텍스트: "납기 준수율" (font-size 12, 회색)
//
//   하단 영역:
//     "{onTimeCount} / {totalCount}건 납기 준수" 텍스트
//     기간 레이블 (period)
```

---

## Step 14: 페이지 구현 상세

### `/shipment/plan` (출하 계획 관리)

```
PageHeader (title: 출하 계획, actions: [+ 출하 등록] 버튼)

SummaryCard × 4:
  - 오늘 출하 예정 (summary.today_planned)
  - 지연 건수 (summary.delayed, 빨간 색상)
  - 이번 달 완료 (summary.completed_this_month)
  - 납기 준수율 % (summary.on_time_rate)

FilterBar:
  - 상태 Select (전체 / planned / quality_pending / quality_pass / dispatched / in_transit / delivered / cancelled)
  - 고객사 Input (customer_name 포함 검색)
  - 날짜 범위 DateRangePicker (planned_date 기준)

DataTable:
  columns: | 출하번호 | 고객사 | 품목수 | 계획출하일 | 실제출하일 | StatusBadge | 납기준수 | 운송사 | 액션 |
  납기준수 컬럼:
    is_on_time=true  → "준수" 배지 (green)
    is_on_time=false → "지연" 배지 (red)
    is_on_time=null  → "-"
  액션: [상세] [품질검사] [출하실행] [완료처리]
  출하실행 클릭 → shipmentApi.dispatch(id)
    성공: 목록 재조회
    실패(422): AlertBanner "품질 게이트 미통과"
  pagination: page, page_size

ShipmentForm modal (open/close)
  저장 → shipmentApi.create(body) → 목록 재조회

상태: shipments(ShipmentListOut), filters, formOpen(boolean), page(number)
데이터 흐름:
  마운트 → Promise.all([getSummary(), list()])
  필터 변경 → list(filters) 재호출
  [완료처리] → shipmentApi.complete(id) → 목록 재조회
```

### `/shipment/performance` (납기 실적 분석)

```
PageHeader (title: 납기 실적 분석)

SegmentControl (3개월 / 6개월 / 12개월, 기본 3개월, R-M4-9)
  → 변경 시 shipmentApi.getPerformance(period) 재호출

<Grid cols-2>
  DeliveryRateGauge
    rate: monthly 배열 마지막 기간 on_time_rate
    target: 95.0
    period: "최근 {period} 기간"
    totalCount / onTimeCount

  <Card title="월별 납기 준수율 추이">
    LineChart
      data: performance.monthly
      xAxis: period
      series: on_time_rate (blue, "납기 준수율")
      referenceLine: y=95, label="목표 95%", stroke=red, strokeDasharray="4 2"
    SummaryCard × 2 (기간 평균 준수율 | 평균 지연일수)

<Grid cols-2>
  <Card title="고객사별 지연 현황">
    BarChart
      data: performance.by_customer
      xAxis: customer_name
      series: delay_count (orange, "지연 건수")

  <Card title="고객사별 납기 상세">
    DataTable
      columns: | 고객사 | 전체 건수 | 지연 건수 | 평균 지연일 | 지연율 |

상태: performance(PerformanceSummaryOut|null), period('3m'|'6m'|'12m')
```

### `/shipment/quality-gate` (출하 전 품질 검사)

```
PageHeader (title: 출하 전 품질 검사)

FilterBar:
  - 상태 Select (quality_pending / quality_pass 고정)
  - 고객사 Input

DataTable (검사 대상 목록):
  columns: | 출하번호 | 고객사 | 계획출하일 | 품목수 | 검사 진행 | 게이트 상태 | [검사하기] |
  게이트 상태:
    gate_passed=true  → "통과" 배지 (green)
    gate_passed=false → "검사 중" 배지 (yellow)
  [검사하기] 클릭 → selectedId 업데이트 → 하단 패널 표시

<Panel (selectedId 있을 때, 슬라이드 다운 또는 모달)>
  <Card title="SHP-XXX 품질 검사">
    QualityGateChecklist
      gate: shipmentApi.getQuality(selectedId) 결과
      onSubmit → shipmentApi.submitQuality(id, checks) → gate 재조회
      readOnly: selectedShipment.status !== 'quality_pending'

  <Footer>
    [출하 실행] 버튼:
      gate_passed=true  → 활성 (blue)
      gate_passed=false → disabled + tooltip "모든 항목 합격 후 출하 가능 (R-M4-11)"
      클릭 → shipmentApi.dispatch(id)
        성공 → AlertBanner(success) + 목록 재조회
        실패(422) → AlertBanner(error, 상세 메시지)

상태: shipments(ShipmentListOut), selectedId(string|null), gate(QualityGateOut|null)
```

### `/shipment/tracking` (배송 추적)

```
PageHeader (title: 배송 추적)

FilterBar:
  - 상태 Select (dispatched / in_transit — 기본 선택)
  - 고객사 Input

<Grid cols-3 (카드 그리드)>
  TrackingStatusCard × N
    각 출하 건 (dispatched / in_transit / delivered 필터)
    tracking: trackingMap[shipment.id] (getTracking 병렬 호출)
    onClick → selectedId = shipment.id

<Aside (selectedId 있을 때)>  // 오른쪽 슬라이드 패널
  선택 건 헤더: [출하번호] [StatusBadge] 고객사 | 배송지

  DeliveryTimeline
    events: trackingMap[selectedId].events
    currentStatus: selectedShipment.status
    estimatedArrival: trackingMap[selectedId].estimated_arrival

  <Card title="배송 정보">
    운송사 / 송장번호 / 계획출하일 / 예상도착일
    [완료 처리] 버튼 (status=in_transit 인 경우만)
      → shipmentApi.complete(id) → 상태 갱신

상태:
  shipments(ShipmentOut[])
  trackingMap(Record<string, TrackingOut>)
  selectedId(string|null)

데이터 흐름:
  마운트 → shipmentApi.list({status: 'in_transit'})
  shipments 로드 완료 → 각 id에 대해 shipmentApi.getTracking(id) 병렬 호출 (Promise.all)
  카드 클릭 → selectedId → Aside 표시
```

### `/shipment/ai-agent` (AI 물류 최적화)

```
PageHeader (title: AI 물류 최적화 Agent)

AIChat 컴포넌트 (기존 재사용, R-M4-17):
  endpoint: '/shipments/ai-chat'
  systemPrompt: "출하물류 현황·납기 위험·최적 운송사를 분석하여 답변합니다."
  placeholder: "예: 이번 달 납기 지연 위험 건은? / 최적 운송사를 추천해주세요"
  suggestionChips:
    - "이번 달 납기 지연 위험 건은?"
    - "고객사별 납기 준수율을 분석해줘"
    - "최적 운송사를 추천해줘"
    - "오늘 출하 예정 현황 알려줘"

상태: AIChat 내부 상태로 관리
```

---

## Step 15: browser.ts 핸들러 등록

```typescript
// frontend/src/mocks/browser.ts — 기존 핸들러 배열에 추가 (실제 수정은 통합 단계)
import { shipmentHandlers } from './handlers/shipment'

export const worker = setupWorker(
  ...existingHandlers,
  ...shipmentHandlers,    // 14개 핸들러 등록
)
```

---

## 주요 설계 결정 (Key Notes)

1. **품질 게이트 이중 잠금**: `POST /shipments/{id}/dispatch` 라우터에서 DB `quality_checks` 테이블 재조회 — `result=pending|fail` 항목이 1개라도 존재하면 `HTTP 422` 반환. 프론트엔드 [출하 실행] 버튼도 `gate_passed=false` 이면 `disabled` — 클라이언트·서버 양쪽 이중 방어 (R-M4-11). 서버사이드 검증이 항상 최종 권위를 가짐.

2. **출하번호 서버 채번**: `SHP-YYYYMM-{당월SEQ:03d}` 를 `POST /shipments` 처리 시 서버에서 `shipments` 테이블 당월 MAX SEQ 조회 후 +1 생성. M2 LOT 채번 패턴(`LOT-YYYYMM-XXX`)과 동일 방식으로 중복 방지 및 전사 번호 체계 일관성 유지 (R-M4-2).

3. **고정 경로 우선 등록**: `/shipments/summary`, `/shipments/performance` 는 `/shipments/{id}` 패턴과 충돌 가능성이 있으므로, FastAPI 라우터 파일에서 고정 경로 함수를 가변 경로(`{id}`) 함수보다 먼저 선언. MSW 핸들러 배열도 동일 순서 준수 — 등록 순서가 우선 매칭 결정 (Step 7 구현).

4. **납기 준수율 사전 집계 (MongoDB)**: `GET /shipments/performance` 는 실시간 SQL 집계 대신 MongoDB `delivery_performance` 컬렉션에서 기간별 사전 계산 문서 조회. `POST /complete` 시점에 해당 월 집계 upsert — 조회 O(1) 보장, 대량 이력 데이터에서도 성능 일정 (Plan 5.3 결정, R-M4-7).

5. **품질 검사 5개 항목 자동 생성**: `POST /shipments` 시 `DEFAULT_QUALITY_CHECKS` 5개(외관/치수/기밀/도장/서류)를 `quality_checks` 테이블에 자동 INSERT. 검사관이 항목을 직접 추가하지 않아도 표준 항목이 항상 존재 — 검사 누락 방지 및 `gate_passed` 계산 일관성 보장 (R-M4-10).

6. **배송 추적 이벤트 Append 전략**: MongoDB `shipment_tracking.events` 배열에 이벤트를 append만 (덮어쓰기 없음). `current_location`·`estimated_arrival`은 최신 이벤트 기준 갱신. 실 GPS 연동 (Phase 8) 전환 시에도 동일 이벤트 구조 재사용 가능 — 스키마 변경 없음 (R-M4-14).

7. **StatusBadge 6단계 매핑**: M4 출하 6단계를 기존 `StatusType`에 매핑 — `planned→pending`, `quality_pending→info`, `quality_pass→approved`, `dispatched→warning`, `in_transit→info`, `delivered→approved`, `cancelled→critical`. 기존 StatusBadge 컴포넌트 수정 없이 재사용 (Plan 5.3).
