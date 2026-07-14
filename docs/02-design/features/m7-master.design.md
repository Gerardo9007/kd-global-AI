# Design: m7-master
> KD Global Tec MES — M7 기준정보관리 구현 설계
> 작성일: 2026-06-08 | Plan 기반

---

## 구현 체크리스트 (18 Steps)

- [ ] Step 1: DB 마이그레이션 — 010_m7_master.py (6개 마스터 테이블)
- [ ] Step 2: ORM 모델 — backend/app/models/master.py
- [ ] Step 3: Pydantic 스키마 — backend/app/schemas/master_schema.py
- [ ] Step 4: 공통 Lookup API — GET /api/v1/master/lookup?type=
- [ ] Step 5: 거래처 CRUD 라우터 — master.py (customers 도메인)
- [ ] Step 6: 제품 카탈로그 CRUD
- [ ] Step 7: 공정코드 CRUD
- [ ] Step 8: 설비 마스터 CRUD
- [ ] Step 9: 작업표준서 버전 관리 CRUD
- [ ] Step 10: 품질기준서 버전 관리 CRUD
- [ ] Step 11: main.py에 master 라우터 등록
- [ ] Step 12: MSW Mock 데이터 — mocks/data/master.json
- [ ] Step 13: MSW 핸들러 — mocks/handlers/master.ts
- [ ] Step 14: 서비스 레이어 — lib/api/endpoints/master.ts
- [ ] Step 15: MasterDataTable 공통 컴포넌트
- [ ] Step 16: CodeEditor 폼 컴포넌트
- [ ] Step 17: StandardDocViewer 컴포넌트
- [ ] Step 18: 7개 서브페이지 구현

---

## 파일 구조

```
backend/
  alembic/versions/010_m7_master.py
  app/
    models/master.py
    schemas/master_schema.py
    routers/master.py                  (신규)
    main.py                            (수정: master 라우터 등록)

frontend/src/
  mocks/
    data/master.json
    handlers/master.ts
    browser.ts                         (수정: masterHandlers 추가)
  lib/api/endpoints/master.ts
  components/mes/master/
    MasterDataTable.tsx
    CodeEditor.tsx
    StandardDocViewer.tsx
    VersionBadge.tsx
  app/(dashboard)/master/
    page.tsx                           (마스터 인덱스)
    customers/page.tsx
    products/page.tsx
    processes/page.tsx
    equipment/page.tsx
    work-standards/page.tsx
    quality-standards/page.tsx
```

---

## Step 1: DB 마이그레이션 (010_m7_master.py)

```python
# customers 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("code", String(50), unique=True, nullable=False)
Column("name", String(200), nullable=False)
Column("type", String(20), nullable=False)    # client / supplier
Column("bizno", String(20), unique=True)
Column("contact_name", String(100))
Column("contact_phone", String(30))
Column("payment_terms", String(100))
Column("is_active", Boolean, default=True)
Column("created_at", TIMESTAMP(timezone=True), server_default="NOW()")
Column("updated_at", TIMESTAMP(timezone=True), onupdate="NOW()")

# products 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("code", String(50), unique=True, nullable=False)
Column("name", String(200), nullable=False)
Column("material", String(100))               # STS304, SS400 등
Column("thickness", Float)
Column("capacity", Float)
Column("unit", String(20), default="EA")
Column("cost", Float)
Column("is_active", Boolean, default=True)

# processes 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("code", String(50), unique=True, nullable=False)
Column("name", String(200), nullable=False)
Column("sequence", Integer, nullable=False)
Column("cycle_time_sec", Integer)
Column("equipment_code", String(50))
Column("is_active", Boolean, default=True)

# equipment 테이블 (마스터용 — M5와 분리)
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("code", String(50), unique=True, nullable=False)
Column("name", String(200), nullable=False)
Column("process_code", String(50))
Column("plc_ip", String(50))
Column("status", String(30), default="idle")
Column("is_active", Boolean, default=True)

# work_standards 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("process_code", String(50), nullable=False)
Column("version", String(20), nullable=False)  # v1.0
Column("title", String(200))
Column("steps", JSONB)                         # [{seq, title, description, condition}]
Column("is_current", Boolean, default=False)
Column("is_active", Boolean, default=True)
Column("created_by", UUID, ForeignKey("users.id"))
Column("created_at", TIMESTAMP(timezone=True), server_default="NOW()")
UniqueConstraint("process_code", "version")

# quality_standards 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("target_type", String(50))              # product / process
Column("target_code", String(50), nullable=False)
Column("version", String(20), nullable=False)
Column("criteria", JSONB)                      # [{item, min, max, unit, method}]
Column("is_current", Boolean, default=False)
Column("is_active", Boolean, default=True)
UniqueConstraint("target_code", "version")
```

