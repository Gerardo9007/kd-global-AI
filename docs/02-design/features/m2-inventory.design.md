# Design: m2-inventory
> KD Global Tec MES — M2 입고재고관리 구현 설계
> 작성일: 2026-06-07 | Plan 기반

---

## 구현 체크리스트 (15 Steps)

- [ ] Step 1: DB 마이그레이션 — 005_m2_inventory.py
- [ ] Step 2: ORM 모델 — backend/app/models/inventory.py
- [ ] Step 3: Pydantic 스키마 — backend/app/schemas/inventory.py
- [ ] Step 4: 백엔드 라우터 — backend/app/routers/inventory.py (12 EP)
- [ ] Step 5: main.py에 inventory 라우터 등록
- [ ] Step 6: MSW Mock 데이터 확장 — mocks/data/inventory.json
- [ ] Step 7: MSW 핸들러 — mocks/handlers/inventory.ts (12 핸들러)
- [ ] Step 8: 서비스 레이어 — lib/api/endpoints/inventory.ts
- [ ] Step 9: LotBadge 컴포넌트
- [ ] Step 10: ReceivingForm 컴포넌트
- [ ] Step 11: StockLevelBar 컴포넌트
- [ ] Step 12: SupplierScoreCard 컴포넌트
- [ ] Step 13: LotTimeline 컴포넌트
- [ ] Step 14: 7개 페이지 구현 (receiving, materials, suppliers, history, data, supplier-quality, ai-agent)
- [ ] Step 15: MSW browser.ts에 inventoryHandlers 등록

---

## 파일 구조

```
backend/
  alembic/versions/005_m2_inventory.py       # Step 1
  app/
    models/inventory.py                       # Step 2
    schemas/inventory.py                      # Step 3
    routers/inventory.py                      # Step 4
    main.py                                   # Step 5 (수정)

frontend/src/
  mocks/
    data/inventory.json                       # Step 6 (확장)
    handlers/inventory.ts                     # Step 7 (신규)
    browser.ts                                # Step 15 (수정)
  lib/api/endpoints/inventory.ts              # Step 8
  components/mes/inventory/
    LotBadge.tsx                              # Step 9
    ReceivingForm.tsx                         # Step 10
    StockLevelBar.tsx                         # Step 11
    SupplierScoreCard.tsx                     # Step 12
    LotTimeline.tsx                           # Step 13
  app/(dashboard)/inventory/
    receiving/page.tsx                        # Step 14
    materials/page.tsx                        # Step 14
    suppliers/page.tsx                        # Step 14
    history/page.tsx                          # Step 14
    data/page.tsx                             # Step 14
    supplier-quality/page.tsx                 # Step 14
    ai-agent/page.tsx                         # Step 14
```

---

## Step 1: DB 마이그레이션 (005_m2_inventory.py)

```python
# receipts 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("lot_id", String(30), unique=True, nullable=False)  # LOT-YYYYMM-NNN
Column("material_id", UUID, ForeignKey("materials.id"))
Column("supplier_id", UUID, ForeignKey("suppliers.id"))
Column("quantity", Float, nullable=False)
Column("unit", String(20), default="kg")
Column("spec", String(200))
Column("status", String(30), default="pending")  # pending/inspecting/pass/fail/conditional
Column("insp_result", String(20))
Column("inspector_id", UUID, ForeignKey("users.id"), nullable=True)
Column("received_at", TIMESTAMP(timezone=True), server_default="NOW()")
Column("note", Text)

# materials 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("code", String(50), unique=True, nullable=False)
Column("name", String(200), nullable=False)
Column("category", String(50))  # 강판/환봉/각관/볼트 등
Column("unit", String(20), default="kg")
Column("safety_stock", Float, default=0)
Column("current_stock", Float, default=0)
Column("location", String(100))

# suppliers 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("code", String(20), unique=True, nullable=False)
Column("name", String(100), nullable=False)
Column("contact", String(100))
Column("score", Float, default=100.0)  # 0~100
Column("status", String(20), default="active")  # active/suspended/blacklist

# lot_history 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("lot_id", String(30), nullable=False)
Column("stage", String(50), nullable=False)  # 입고등록/검사완료/공정투입/출하완료
Column("actor_id", UUID, ForeignKey("users.id"), nullable=True)
Column("note", Text)
Column("occurred_at", TIMESTAMP(timezone=True), server_default="NOW()")
```

