# Design: m8-data-mgmt
> KD Global Tec MES — M8 데이터관리 구현 설계
> 작성일: 2026-06-08 | Plan 기반

---

## 구현 체크리스트 (18 Steps)

- [ ] Step 1: DB 마이그레이션 — 011_m8_data_mgmt.py
- [ ] Step 2: ORM 모델 — backend/app/models/data_mgmt.py
- [ ] Step 3: Pydantic 스키마 — backend/app/schemas/data_mgmt_schema.py
- [ ] Step 4: ERP 동기화 서비스 — backend/app/services/erp_sync_service.py
- [ ] Step 5: 통합 검색 서비스 — backend/app/services/search_service.py
- [ ] Step 6: 내보내기 서비스 — backend/app/services/export_service.py
- [ ] Step 7: 라우터 — backend/app/routers/data_mgmt.py (8 EP)
- [ ] Step 8: APScheduler 등록 — main.py
- [ ] Step 9: MSW Mock 데이터 — mocks/data/data-mgmt.json
- [ ] Step 10: MSW 핸들러 — mocks/handlers/data-mgmt.ts
- [ ] Step 11: 서비스 레이어 — lib/api/endpoints/data-mgmt.ts
- [ ] Step 12: DataSearchBar 컴포넌트
- [ ] Step 13: ExportPanel 컴포넌트
- [ ] Step 14: ChartBuilder 컴포넌트 (5종 차트)
- [ ] Step 15: TrainingDataTable 컴포넌트
- [ ] Step 16: /data/integration 페이지 (ERP 동기화 현황)
- [ ] Step 17: /data/search 페이지 + Digital Thread 뷰
- [ ] Step 18: /data/visualization, /data/download, /data/ai-training 페이지

---

## 파일 구조

```
backend/
  alembic/versions/011_m8_data_mgmt.py
  app/
    models/data_mgmt.py
    schemas/data_mgmt_schema.py
    services/
      erp_sync_service.py
      search_service.py
      export_service.py
    routers/data_mgmt.py              (신규)
    main.py                           (수정: data_mgmt 라우터 + APScheduler)

frontend/src/
  mocks/
    data/data-mgmt.json
    handlers/data-mgmt.ts
    browser.ts                        (수정)
  lib/api/endpoints/data-mgmt.ts
  components/mes/data/
    DataSearchBar.tsx
    ExportPanel.tsx
    ChartBuilder.tsx
    TrainingDataTable.tsx
    DigitalThreadTimeline.tsx
  app/(dashboard)/data-mgmt/
    integration/page.tsx
    search/page.tsx
    visualization/page.tsx
    download/page.tsx
    ai-training/page.tsx
```

---

## Step 1: DB 마이그레이션 (011_m8_data_mgmt.py)

```python
# erp_sync_log 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("synced_at", TIMESTAMP(timezone=True), server_default="NOW()")
Column("total_count", Integer, default=0)
Column("success_count", Integer, default=0)
Column("error_count", Integer, default=0)
Column("status", String(20))           # running / completed / failed
Column("triggered_by", String(50))     # scheduler / manual
Column("duration_sec", Float)

# erp_sync_errors 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("sync_id", UUID, ForeignKey("erp_sync_log.id"), nullable=False)
Column("record_id", String(100))
Column("field_name", String(100))
Column("error_type", String(50))       # missing_field / type_error / duplicate_lot
Column("raw_value", Text)
Column("created_at", TIMESTAMP(timezone=True), server_default="NOW()")

# data_exports 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("user_id", UUID, ForeignKey("users.id"), nullable=False)
Column("query_params", JSONB)
Column("format", String(10))           # xlsx / csv
Column("file_url", Text)
Column("row_count", Integer)
Column("status", String(20))           # pending / completed / failed
Column("expires_at", TIMESTAMP(timezone=True))
Column("created_at", TIMESTAMP(timezone=True), server_default="NOW()")

# ai_training_datasets 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("name", String(200), nullable=False)
Column("version", String(20), nullable=False)
Column("module_scope", JSONB)          # ["m2", "m4", "m5"]
Column("date_from", Date)
Column("date_to", Date)
Column("accuracy", Float)              # 정확성 0~100
Column("consistency", Float)           # 정합성 0~100
Column("linkage", Float)               # 연계성 0~100
Column("row_count", Integer)
Column("status", String(20), default="draft")
Column("created_by", UUID, ForeignKey("users.id"))
Column("created_at", TIMESTAMP(timezone=True), server_default="NOW()")

# PostgreSQL FTS 인덱스
Index("ix_receipts_fts", text("to_tsvector('korean', lot_id || ' ' || COALESCE(note,''))"),
      postgresql_using="gin")
```

---

## Step 4: ERP 동기화 서비스 (erp_sync_service.py)