---

## Step 2: ORM 모델 (master.py)

```python
class Customer(Base):
    __tablename__ = "customers"
    id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    code = Column(String(50), unique=True, nullable=False)
    name = Column(String(200), nullable=False)
    type = Column(String(20), nullable=False)
    bizno = Column(String(20), unique=True)
    contact_name = Column(String(100))
    contact_phone = Column(String(30))
    payment_terms = Column(String(100))
    is_active = Column(Boolean, default=True)
    created_at = Column(TIMESTAMP(timezone=True), server_default=text("NOW()"))
    updated_at = Column(TIMESTAMP(timezone=True), onupdate=text("NOW()"))

class WorkStandard(Base):
    __tablename__ = "work_standards"
    id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    process_code = Column(String(50), nullable=False)
    version = Column(String(20), nullable=False)
    title = Column(String(200))
    steps = Column(JSONB)
    is_current = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    created_by = Column(UUID(as_uuid=True), ForeignKey("users.id"))
    created_at = Column(TIMESTAMP(timezone=True), server_default=text("NOW()"))
    __table_args__ = (UniqueConstraint("process_code", "version"),)
```

---

## Step 3: Pydantic 스키마 (master_schema.py)

```python
class CustomerCreate(BaseModel):
    code: str
    name: str
    type: Literal["client", "supplier"]
    bizno: Optional[str]
    contact_name: Optional[str]
    contact_phone: Optional[str]
    payment_terms: Optional[str]

class CustomerResponse(CustomerCreate):
    id: UUID
    is_active: bool
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)

class LookupItem(BaseModel):
    id: str
    code: str
    name: str

class LookupResponse(BaseModel):
    type: str
    items: List[LookupItem]

class WorkStandardStep(BaseModel):
    seq: int
    title: str
    description: str
    condition: Optional[str]     # 온도, 압력, 시간 등

class WorkStandardCreate(BaseModel):
    process_code: str
    version: str
    title: str
    steps: List[WorkStandardStep]

class QualityCriterion(BaseModel):
    item: str
    min: Optional[float]
    max: Optional[float]
    unit: str
    method: str                  # 검사 방법
```

---

## Step 4: Lookup API (공통)

```python
@router.get("/lookup")
async def lookup(
    type: Literal["customers", "products", "processes", "equipment", "suppliers"],
    q: Optional[str] = None,
    redis: Redis = Depends(get_redis),
    db: AsyncSession = Depends(get_db),
):
    cache_key = f"master:lookup:{type}:{q or ''}"
    cached = await redis.get(cache_key)
    if cached:
        return json.loads(cached)

    table_map = {
        "customers": Customer,
        "suppliers": Customer,    # type='supplier' 필터
        "products": Product,
        "processes": Process,
        "equipment": EquipmentMaster,
    }
    model = table_map[type]
    stmt = select(model).where(model.is_active == True)
    if type == "suppliers":
        stmt = stmt.where(Customer.type == "supplier")
    if q:
        stmt = stmt.where(model.name.ilike(f"%{q}%"))
    stmt = stmt.limit(100)
    result = await db.execute(stmt)
    items = [{"id": str(r.id), "code": r.code, "name": r.name}
             for r in result.scalars().all()]
    response = {"type": type, "items": items}
    await redis.setex(cache_key, 60, json.dumps(response))
    return response
```