**시드 데이터**: 강재 3종(materials), 공급처 3곳(suppliers) INSERT

---

## Step 2: ORM 모델 (models/inventory.py)

```python
class Receipt(Base):
    __tablename__ = "receipts"
    id / lot_id / material_id / supplier_id / quantity / unit / spec
    status / insp_result / inspector_id / received_at / note
    material: Mapped["Material"] = relationship(...)
    supplier: Mapped["Supplier"] = relationship(...)

class Material(Base):
    __tablename__ = "materials"
    id / code / name / category / unit / safety_stock / current_stock / location

class Supplier(Base):
    __tablename__ = "suppliers"
    id / code / name / contact / score / status

class LotHistory(Base):
    __tablename__ = "lot_history"
    id / lot_id / stage / actor_id / note / occurred_at
```

---

## Step 3: Pydantic 스키마 (schemas/inventory.py)

```python
class ReceiptCreate(BaseModel):
    material_id: str
    supplier_id: str
    quantity: float
    unit: str = "kg"
    spec: Optional[str] = None
    note: Optional[str] = None

class ReceiptUpdate(BaseModel):
    status: Optional[str] = None
    insp_result: Optional[str] = None
    note: Optional[str] = None

class ReceiptOut(BaseModel):
    id: str
    lot_id: str
    material_code: str
    material_name: str
    supplier_name: str
    quantity: float
    unit: str
    spec: Optional[str]
    status: str
    insp_result: Optional[str]
    received_at: str

class MaterialOut(BaseModel):
    id: str
    code: str
    name: str
    category: str
    unit: str
    safety_stock: float
    current_stock: float
    stock_ratio: float   # current / safety (< 1.0 = danger)
    location: str

class SupplierOut(BaseModel):
    id: str
    code: str
    name: str
    contact: str
    score: float
    status: str
    recent_defect_rate: Optional[float]  # 최근 3개월

class LotHistoryOut(BaseModel):
    lot_id: str
    stage: str
    actor_name: Optional[str]
    note: Optional[str]
    occurred_at: str

class SupplierQualityStats(BaseModel):
    supplier_id: str
    supplier_name: str
    defect_rate: float      # %
    delivery_count: int
    on_time_rate: float     # %
    qty_accuracy: float     # %
    score: float            # 종합점수

class AiChatRequest(BaseModel):
    message: str
    lot_id: Optional[str] = None
    session_id: Optional[str] = None

class AiChatResponse(BaseModel):
    answer: str
    sources: list[str] = []
    session_id: str
```

---

## Step 4: 백엔드 라우터 (routers/inventory.py)

### LOT 번호 생성 로직
```python
def generate_lot_id(category: str, db_session) -> str:
    # LOT-YYYYMM-{CAT}-{SEQ:03d}
    # 예: LOT-202606-STL-001
    month = datetime.now(timezone.utc).strftime("%Y%m")
    prefix = f"LOT-{month}-{category[:3].upper()}"
    # 당월 SEQ 조회 후 +1
```

### 엔드포인트 목록
```
GET  /inventory/receipts              # 목록 (page, page_size, supplier_id, status, date_from, date_to)
POST /inventory/receipts              # 입고 등록 (LOT 자동 부여)
GET  /inventory/receipts/{lot_id}     # 단건 조회
PUT  /inventory/receipts/{lot_id}     # 상태·검사결과 수정

GET  /inventory/materials             # 원자재 재고 목록 (category, danger_only 필터)
GET  /inventory/materials/{id}        # 자재 상세 + 최근 LOT 목록

GET  /inventory/suppliers             # 공급처 목록
GET  /inventory/suppliers/{id}        # 공급처 상세 + 납품 이력

GET  /inventory/lot/{lot_id}/history  # LOT 이력 타임라인

GET  /inventory/data-quality          # 데이터 정합성 오류 목록
PUT  /inventory/data-quality/{id}     # 오류 수정 처리

GET  /inventory/supplier-quality      # 공급처별 품질 통계 (period: 3m/6m/12m)

POST /inventory/ai-chat               # RAG AI 질의
```