```python
class ERPSyncService:
    ECOUNT_API_BASE = "https://api.ecount.com/ECERP/API"
    RATE_LIMIT = 60  # req/min

    async def sync(self, db: AsyncSession, triggered_by: str = "scheduler") -> dict:
        log = ERPSyncLog(triggered_by=triggered_by, status="running")
        db.add(log)
        await db.flush()

        start = time.time()
        errors = []
        success = 0

        try:
            # 이카운트 API — 수주 데이터
            orders = await self._fetch_ecount("/GetOrderList", limit=500)
            for order in orders:
                try:
                    await self._upsert_order(db, order)
                    success += 1
                except ValidationError as e:
                    errors.append(ERPSyncError(
                        sync_id=log.id, record_id=order.get("order_no"),
                        field_name=e.field, error_type="type_error", raw_value=str(e)
                    ))

            log.status = "completed"
            log.success_count = success
            log.error_count = len(errors)
            log.duration_sec = time.time() - start
            db.add_all(errors)
            await db.commit()
            return {"status": "completed", "success": success, "errors": len(errors)}

        except Exception as e:
            log.status = "failed"
            await db.commit()
            raise

    async def _fetch_ecount(self, endpoint: str, limit: int) -> list:
        # 이카운트 REST API v2 호출 (Rate Limit 준수)
        async with httpx.AsyncClient() as client:
            headers = {"Authorization": f"Bearer {settings.ECOUNT_API_KEY}"}
            response = await client.get(
                f"{self.ECOUNT_API_BASE}{endpoint}",
                headers=headers, params={"limit": limit}
            )
            return response.json().get("data", [])
```

---

## Step 5: 통합 검색 서비스 (search_service.py)

```python
class SearchService:
    async def search(self, db: AsyncSession, redis: Redis,
                     q: str, lot: Optional[str], module: Optional[str],
                     date_from: Optional[date], date_to: Optional[date],
                     page: int = 1, size: int = 20) -> dict:
        cache_key = f"search:{hashlib.md5(f'{q}{lot}{module}{date_from}{date_to}{page}'.encode()).hexdigest()}"
        cached = await redis.get(cache_key)
        if cached:
            return json.loads(cached)

        results = []
        # PostgreSQL FTS 검색
        if q:
            stmt = text("""
                SELECT 'receipt' as source, id::text, lot_id as code,
                       spec as description, received_at as created_at
                FROM receipts
                WHERE to_tsvector('simple', lot_id || ' ' || COALESCE(note,''))
                      @@ plainto_tsquery('simple', :q)
                LIMIT 50
            """)
            result = await db.execute(stmt, {"q": q})
            results.extend(result.mappings().all())

        if lot:
            # LOT 정확 매칭
            stmt = select(Receipt).where(Receipt.lot_id == lot)
            receipt = await db.scalar(stmt)
            if receipt:
                results.insert(0, {"source": "receipt", "id": str(receipt.id),
                                   "code": receipt.lot_id, "lot_id": receipt.lot_id})

        response = {"items": results, "total": len(results), "page": page}
        await redis.setex(cache_key, 60, json.dumps(response, default=str))
        return response

    async def get_digital_thread(self, db: AsyncSession, lot_id: str) -> dict:
        """LOT 기준 전 모듈 이력 타임라인"""
        receipt = await db.scalar(select(Receipt).where(Receipt.lot_id == lot_id))
        if not receipt:
            raise HTTPException(404, "LOT을 찾을 수 없습니다")

        timeline = [{"step": "입고", "source": "m2", "data": receipt.__dict__,
                     "timestamp": receipt.received_at}]
        # M5 공정 이력
        process_records = await db.scalars(
            select(ProcessRecord).where(ProcessRecord.lot_id == lot_id)
            .order_by(ProcessRecord.started_at)
        )
        for pr in process_records:
            timeline.append({"step": f"공정: {pr.process_code}", "source": "m5",
                             "data": pr.__dict__, "timestamp": pr.started_at})
        # M4 출하 이력
        shipment_item = await db.scalar(
            select(ShipmentItem).where(ShipmentItem.lot_id == lot_id)
        )
        if shipment_item:
            timeline.append({"step": "출하", "source": "m4",
                            "data": shipment_item.__dict__, "timestamp": shipment_item.created_at})

        return {"lot_id": lot_id, "timeline": sorted(timeline, key=lambda x: x["timestamp"])}
```

---

## Step 6: 내보내기 서비스 (export_service.py)