---

## Step 5-10: 도메인별 CRUD 패턴

```python
# master.py — 공통 CRUD 패턴 (customers 예시)
router = APIRouter(prefix="/api/v1/master", tags=["master"])

@router.get("/customers")
async def list_customers(
    q: Optional[str] = None,
    type: Optional[str] = None,
    is_active: bool = True,
    page: int = 1, size: int = 20,
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Customer).where(Customer.is_active == is_active)
    if q: stmt = stmt.where(Customer.name.ilike(f"%{q}%"))
    if type: stmt = stmt.where(Customer.type == type)
    total = await db.scalar(select(func.count()).select_from(stmt.subquery()))
    result = await db.execute(stmt.offset((page-1)*size).limit(size))
    return {"items": result.scalars().all(), "total": total, "page": page, "size": size}

@router.post("/customers", status_code=201)
async def create_customer(data: CustomerCreate, db=Depends(get_db),
                          current_user=Depends(require_role(["manager","system_admin"]))):
    # 코드 중복 체크
    existing = await db.scalar(select(Customer).where(Customer.code == data.code))
    if existing:
        raise HTTPException(400, "이미 등록된 코드입니다")
    customer = Customer(**data.model_dump())
    db.add(customer)
    await db.commit()
    # audit_log 기록
    await log_audit(db, "MASTER_CREATE", "customers", str(customer.id), current_user.id)
    return customer

@router.put("/customers/{id}")
async def update_customer(id: UUID, data: CustomerUpdate, db=Depends(get_db),
                          current_user=Depends(require_role(["manager","system_admin"]))):
    customer = await db.get(Customer, id)
    if not customer: raise HTTPException(404, "거래처를 찾을 수 없습니다")
    old_data = {k: getattr(customer, k) for k in data.model_fields_set}
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(customer, k, v)
    await db.commit()
    await log_audit(db, "MASTER_UPDATE", "customers", str(id), current_user.id,
                    {"before": old_data, "after": data.model_dump(exclude_unset=True)})
    return customer

# 작업표준서 버전 관리 (현행 1개 보장)
@router.post("/work-standards/{id}/set-current")
async def set_current_standard(id: UUID, db=Depends(get_db)):
    std = await db.get(WorkStandard, id)
    # 같은 process_code의 기존 current 해제
    await db.execute(
        update(WorkStandard)
        .where(WorkStandard.process_code == std.process_code)
        .values(is_current=False)
    )
    std.is_current = True
    await db.commit()
    return {"status": "ok", "current_version": std.version}
```

---

## Step 12: MSW Mock 데이터 (master.json)