모든 엔드포인트는 `require_roles(["system_admin","manager","quality_mgr","operator"])` 또는 `get_current_user` 적용.

---

## Step 6: MSW Mock 데이터 확장 (inventory.json)

기존 구조에 추가:
```json
{
  "receipts": [...],        // 10건 (pass/fail/conditional/inspecting 혼합)
  "materials": [...],       // 8종 (강판/환봉/각관/볼트, safety_stock 포함)
  "suppliers": [...],       // 5곳 (score 60~98, 1곳은 suspended)
  "lotHistory": {...},      // lot_id → stages 배열 (keyed object)
  "dataQuality": [...],     // 오류 3건 (수량음수/공급처미등록/스펙누락)
  "supplierQuality": [...], // 공급처 × 불량률 × 납기준수율 × 점수
  "aiChatHistory": []       // 빈 배열 (세션 기반)
}
```

---

## Step 9: LotBadge 컴포넌트

```tsx
// Props: lot: string, status: 'pass'|'fail'|'conditional'|'pending'|'inspecting'
// 색상:
//   pass        → bg-green-50 text-green-700 border-green-200
//   fail        → bg-red-50 text-red-700 border-red-200
//   conditional → bg-amber-50 text-amber-700 border-amber-200
//   inspecting  → bg-blue-50 text-blue-700 border-blue-200
//   pending     → bg-gray-50 text-gray-600 border-gray-200
// 표시: LOT 번호 + 상태 레이블 (인라인)
```

---

## Step 10: ReceivingForm 컴포넌트

```tsx
// Props: open, onClose, onSave(data), materials[], suppliers[]
// 필드:
//   - 자재 선택 (Select, materials에서 로드)
//   - 공급처 선택 (Select, suppliers에서 로드)
//   - 수량 (Input number) + 단위 (Select: kg/매/본/개)
//   - 규격 (Input text, optional)
//   - 비고 (Textarea, optional)
// 검증: 자재·공급처 필수, 수량 > 0
// 저장 시: POST /inventory/receipts → LOT 번호 반환
// MESModal 컴포넌트 활용
```

---

## Step 11: StockLevelBar 컴포넌트

```tsx
// Props: current: number, safety: number, unit: string
// 표시: 현재 재고 / 안전재고 비율 막대
// 색상: ratio >= 1.5 → green, 1.0~1.5 → yellow, < 1.0 → red
// 텍스트: "230kg / 안전재고 200kg"
```

---

## Step 12: SupplierScoreCard 컴포넌트

```tsx
// Props: supplier: SupplierOut
// 표시:
//   - 공급처명 + 코드
//   - 종합점수 (큰 숫자, 색상 코딩: ≥80 green, 60~80 yellow, <60 red)
//   - 세부: 불량률, 납기준수율, 수량정확도 (3개 항목)
//   - 상태 배지 (active/suspended/blacklist)
// Card 컴포넌트 활용
```

---

## Step 13: LotTimeline 컴포넌트

```tsx
// Props: stages: LotHistoryOut[]
// 단계: 입고등록 → 검사완료 → 공정투입 → 출하완료
// 완료 단계: filled circle + solid line (green)
// 현재 단계: animated pulse circle
// 미완료: empty circle + dashed line (gray)
// 각 단계: 일시, 담당자, 비고 표시
```

---

## Step 14: 페이지 구현 상세

### `/inventory/receiving` (입고현황)
```
PageHeader (title: 입고현황, actions: + 입고 등록 버튼)
SummaryCard × 4 (오늘입고건수 / 총재고품목 / 안전재고미달 / 불합격대기)
FilterBar (공급처·상태·날짜범위)
DataTable (lot_id|자재명|공급처|수량|규격|LotBadge|입고일|액션)
ReceivingForm modal (상태: open/close)
```