```python
class ExportService:
    async def create_export_job(self, db: AsyncSession, user_id: str,
                                 query_params: dict, format: str) -> dict:
        export = DataExport(
            user_id=user_id, query_params=query_params,
            format=format, status="pending",
            expires_at=datetime.utcnow() + timedelta(days=7)
        )
        db.add(export)
        await db.flush()
        # 비동기 처리 (BackgroundTasks)
        return {"export_id": str(export.id), "status": "pending"}

    async def process_export(self, export_id: str, db: AsyncSession):
        export = await db.get(DataExport, export_id)
        data = await self._query_data(db, export.query_params)

        if export.format == "xlsx":
            file_path = await self._write_xlsx(data, export_id)
        else:
            file_path = await self._write_csv(data, export_id)

        # S3 업로드 + presigned URL
        url = await self._upload_to_s3(file_path, f"exports/{export_id}.{export.format}")
        export.file_url = url
        export.row_count = len(data)
        export.status = "completed"
        await db.commit()

    async def _write_xlsx(self, data: list, export_id: str) -> str:
        wb = openpyxl.Workbook()
        ws = wb.active
        if data:
            ws.append(list(data[0].keys()))  # 헤더
            for row in data:
                ws.append(list(row.values()))
        path = f"/tmp/export_{export_id}.xlsx"
        wb.save(path)
        return path
```

---

## Step 7: 라우터 (data_mgmt.py)

```python
router = APIRouter(prefix="/api/v1/data", tags=["data-management"])

@router.get("/search")
async def search(q: Optional[str]=None, lot: Optional[str]=None,
                 module: Optional[str]=None, date_from: Optional[date]=None,
                 date_to: Optional[date]=None, page: int=1, size: int=20, ...):
    return await search_service.search(db, redis, q, lot, module, date_from, date_to, page, size)

@router.get("/digital-thread/{lot_id}")
async def get_digital_thread(lot_id: str, ...):
    return await search_service.get_digital_thread(db, lot_id)

@router.post("/erp/sync")
async def trigger_erp_sync(background_tasks: BackgroundTasks,
                            current_user=Depends(require_role(["manager","system_admin"]))):
    background_tasks.add_task(erp_sync_service.sync, db, "manual")
    return {"status": "started"}

@router.get("/erp/status")
async def get_erp_status(db=Depends(get_db)):
    last = await db.scalar(select(ERPSyncLog).order_by(ERPSyncLog.synced_at.desc()))
    errors = await db.scalars(
        select(ERPSyncError).where(ERPSyncError.sync_id == last.id).limit(20)
    ) if last else []
    return {"last_sync": last, "errors": list(errors)}

@router.post("/export")
async def create_export(data: ExportRequest, background_tasks: BackgroundTasks, ...):
    job = await export_service.create_export_job(db, str(current_user.id),
                                                   data.query_params, data.format)
    background_tasks.add_task(export_service.process_export, job["export_id"], db)
    return job

@router.get("/visualization")
async def get_visualization_data(metric: str, period: str, aggregation: str="daily", ...):
    return await search_service.aggregate_for_chart(db, redis, metric, period, aggregation)

@router.get("/ai-training/datasets")
@router.post("/ai-training/datasets")
@router.post("/ai-training/datasets/{id}/validate")
```

---

## Step 12: DataSearchBar 컴포넌트

```typescript
// components/mes/data/DataSearchBar.tsx
interface SearchFilters {
  q?: string
  lot?: string
  module?: string
  dateFrom?: string
  dateTo?: string
}

export function DataSearchBar({ onSearch }: { onSearch: (filters: SearchFilters) => void }) {
  const [filters, setFilters] = useState<SearchFilters>({})
  const debouncedSearch = useDebouncedCallback(onSearch, 300)

  return (
    <div className="bg-white p-4 rounded-lg border space-y-3">
      <div className="flex gap-3">
        <Input placeholder="키워드 검색 (자재명, 품목코드, 거래처...)"
          value={filters.q ?? ''}
          onChange={e => { setFilters(f => ({...f, q: e.target.value})); debouncedSearch({...filters, q: e.target.value}) }}
          className="flex-1"
        />
        <Input placeholder="LOT번호 (예: LOT-202601-NF-001)"
          value={filters.lot ?? ''}
          onChange={e => setFilters(f => ({...f, lot: e.target.value}))}
          className="w-64"
        />
      </div>
      <div className="flex gap-3 items-center">
        <Select onValueChange={v => setFilters(f => ({...f, module: v}))}>
          <SelectTrigger className="w-40"><SelectValue placeholder="모듈 전체" /></SelectTrigger>
          <SelectContent>
            {['m2','m3','m4','m5'].map(m => <SelectItem key={m} value={m}>{m.toUpperCase()}</SelectItem>)}
          </SelectContent>
        </Select>
        <DateRangePicker
          from={filters.dateFrom} to={filters.dateTo}
          onChange={(from, to) => setFilters(f => ({...f, dateFrom: from, dateTo: to}))}
        />
        <Button onClick={() => onSearch(filters)}>검색</Button>
        <Button variant="outline" onClick={() => { setFilters({}); onSearch({}) }}>초기화</Button>
      </div>
    </div>
  )
}
```