```json
{
  "customers": [
    { "id": "cust-001", "code": "CUS001", "name": "현대중공업", "type": "client", "bizno": "123-45-67890", "is_active": true },
    { "id": "cust-002", "code": "CUS002", "name": "포스코", "type": "client", "bizno": "234-56-78901", "is_active": true },
    { "id": "sup-001", "code": "SUP001", "name": "동국제강", "type": "supplier", "bizno": "345-67-89012", "is_active": true }
  ],
  "products": [
    { "id": "prod-001", "code": "PRD001", "name": "반응기 본체", "material": "STS304", "thickness": 10.0, "capacity": 5000.0, "unit": "EA" },
    { "id": "prod-002", "code": "PRD002", "name": "교반기 임펠러", "material": "STS316", "thickness": 6.0, "capacity": null, "unit": "EA" }
  ],
  "processes": [
    { "id": "proc-001", "code": "PRC001", "name": "레이저커팅", "sequence": 1, "cycle_time_sec": 3600 },
    { "id": "proc-002", "code": "PRC002", "name": "제관·용접", "sequence": 2, "cycle_time_sec": 7200 },
    { "id": "proc-003", "code": "PRC003", "name": "가공", "sequence": 3, "cycle_time_sec": 5400 },
    { "id": "proc-004", "code": "PRC004", "name": "조립", "sequence": 4, "cycle_time_sec": 4800 },
    { "id": "proc-005", "code": "PRC005", "name": "검사", "sequence": 5, "cycle_time_sec": 1800 }
  ],
  "workStandards": [
    {
      "id": "ws-001", "process_code": "PRC002", "version": "v1.1", "title": "용접 전처리 표준",
      "is_current": true,
      "steps": [
        { "seq": 1, "title": "표면 세척", "description": "아세톤으로 용접부 탈지 처리", "condition": "온도 20~25°C" },
        { "seq": 2, "title": "예열", "description": "STS304 기준 150°C 예열", "condition": "예열시간 30분 이상" }
      ]
    }
  ]
}
```

---

## Step 13: MSW 핸들러 (master.ts)

```typescript
import { http, HttpResponse } from 'msw'
import masterData from '../data/master.json'

export const masterHandlers = [
  http.get('/api/v1/master/lookup', ({ request }) => {
    const url = new URL(request.url)
    const type = url.searchParams.get('type') || 'customers'
    const typeMap: Record<string, any[]> = {
      customers: masterData.customers.filter(c => c.type === 'client'),
      suppliers: masterData.customers.filter(c => c.type === 'supplier'),
      products: masterData.products,
      processes: masterData.processes,
    }
    return HttpResponse.json({
      type,
      items: (typeMap[type] || []).map(i => ({ id: i.id, code: i.code, name: i.name }))
    })
  }),
  http.get('/api/v1/master/customers', () =>
    HttpResponse.json({ items: masterData.customers, total: masterData.customers.length })),
  http.post('/api/v1/master/customers', async ({ request }) => {
    const body = await request.json() as any
    return HttpResponse.json({ id: 'new-id', ...body }, { status: 201 })
  }),
  http.get('/api/v1/master/products', () =>
    HttpResponse.json({ items: masterData.products, total: masterData.products.length })),
  http.get('/api/v1/master/processes', () =>
    HttpResponse.json({ items: masterData.processes, total: masterData.processes.length })),
  http.get('/api/v1/master/work-standards', () =>
    HttpResponse.json({ items: masterData.workStandards, total: masterData.workStandards.length })),
  http.post('/api/v1/master/work-standards/:id/set-current', ({ params }) =>
    HttpResponse.json({ status: 'ok', id: params.id })),
]
```

---

## Step 15: MasterDataTable 컴포넌트

```typescript
// components/mes/master/MasterDataTable.tsx
interface Column<T> {
  key: keyof T
  header: string
  render?: (value: any, row: T) => React.ReactNode
  width?: string
}

interface MasterDataTableProps<T extends { id: string; is_active: boolean }> {
  columns: Column<T>[]
  data: T[]
  onEdit: (row: T) => void
  onToggleActive: (row: T) => void
  loading?: boolean
}

export function MasterDataTable<T extends { id: string; is_active: boolean }>({
  columns, data, onEdit, onToggleActive, loading
}: MasterDataTableProps<T>) {
  return (
    <DataTable
      columns={[
        ...columns,
        {
          id: 'actions',
          header: '액션',
          cell: ({ row }) => (
            <div className="flex gap-2">
              <button onClick={() => onEdit(row.original)}
                className="text-xs px-2 py-1 border rounded hover:bg-gray-50">수정</button>
              <button onClick={() => onToggleActive(row.original)}
                className={cn("text-xs px-2 py-1 border rounded",
                  row.original.is_active ? "text-red-600 hover:bg-red-50" : "text-green-600 hover:bg-green-50")}>
                {row.original.is_active ? '비활성화' : '활성화'}
              </button>
            </div>
          )
        }
      ]}
      data={data}
      loading={loading}
    />
  )
}
```