### `/inventory/materials` (원자재재고)
```
PageHeader (title: 원자재재고)
FilterBar (카테고리·안전재고미달만)
DataTable (code|name|category|현재고|안전재고|StockLevelBar|위치)
```

### `/inventory/suppliers` (공급처)
```
PageHeader (title: 공급처관리)
Grid 3열: SupplierScoreCard × N
선택 시 하단에 최근 납품 이력 DataTable
```

### `/inventory/history` (원자재이력조회)
```
PageHeader (title: 이력조회)
LOT 검색 Input + 검색 Button
LotTimeline (검색 결과)
연관 LOT 목록 (동일 자재 최근 10건)
```

### `/inventory/data` (데이터관리)
```
PageHeader (title: 입고데이터관리)
오류 건수 요약 배너 (AlertBanner)
DataTable (오류유형|LOT|발생일|상태|수정 액션)
```

### `/inventory/supplier-quality` (공급처품질분석)
```
PageHeader (title: 공급처품질분석)
기간 선택 SegmentControl (3개월/6개월/12개월)
BarChart (공급처별 불량률)
DataTable (공급처|불량률|납기준수율|수량정확도|종합점수)
```

### `/inventory/ai-agent` (입고AI Agent)
```
PageHeader (title: 입고 AI Agent)
AIChat 컴포넌트 (endpoint: /api/v1/inventory/ai-chat)
  - systemPrompt: "입고 검사 기준·LOT 품질 이력·유사 불량 사례를 검색하여 답변합니다."
  - placeholder: "예: LOT-202606-STL-001의 과거 품질 이력을 알려주세요"
```

---

## Step 8: 서비스 레이어 (lib/api/endpoints/inventory.ts)

```typescript
export const inventoryApi = {
  listReceipts: (params?) => apiClient.get('/inventory/receipts', { params }),
  createReceipt: (body) => apiClient.post('/inventory/receipts', body),
  getReceipt: (lotId) => apiClient.get(`/inventory/receipts/${lotId}`),
  updateReceipt: (lotId, body) => apiClient.put(`/inventory/receipts/${lotId}`, body),
  listMaterials: (params?) => apiClient.get('/inventory/materials', { params }),
  getMaterial: (id) => apiClient.get(`/inventory/materials/${id}`),
  listSuppliers: () => apiClient.get('/inventory/suppliers'),
  getSupplier: (id) => apiClient.get(`/inventory/suppliers/${id}`),
  getLotHistory: (lotId) => apiClient.get(`/inventory/lot/${lotId}/history`),
  listDataQuality: () => apiClient.get('/inventory/data-quality'),
  updateDataQuality: (id, body) => apiClient.put(`/inventory/data-quality/${id}`, body),
  getSupplierQuality: (period?) => apiClient.get('/inventory/supplier-quality', { params: { period } }),
  aiChat: (body) => apiClient.post('/inventory/ai-chat', body),
}
```

---

## 주요 설계 결정 (Key Notes)

1. **LOT 자동 부여**: `LOT-YYYYMM-{CAT3}-{SEQ:03d}` — 서버에서 당월 SEQ 최대값 +1
2. **재고량 계산**: 별도 집계 없이 `receipts.status=pass` 합산 (단순성 우선)
3. **공급처 종합점수**: `score = 불량률점수(40%) + 납기준수율(30%) + 수량정확도(30%)` — 백엔드 실시간 계산
4. **AI Agent**: 현재 mock 응답; LangChain RAG는 Phase 9에서 실 연결
5. **기존 재사용**: `DataTable`, `FilterBar`, `BarChart`, `StatusBadge`, `AIChat`, `MESModal`, `SummaryCard`
6. **StatusType 매핑**: `pass→approved`, `fail→critical`, `conditional→warning`, `inspecting→info`, `pending→pending`