---

## Step 13: ExportPanel 컴포넌트

```typescript
// components/mes/data/ExportPanel.tsx
export function ExportPanel({ queryParams, totalRows }: { queryParams: any, totalRows: number }) {
  const [format, setFormat] = useState<'xlsx'|'csv'>('xlsx')
  const [selectedColumns, setSelectedColumns] = useState<string[]>([])
  const exportMutation = useMutation({
    mutationFn: (params: ExportRequest) => dataMgmtApi.createExport(params),
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <div>
          <p className="text-sm text-gray-600">내보낼 행 수</p>
          <p className="text-2xl font-bold">{totalRows.toLocaleString()}</p>
          {totalRows > 50000 && (
            <p className="text-xs text-orange-500">최대 50,000행까지 내보내기 가능</p>
          )}
        </div>
        <div className="flex gap-2">
          {(['xlsx','csv'] as const).map(f => (
            <button key={f} onClick={() => setFormat(f)}
              className={cn("px-4 py-2 rounded border",
                format === f ? "bg-blue-600 text-white" : "bg-white")}>
              .{f}
            </button>
          ))}
        </div>
      </div>
      <Button
        onClick={() => exportMutation.mutate({ queryParams, format, columns: selectedColumns })}
        disabled={exportMutation.isPending || totalRows === 0}
      >
        {exportMutation.isPending ? '준비 중...' : '다운로드'}
      </Button>
      {exportMutation.data?.file_url && (
        <a href={exportMutation.data.file_url} download className="text-blue-600 underline text-sm">
          파일 다운로드 (7일 유효)
        </a>
      )}
    </div>
  )
}
```

---

## Step 14: ChartBuilder 컴포넌트

```typescript
// components/mes/data/ChartBuilder.tsx
type ChartType = 'line' | 'bar' | 'pie' | 'scatter' | 'heatmap'

export function ChartBuilder({ data, chartType, xKey, yKey, height = 320 }:
  { data: any[]; chartType: ChartType; xKey: string; yKey: string; height?: number }) {

  if (chartType === 'line') return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data}>
        <XAxis dataKey={xKey} /><YAxis /><Tooltip /><Legend />
        <Line dataKey={yKey} stroke="#3b82f6" />
      </LineChart>
    </ResponsiveContainer>
  )
  if (chartType === 'bar') return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data}>
        <XAxis dataKey={xKey} /><YAxis /><Tooltip /><Legend />
        <Bar dataKey={yKey} fill="#3b82f6" />
      </BarChart>
    </ResponsiveContainer>
  )
  if (chartType === 'pie') return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie data={data} dataKey={yKey} nameKey={xKey} cx="50%" cy="50%">
          {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
        </Pie>
        <Tooltip /><Legend />
      </PieChart>
    </ResponsiveContainer>
  )
  return <div className="text-gray-400 text-center py-8">차트 유형 미지원</div>
}
```

---

## Step 17: /data/search 페이지 + Digital Thread

```typescript
// app/(dashboard)/data-mgmt/search/page.tsx
export default function DataSearchPage() {
  const [filters, setFilters] = useState<SearchFilters>({})
  const [selectedLot, setSelectedLot] = useState<string | null>(null)

  const { data: searchResults } = useQuery({
    queryKey: ['data-search', filters],
    queryFn: () => dataMgmtApi.search(filters),
    enabled: Object.keys(filters).some(k => filters[k as keyof SearchFilters]),
  })
  const { data: thread } = useQuery({
    queryKey: ['digital-thread', selectedLot],
    queryFn: () => dataMgmtApi.getDigitalThread(selectedLot!),
    enabled: !!selectedLot,
  })

  return (
    <div className="space-y-4 p-6">
      <DataSearchBar onSearch={setFilters} />
      {searchResults && (
        <DataTable
          columns={searchColumns}
          data={searchResults.items}
          onRowClick={row => row.lot_id && setSelectedLot(row.lot_id)}
        />
      )}
      {thread && (
        <Card title={`Digital Thread — ${selectedLot}`}>
          <DigitalThreadTimeline steps={thread.timeline} />
        </Card>
      )}
    </div>
  )
}
```

---

## 완료 기준 (Gap Analysis 전 자체 점검)

| 항목 | 체크 |
|------|------|
| ERP 동기화 1회 성공 + 오류 로그 기록 | ☐ |
| 통합 검색 1초 이내 응답 | ☐ |
| Digital Thread 5단계 이상 타임라인 | ☐ |
| xlsx/csv 내보내기 각 1건 성공 | ☐ |
| 5종 차트 모두 렌더링 | ☐ |
| AI 데이터셋 3개 품질 지표 자동 계산 | ☐ |
| 권한 제어 (executive 내보내기 403) | ☐ |
| TypeScript strict 오류 없음 | ☐ |