---

## Step 16: CodeEditor 컴포넌트

```typescript
// components/mes/master/CodeEditor.tsx
interface CodeEditorProps {
  fields: FormField[]
  onSubmit: (data: any) => void
  defaultValues?: any
  mode: 'create' | 'edit'
}

export function CodeEditor({ fields, onSubmit, defaultValues, mode }: CodeEditorProps) {
  const form = useForm({ defaultValues })
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {fields.map(field => (
          <FormField key={field.name} control={form.control} name={field.name}
            rules={{ required: field.required ? `${field.label}은 필수입니다` : false }}
            render={({ field: f }) => (
              <FormItem>
                <FormLabel>{field.label}{field.required && <span className="text-red-500 ml-1">*</span>}</FormLabel>
                <FormControl>
                  {field.type === 'select' ? (
                    <Select onValueChange={f.onChange} defaultValue={f.value}>
                      <SelectTrigger><SelectValue placeholder={`${field.label} 선택`} /></SelectTrigger>
                      <SelectContent>
                        {field.options?.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input {...f} disabled={mode === 'edit' && field.immutable} />
                  )}
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ))}
        <Button type="submit">{mode === 'create' ? '등록' : '저장'}</Button>
      </form>
    </Form>
  )
}
```

---

## Step 17: StandardDocViewer 컴포넌트

```typescript
// components/mes/master/StandardDocViewer.tsx
export function StandardDocViewer({ standard }: { standard: WorkStandard }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <h3 className="font-semibold">{standard.title}</h3>
        <VersionBadge version={standard.version} isCurrent={standard.is_current} />
      </div>
      <ol className="space-y-3">
        {standard.steps.map(step => (
          <li key={step.seq} className="flex gap-4 p-3 bg-gray-50 rounded-lg">
            <span className="flex-shrink-0 w-8 h-8 bg-blue-600 text-white rounded-full
              flex items-center justify-center text-sm font-bold">{step.seq}</span>
            <div>
              <div className="font-medium">{step.title}</div>
              <div className="text-sm text-gray-600 mt-1">{step.description}</div>
              {step.condition && (
                <div className="text-xs text-blue-600 mt-1 bg-blue-50 px-2 py-1 rounded">
                  조건: {step.condition}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
```

---

## Step 18: 서브페이지 구현 전략

| 페이지 | 경로 | 컴포넌트 조합 |
|--------|------|-------------|
| 인덱스 | `/master` | 6개 도메인 카드 링크 |
| 거래처 | `/master/customers` | MasterDataTable + CodeEditor Modal |
| 제품 | `/master/products` | MasterDataTable + CodeEditor Modal |
| 공정 | `/master/processes` | MasterDataTable + CodeEditor Modal + sequence 순서 표시 |
| 설비 | `/master/equipment` | MasterDataTable + CodeEditor Modal |
| 작업표준서 | `/master/work-standards` | 목록 + StandardDocViewer 사이드패널 + VersionBadge |
| 품질기준서 | `/master/quality-standards` | 목록 + 기준값 인라인 테이블 + VersionBadge |

---

## 완료 기준 (Gap Analysis 전 자체 점검)

| 항목 | 체크 |
|------|------|
| 거래처 CRUD + M2/M3 Lookup 반영 | ☐ |
| 코드 중복 방지 (등록 시 실시간 체크) | ☐ |
| 작업표준서 현행 버전 1개 보장 | ☐ |
| Lookup API 200ms 이내 | ☐ |
| 비활성 코드 조회 제외 (is_active 필터) | ☐ |
| manager 이상 역할만 수정/삭제 가능 | ☐ |
| audit_log MASTER_CHANGE 기록 | ☐ |
| TypeScript strict 오류 없음 | ☐ |
