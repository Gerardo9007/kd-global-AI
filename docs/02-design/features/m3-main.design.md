# Design: m3-main (수주견적AI관리)
> KD Global Tec MES — M3 수주견적AI관리 구현 설계
> 작성일: 2026-06-07 | Plan 기반

---

## 구현 체크리스트 (15 Steps)

- [ ] Step 1: DB 마이그레이션 — alembic/versions/006_m3_quotation.py
- [ ] Step 2: ORM 모델 — backend/app/models/quotation.py
- [ ] Step 3: Pydantic 스키마 — backend/app/schemas/quotation.py
- [ ] Step 4: 백엔드 라우터 — backend/app/routers/drawings.py + quotations.py + boms.py (21 EP)
- [ ] Step 5: main.py에 drawings / quotations / boms 라우터 등록
- [ ] Step 6: MSW Mock 데이터 — mocks/data/quotation.json
- [ ] Step 7: MSW 핸들러 — mocks/handlers/quotation.ts (21 핸들러)
- [ ] Step 8: 서비스 레이어 — lib/api/endpoints/quotation.ts
- [ ] Step 9: CadUploadZone 컴포넌트
- [ ] Step 10: AnalysisStepIndicator 컴포넌트
- [ ] Step 11: FeatureTable + FeatureCorrectionModal 컴포넌트
- [ ] Step 12: QuoteLineTable 컴포넌트
- [ ] Step 13: BomTreeTable 컴포넌트 + ApprovalPanel 컴포넌트 + ConfidenceBadge 컴포넌트
- [ ] Step 14: 8개 페이지 구현 (cad-upload, cad-analysis, recognition, auto-quote, ml-analysis, bom, list, approval)
- [ ] Step 15: MSW browser.ts에 quotationHandlers 등록

---

## 파일 구조

```
backend/
  alembic/versions/006_m3_quotation.py        # Step 1
  app/
    models/quotation.py                        # Step 2
    schemas/quotation.py                       # Step 3
    routers/
      drawings.py                              # Step 4 (7 EP)
      quotations.py                            # Step 4 (11 EP)
      boms.py                                  # Step 4 (3 EP)
    adapters/
      base.py                                  # AI Adapter ABC
      drawing_analyzer_mock.py
      quotation_estimator_mock.py
      bom_generator_mock.py
    tasks/
      drawing_tasks.py                         # Celery 비동기 분석
    main.py                                    # Step 5 (수정)

frontend/src/
  mocks/
    data/quotation.json                        # Step 6
    handlers/quotation.ts                      # Step 7 (신규)
    browser.ts                                 # Step 15 (수정)
  lib/api/endpoints/quotation.ts              # Step 8
  components/mes/quotation/
    CadUploadZone.tsx                          # Step 9
    AnalysisStepIndicator.tsx                  # Step 10
    FeatureTable.tsx                           # Step 11
    FeatureCorrectionModal.tsx                 # Step 11
    QuoteLineTable.tsx                         # Step 12
    BomTreeTable.tsx                           # Step 13
    ApprovalPanel.tsx                          # Step 13
    ConfidenceBadge.tsx                        # Step 13
  app/(dashboard)/quotation/
    cad-upload/page.tsx                        # Step 14
    cad-analysis/page.tsx                      # Step 14
    recognition/page.tsx                       # Step 14
    auto-quote/page.tsx                        # Step 14
    ml-analysis/page.tsx                       # Step 14
    bom/page.tsx                               # Step 14
    list/page.tsx                              # Step 14
    approval/page.tsx                          # Step 14
```

---

## Step 1: DB 마이그레이션 (006_m3_quotation.py)

```python
# cad_files 테이블
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("drawing_no",    String(50),  unique=True, nullable=False)   # DWG-YYYYMM-NNN
Column("format",        String(10),  nullable=False)                # DWG | PDF
Column("file_size",     BigInteger,  nullable=False)                # bytes
Column("s3_key",        String(300), nullable=False)                # MinIO/S3 object key
Column("uploader_id",   UUID, ForeignKey("users.id"), nullable=True)
Column("status",        String(30),  default="uploaded")            # uploaded/analyzing/done/failed
Column("customer",      String(100), nullable=True)
Column("description",   Text,        nullable=True)
Column("uploaded_at",   TIMESTAMP(timezone=True), server_default="NOW()")

# ai_analysis_jobs 테이블
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("drawing_id",    UUID, ForeignKey("cad_files.id"), nullable=False)
Column("status",        String(30),  default="pending")             # pending/running/done/failed
Column("step",          String(50),  nullable=True)                 # parsing/recognition/dimension/complete
Column("progress",      Integer,     default=0)                     # 0~100
Column("started_at",    TIMESTAMP(timezone=True), nullable=True)
Column("completed_at",  TIMESTAMP(timezone=True), nullable=True)
Column("error_msg",     Text, nullable=True)

# quotations 테이블
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("cad_file_id",   UUID, ForeignKey("cad_files.id"), nullable=True)
Column("customer",      String(100), nullable=False)
Column("title",         String(200), nullable=False)
Column("status",        String(30),  default="draft")               # draft/submitted/approved/rejected
Column("total_cost",    Numeric(18,2), default=0)
Column("profit_rate",   Numeric(5,2),  default=20.0)               # %
Column("version",       Integer,     default=1)
Column("accuracy_status", String(30), nullable=True)               # ok | review_required
Column("approved_by",   UUID, ForeignKey("users.id"), nullable=True)
Column("approved_at",   TIMESTAMP(timezone=True), nullable=True)
Column("reject_reason", Text, nullable=True)
Column("approve_reason", Text, nullable=True)
Column("created_at",    TIMESTAMP(timezone=True), server_default="NOW()")
Column("updated_at",    TIMESTAMP(timezone=True), server_default="NOW()", onupdate="NOW()")

# quotation_lines 테이블
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("quotation_id",  UUID, ForeignKey("quotations.id", ondelete="CASCADE"), nullable=False)
Column("item_name",     String(200), nullable=False)
Column("material_cost", Numeric(18,2), default=0)
Column("process_cost",  Numeric(18,2), default=0)
Column("qty",           Integer,     default=1)
Column("unit_price",    Numeric(18,2), default=0)
Column("subtotal",      Numeric(18,2), default=0)                  # unit_price × qty

# bom_items 테이블
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("quotation_id",  UUID, ForeignKey("quotations.id", ondelete="CASCADE"), nullable=False)
Column("parent_id",     UUID, ForeignKey("bom_items.id"), nullable=True)  # 계층 트리 자기참조
Column("part_no",       String(50),  nullable=False)
Column("part_name",     String(200), nullable=False)
Column("material",      String(100), nullable=True)
Column("qty",           Numeric(10,3), default=1)
Column("unit",          String(20),  default="개")
Column("process",       String(100), nullable=True)
Column("version",       Integer,     default=1)
Column("is_locked",     Boolean,     default=False)                # BOM 승인 후 잠금

# feature_corrections 테이블
Column("id",            UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("drawing_id",    UUID, ForeignKey("cad_files.id"), nullable=False)
Column("feature_id",    String(100), nullable=False)               # MongoDB feature document id
Column("corrector_id",  UUID, ForeignKey("users.id"), nullable=True)
Column("original_value", JSONB,  nullable=True)
Column("corrected_value", JSONB, nullable=True)
Column("reason",        Text,  nullable=True)
Column("corrected_at",  TIMESTAMP(timezone=True), server_default="NOW()")
```

**MongoDB 컬렉션: drawing_features**
```json
{
  "drawing_id": "uuid-string",
  "features": [
    {
      "id": "feat-001",
      "type": "cylinder",
      "dimensions": { "diameter": 150.0, "length": 400.0 },
      "material": "STS304",
      "confidence": 0.92,
      "corrected": false
    }
  ],
  "analyzed_at": "2026-06-07T10:00:00Z",
  "model_version": "yolov8-mock-v1"
}
```

**시드 데이터**:
- cad_files 2건 (DWG 1건, PDF 1건, status=done)
- quotations 3건 (draft 1 / submitted 1 / approved 1)
- quotation_lines 각 3~5라인
- bom_items 계층 구조 1식 (parent 1건 + child 3건)

---

## Step 2: ORM 모델 (models/quotation.py)

```python
class CadFile(Base):
    __tablename__ = "cad_files"
    id / drawing_no / format / file_size / s3_key / uploader_id
    status / customer / description / uploaded_at
    jobs:    Mapped[list["AiAnalysisJob"]]  = relationship(back_populates="drawing")
    quotations: Mapped[list["Quotation"]]  = relationship(back_populates="cad_file")

class AiAnalysisJob(Base):
    __tablename__ = "ai_analysis_jobs"
    id / drawing_id / status / step / progress / started_at / completed_at / error_msg
    drawing: Mapped["CadFile"] = relationship(back_populates="jobs")

class Quotation(Base):
    __tablename__ = "quotations"
    id / cad_file_id / customer / title / status
    total_cost / profit_rate / version / accuracy_status
    approved_by / approved_at / reject_reason / approve_reason
    created_at / updated_at
    lines: Mapped[list["QuotationLine"]] = relationship(cascade="all, delete-orphan")
    bom_items: Mapped[list["BomItem"]]   = relationship(cascade="all, delete-orphan")
    cad_file: Mapped["CadFile"]          = relationship(back_populates="quotations")

class QuotationLine(Base):
    __tablename__ = "quotation_lines"
    id / quotation_id / item_name / material_cost / process_cost / qty / unit_price / subtotal

class BomItem(Base):
    __tablename__ = "bom_items"
    id / quotation_id / parent_id / part_no / part_name
    material / qty / unit / process / version / is_locked
    children: Mapped[list["BomItem"]] = relationship(
        foreign_keys=[parent_id], back_populates="parent"
    )
    parent:   Mapped[Optional["BomItem"]] = relationship(
        foreign_keys=[parent_id], back_populates="children", remote_side=[id]
    )

class FeatureCorrection(Base):
    __tablename__ = "feature_corrections"
    id / drawing_id / feature_id / corrector_id
    original_value / corrected_value / reason / corrected_at
```

---

## Step 3: Pydantic 스키마 (schemas/quotation.py)

```python
# --- CAD / Drawing ---
class DrawingUploadUrlRequest(BaseModel):
    drawing_no: str
    format: Literal["DWG", "PDF"]
    file_size: int
    customer: Optional[str] = None
    description: Optional[str] = None

class DrawingUploadUrlResponse(BaseModel):
    drawing_id: str
    presigned_url: str          # MinIO/S3 PUT URL
    expires_in: int = 3600      # seconds

class DrawingAnalyzeResponse(BaseModel):
    job_id: str
    status: str                 # pending

class AnalysisStatusOut(BaseModel):
    job_id: str
    status: str                 # pending/running/done/failed
    step: Optional[str]         # parsing/recognition/dimension/complete
    progress: int               # 0~100
    error_msg: Optional[str] = None

class FeatureOut(BaseModel):
    id: str
    type: str                   # cylinder / plate / hole / flange ...
    dimensions: dict            # 형상 타입별 자유 형태 JSON
    material: Optional[str]
    confidence: float           # 0.0 ~ 1.0
    corrected: bool = False

class FeatureCorrectionCreate(BaseModel):
    corrected_value: dict
    reason: str

# --- Quotation ---
class QuotationCreate(BaseModel):
    drawing_id: Optional[str] = None
    customer: str
    title: str
    profit_rate: float = 20.0

class QuotationUpdate(BaseModel):
    title: Optional[str] = None
    profit_rate: Optional[float] = None
    status: Optional[str] = None

class QuotationLineOut(BaseModel):
    id: str
    item_name: str
    material_cost: float
    process_cost: float
    qty: int
    unit_price: float
    subtotal: float

class QuotationOut(BaseModel):
    id: str
    customer: str
    title: str
    status: str                 # draft/submitted/approved/rejected
    total_cost: float
    profit_rate: float
    version: int
    accuracy_status: Optional[str]   # ok | review_required
    approved_by: Optional[str]
    approved_at: Optional[str]
    reject_reason: Optional[str]
    lines: list[QuotationLineOut] = []
    created_at: str
    updated_at: str

class QuotationListOut(BaseModel):
    items: list[QuotationOut]
    total: int
    page: int
    page_size: int

class SimilarQuotationOut(BaseModel):
    id: str
    title: str
    customer: str
    total_cost: float
    similarity_score: float     # 0.0~1.0

class QuotationApproveRequest(BaseModel):
    reason: Optional[str] = None   # 이윤율 < 15% 시 필수 (BR-4)

class QuotationRejectRequest(BaseModel):
    reason: str                    # 반려 사유 필수 (R-M3-19)

# --- BOM ---
class BomItemCreate(BaseModel):
    parent_id: Optional[str] = None
    part_no: str
    part_name: str
    material: Optional[str] = None
    qty: float = 1
    unit: str = "개"
    process: Optional[str] = None

class BomItemUpdate(BaseModel):
    part_name: Optional[str] = None
    material: Optional[str] = None
    qty: Optional[float] = None
    unit: Optional[str] = None
    process: Optional[str] = None

class BomItemOut(BaseModel):
    id: str
    parent_id: Optional[str]
    part_no: str
    part_name: str
    material: Optional[str]
    qty: float
    unit: str
    process: Optional[str]
    version: int
    is_locked: bool
    children: list["BomItemOut"] = []   # 재귀 계층

class BomOut(BaseModel):
    quotation_id: str
    version: int
    is_locked: bool
    items: list[BomItemOut]

class RoutingStepOut(BaseModel):
    step_no: int
    operation: str              # 절단/선반/용접/도장
    machine: Optional[str]
    duration_min: int
    note: Optional[str] = None
```

---

## Step 4: 백엔드 라우터

### routers/drawings.py (7 엔드포인트)

```
POST /api/v1/drawings/upload-url
  Body:  DrawingUploadUrlRequest
  Response: DrawingUploadUrlResponse
  Logic: CadFile DB 저장 → MinIO presigned PUT URL 발급
         (STORAGE_ENDPOINT 환경변수: MinIO=http://minio:9000, S3=https://s3.amazonaws.com)

POST /api/v1/drawings/{id}/analyze
  Response: DrawingAnalyzeResponse
  Logic: AiAnalysisJob 생성 → Celery task 큐 푸시 → job_id 반환

GET  /api/v1/drawings/{id}/status
  Response: AnalysisStatusOut
  Logic: AiAnalysisJob 조회 (폴링용, 2초 간격)

GET  /api/v1/drawings/{id}/features
  Response: list[FeatureOut]
  Logic: MongoDB drawing_features 컬렉션 조회

PATCH /api/v1/drawings/{id}/features/{fid}
  Body:  FeatureCorrectionCreate
  Response: FeatureOut (수정된 feature)
  Logic: MongoDB feature 업데이트 + feature_corrections 테이블 감사로그 기록 (BR-6)

DELETE /api/v1/drawings/{id}/features/{fid}
  Response: 204 No Content
  Logic: MongoDB feature 삭제

GET  /api/v1/drawings/{id}/features/{fid}/corrections
  Response: list[FeatureCorrectionOut]
  Logic: feature_corrections 테이블 이력 조회
```

### routers/quotations.py (11 엔드포인트)

```
GET  /api/v1/quotations
  Query: page, page_size, status, customer, date_from, date_to
  Response: QuotationListOut

POST /api/v1/quotations
  Body:  QuotationCreate
  Response: QuotationOut
  Logic: Mock XGBoost 호출(QuotationEstimatorMock) → 라인별 비용 산출
         accuracy ±5% 초과 시 accuracy_status="review_required" (BR-1)

GET  /api/v1/quotations/{id}
  Response: QuotationOut (lines 포함)

PATCH /api/v1/quotations/{id}
  Body:  QuotationUpdate
  Response: QuotationOut
  Logic: status=approved/submitted 인 경우 수정 불가
         profit_rate 또는 unit_price 변경 시 version +1 분기 저장 (BR-7)

DELETE /api/v1/quotations/{id}
  Response: 204 No Content

GET  /api/v1/quotations/{id}/similar
  Response: list[SimilarQuotationOut] (최대 5건)
  Logic: Redis 캐시 키 "similar:{id}" TTL 1시간 조회
         캐시 미스 → Mock 유사도 계산 후 캐시 저장 (R-M3-12)

POST /api/v1/quotations/{id}/export
  Response: PDF binary (Content-Type: application/pdf)
  Logic: ReportLab 생성
         status != approved 이면 "DRAFT" 워터마크 강제 삽입 (BR-3, R-M3-20)

POST /api/v1/quotations/{id}/submit
  Response: QuotationOut (status=submitted)
  Logic: status=draft → submitted 전환

POST /api/v1/quotations/{id}/approve
  Body:  QuotationApproveRequest
  Response: QuotationOut (status=approved)
  Logic: profit_rate < 15.0 이면 reason 필수 검증 (BR-4, R-M3-18)
         approved_by=현재사용자, approved_at=NOW()

POST /api/v1/quotations/{id}/reject
  Body:  QuotationRejectRequest
  Response: QuotationOut (status=rejected)
  Logic: reason 필수 검증 (R-M3-19), reject_reason 저장

POST /api/v1/quotations/{id}/bom
  Response: BomOut
  Logic: BomGeneratorMock 호출 → bom_items 생성
```

### routers/boms.py (3 엔드포인트)

```
GET  /api/v1/boms/{quotation_id}
  Response: BomOut (items 계층 트리 포함)
  Logic: bom_items 재귀 계층 빌드 (parent_id 기준)

PATCH /api/v1/boms/{quotation_id}
  Body:  list[BomItemUpdate]
  Response: BomOut
  Logic: is_locked=true 이면 403 Forbidden (BR-5, R-M3-15)

POST /api/v1/boms/{quotation_id}/approve
  Response: BomOut (is_locked=true)
  Logic: 모든 bom_items.is_locked=true 일괄 업데이트 (BR-5)

GET  /api/v1/boms/{quotation_id}/routing
  Response: list[RoutingStepOut]
  Logic: Mock 공정 라우팅 제안 (절단→선반→용접→도장 기본 4단계)
```

---

## Step 5: main.py 라우터 등록

```python
# backend/app/main.py 에 아래 3줄 추가 (통합 단계에서 실제 수정)
from app.routers import drawings, quotations, boms

app.include_router(drawings.router,   prefix="/api/v1/drawings",   tags=["drawings"])
app.include_router(quotations.router, prefix="/api/v1/quotations", tags=["quotations"])
app.include_router(boms.router,       prefix="/api/v1/boms",       tags=["boms"])
```

---

## Step 6: MSW Mock 데이터 (mocks/data/quotation.json)

```json
{
  "drawings": [
    {
      "id": "cad-001",
      "drawing_no": "DWG-202606-001",
      "format": "DWG",
      "file_size": 2048000,
      "s3_key": "drawings/2026/06/DWG-202606-001.dwg",
      "status": "done",
      "customer": "(주)한국화학",
      "description": "반응기 몸체 도면",
      "uploaded_at": "2026-06-01T09:00:00Z"
    },
    {
      "id": "cad-002",
      "drawing_no": "DWG-202606-002",
      "format": "PDF",
      "file_size": 1024000,
      "s3_key": "drawings/2026/06/DWG-202606-002.pdf",
      "status": "analyzing",
      "customer": "(주)대한기계",
      "description": "교반기 임펠러 도면",
      "uploaded_at": "2026-06-05T14:30:00Z"
    }
  ],
  "analysisJobs": [
    {
      "job_id": "job-001",
      "drawing_id": "cad-001",
      "status": "done",
      "step": "complete",
      "progress": 100,
      "started_at": "2026-06-01T09:05:00Z",
      "completed_at": "2026-06-01T09:08:00Z"
    },
    {
      "job_id": "job-002",
      "drawing_id": "cad-002",
      "status": "running",
      "step": "recognition",
      "progress": 55,
      "started_at": "2026-06-05T14:35:00Z",
      "completed_at": null
    }
  ],
  "features": {
    "cad-001": [
      { "id": "feat-001", "type": "cylinder",  "dimensions": { "diameter": 1200, "length": 2500 }, "material": "STS304",   "confidence": 0.95, "corrected": false },
      { "id": "feat-002", "type": "flange",    "dimensions": { "outer_dia": 1400, "bolt_count": 16 }, "material": "STS304",  "confidence": 0.88, "corrected": false },
      { "id": "feat-003", "type": "nozzle",    "dimensions": { "diameter": 100,  "projection": 150 }, "material": "STS316L", "confidence": 0.62, "corrected": false },
      { "id": "feat-004", "type": "manhole",   "dimensions": { "diameter": 500 }, "material": "STS304", "confidence": 0.91, "corrected": false }
    ]
  },
  "quotations": [
    {
      "id": "quot-001",
      "cad_file_id": "cad-001",
      "customer": "(주)한국화학",
      "title": "반응기 R-2026-001 견적",
      "status": "approved",
      "total_cost": 48500000,
      "profit_rate": 22.0,
      "version": 2,
      "accuracy_status": "ok",
      "approved_by": "manager-001",
      "approved_at": "2026-06-03T15:00:00Z",
      "reject_reason": null,
      "created_at": "2026-06-01T10:00:00Z",
      "updated_at": "2026-06-03T15:00:00Z",
      "lines": [
        { "id": "line-001", "item_name": "몸체 재료비(STS304)", "material_cost": 18000000, "process_cost": 0,       "qty": 1, "unit_price": 18000000, "subtotal": 18000000 },
        { "id": "line-002", "item_name": "용접 가공비",          "material_cost": 0,       "process_cost": 8500000,  "qty": 1, "unit_price": 8500000,  "subtotal": 8500000 },
        { "id": "line-003", "item_name": "노즐 어셈블리",        "material_cost": 3200000, "process_cost": 1200000,  "qty": 4, "unit_price": 1100000,  "subtotal": 4400000 },
        { "id": "line-004", "item_name": "이윤(22%)",            "material_cost": 0,       "process_cost": 0,        "qty": 1, "unit_price": 8800000,  "subtotal": 8800000 }
      ]
    },
    {
      "id": "quot-002",
      "cad_file_id": null,
      "customer": "(주)대한기계",
      "title": "교반기 A-2026-005 견적",
      "status": "submitted",
      "total_cost": 32100000,
      "profit_rate": 18.5,
      "version": 1,
      "accuracy_status": "review_required",
      "approved_by": null,
      "approved_at": null,
      "reject_reason": null,
      "created_at": "2026-06-04T11:00:00Z",
      "updated_at": "2026-06-04T11:00:00Z",
      "lines": [
        { "id": "line-005", "item_name": "임펠러 재료비(STS316L)", "material_cost": 9500000, "process_cost": 0, "qty": 1, "unit_price": 9500000, "subtotal": 9500000 },
        { "id": "line-006", "item_name": "기계가공비",              "material_cost": 0, "process_cost": 7200000, "qty": 1, "unit_price": 7200000, "subtotal": 7200000 }
      ]
    },
    {
      "id": "quot-003",
      "cad_file_id": null,
      "customer": "(주)서울산업",
      "title": "건조기 D-2026-002 견적",
      "status": "draft",
      "total_cost": 0,
      "profit_rate": 20.0,
      "version": 1,
      "accuracy_status": null,
      "approved_by": null,
      "approved_at": null,
      "reject_reason": null,
      "created_at": "2026-06-06T09:00:00Z",
      "updated_at": "2026-06-06T09:00:00Z",
      "lines": []
    }
  ],
  "similar": {
    "quot-002": [
      { "id": "quot-001", "title": "반응기 R-2026-001 견적", "customer": "(주)한국화학", "total_cost": 48500000, "similarity_score": 0.82 },
      { "id": "hist-010", "title": "교반기 A-2025-018 견적", "customer": "(주)대한기계", "total_cost": 29800000, "similarity_score": 0.76 }
    ]
  },
  "boms": {
    "quot-001": {
      "quotation_id": "quot-001",
      "version": 1,
      "is_locked": true,
      "items": [
        {
          "id": "bom-001", "parent_id": null, "part_no": "R-BODY-001",
          "part_name": "반응기 본체",  "material": "STS304", "qty": 1, "unit": "식", "process": "용접", "version": 1, "is_locked": true,
          "children": [
            { "id": "bom-002", "parent_id": "bom-001", "part_no": "R-SHELL-001", "part_name": "쉘", "material": "STS304", "qty": 1, "unit": "개", "process": "롤링", "version": 1, "is_locked": true, "children": [] },
            { "id": "bom-003", "parent_id": "bom-001", "part_no": "R-HEAD-001",  "part_name": "경판(상)", "material": "STS304", "qty": 1, "unit": "개", "process": "프레스", "version": 1, "is_locked": true, "children": [] },
            { "id": "bom-004", "parent_id": "bom-001", "part_no": "R-NZL-001",  "part_name": "노즐 SET", "material": "STS316L", "qty": 4, "unit": "개", "process": "선반", "version": 1, "is_locked": true, "children": [] }
          ]
        }
      ]
    }
  },
  "routing": {
    "quot-001": [
      { "step_no": 1, "operation": "재료 절단", "machine": "플라즈마 절단기", "duration_min": 120, "note": null },
      { "step_no": 2, "operation": "선반 가공", "machine": "CNC 선반",        "duration_min": 240, "note": "노즐 가공 포함" },
      { "step_no": 3, "operation": "용접",      "machine": "TIG 용접기",      "duration_min": 480, "note": "STS304 전용 와이어" },
      { "step_no": 4, "operation": "도장·마감", "machine": null,              "duration_min": 120, "note": "경면 연마 후 출하" }
    ]
  }
}
```

---

## Step 7: MSW 핸들러 (mocks/handlers/quotation.ts)

```typescript
import { http, HttpResponse } from 'msw'
import data from '../data/quotation.json'

const BASE = 'http://localhost:8000/api/v1'

export const quotationHandlers = [

  // --- Drawings ---
  http.post(`${BASE}/drawings/upload-url`, async ({ request }) => {
    const body = await request.json() as any
    return HttpResponse.json({
      drawing_id: `cad-${Date.now()}`,
      presigned_url: `http://localhost:9000/drawings/${body.drawing_no}.${body.format.toLowerCase()}?token=mock`,
      expires_in: 3600,
    })
  }),

  http.post(`${BASE}/drawings/:id/analyze`, ({ params }) => {
    return HttpResponse.json({ job_id: `job-${params.id}`, status: 'pending' })
  }),

  http.get(`${BASE}/drawings/:id/status`, ({ params }) => {
    const job = data.analysisJobs.find(j => j.drawing_id === params.id)
    return job
      ? HttpResponse.json(job)
      : HttpResponse.json({ job_id: null, status: 'pending', step: 'parsing', progress: 10 })
  }),

  http.get(`${BASE}/drawings/:id/features`, ({ params }) => {
    const features = (data.features as any)[params.id as string] ?? []
    return HttpResponse.json(features)
  }),

  http.patch(`${BASE}/drawings/:id/features/:fid`, async ({ params, request }) => {
    const body = await request.json() as any
    const features = (data.features as any)[params.id as string] ?? []
    const feat = features.find((f: any) => f.id === params.fid)
    if (!feat) return new HttpResponse(null, { status: 404 })
    return HttpResponse.json({ ...feat, ...body.corrected_value, corrected: true })
  }),

  http.delete(`${BASE}/drawings/:id/features/:fid`, () => {
    return new HttpResponse(null, { status: 204 })
  }),

  // --- Quotations ---
  http.get(`${BASE}/quotations`, ({ request }) => {
    const url = new URL(request.url)
    const status = url.searchParams.get('status')
    const customer = url.searchParams.get('customer')
    let items = [...data.quotations]
    if (status)   items = items.filter(q => q.status === status)
    if (customer) items = items.filter(q => q.customer.includes(customer))
    return HttpResponse.json({ items, total: items.length, page: 1, page_size: 20 })
  }),

  http.post(`${BASE}/quotations`, async ({ request }) => {
    const body = await request.json() as any
    const newQuot = {
      id: `quot-${Date.now()}`,
      ...body,
      status: 'draft',
      total_cost: 35000000,
      version: 1,
      accuracy_status: 'ok',
      approved_by: null, approved_at: null, reject_reason: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      lines: [
        { id: `line-${Date.now()}-1`, item_name: '재료비 (AI 산출)', material_cost: 18000000, process_cost: 0, qty: 1, unit_price: 18000000, subtotal: 18000000 },
        { id: `line-${Date.now()}-2`, item_name: '가공비 (AI 산출)', material_cost: 0, process_cost: 10000000, qty: 1, unit_price: 10000000, subtotal: 10000000 },
        { id: `line-${Date.now()}-3`, item_name: `이윤(${body.profit_rate ?? 20}%)`, material_cost: 0, process_cost: 0, qty: 1, unit_price: 7000000, subtotal: 7000000 },
      ],
    }
    return HttpResponse.json(newQuot, { status: 201 })
  }),

  http.get(`${BASE}/quotations/:id`, ({ params }) => {
    const q = data.quotations.find(q => q.id === params.id)
    return q ? HttpResponse.json(q) : new HttpResponse(null, { status: 404 })
  }),

  http.patch(`${BASE}/quotations/:id`, async ({ params, request }) => {
    const q = data.quotations.find(q => q.id === params.id)
    if (!q) return new HttpResponse(null, { status: 404 })
    const body = await request.json() as any
    return HttpResponse.json({ ...q, ...body, version: (q.version ?? 1) + 1, updated_at: new Date().toISOString() })
  }),

  http.delete(`${BASE}/quotations/:id`, () => new HttpResponse(null, { status: 204 })),

  http.get(`${BASE}/quotations/:id/similar`, ({ params }) => {
    const similar = (data.similar as any)[params.id as string] ?? []
    return HttpResponse.json(similar)
  }),

  http.post(`${BASE}/quotations/:id/export`, ({ params }) => {
    const q = data.quotations.find(q => q.id === params.id)
    const isDraft = !q || q.status !== 'approved'
    // Mock: PDF binary 대신 JSON 응답 (실 구현에서 ReportLab 바이너리 반환)
    return HttpResponse.json({ message: 'PDF generated', watermark: isDraft ? 'DRAFT' : null })
  }),

  http.post(`${BASE}/quotations/:id/submit`, ({ params }) => {
    const q = data.quotations.find(q => q.id === params.id)
    if (!q) return new HttpResponse(null, { status: 404 })
    return HttpResponse.json({ ...q, status: 'submitted' })
  }),

  http.post(`${BASE}/quotations/:id/approve`, async ({ params, request }) => {
    const q = data.quotations.find(q => q.id === params.id)
    if (!q) return new HttpResponse(null, { status: 404 })
    const body = await request.json() as any
    // BR-4: profit_rate < 15% 이면 reason 필수
    if ((q.profit_rate ?? 20) < 15 && !body.reason) {
      return HttpResponse.json({ detail: '이윤율 15% 미만: 승인 사유 필수' }, { status: 422 })
    }
    return HttpResponse.json({ ...q, status: 'approved', approved_at: new Date().toISOString(), approve_reason: body.reason })
  }),

  http.post(`${BASE}/quotations/:id/reject`, async ({ params, request }) => {
    const q = data.quotations.find(q => q.id === params.id)
    if (!q) return new HttpResponse(null, { status: 404 })
    const body = await request.json() as any
    if (!body.reason) return HttpResponse.json({ detail: '반려 사유 필수' }, { status: 422 })
    return HttpResponse.json({ ...q, status: 'rejected', reject_reason: body.reason })
  }),

  http.post(`${BASE}/quotations/:id/bom`, ({ params }) => {
    const bom = (data.boms as any)[params.id as string]
    if (bom) return HttpResponse.json(bom)
    return HttpResponse.json({
      quotation_id: params.id,
      version: 1,
      is_locked: false,
      items: [
        { id: 'bom-new-001', parent_id: null, part_no: 'BODY-001', part_name: '본체 어셈블리', material: 'STS304', qty: 1, unit: '식', process: '용접', version: 1, is_locked: false, children: [] }
      ]
    })
  }),

  // --- BOMs ---
  http.get(`${BASE}/boms/:quotationId`, ({ params }) => {
    const bom = (data.boms as any)[params.quotationId as string]
    return bom ? HttpResponse.json(bom) : new HttpResponse(null, { status: 404 })
  }),

  http.patch(`${BASE}/boms/:quotationId`, async ({ params, request }) => {
    const bom = (data.boms as any)[params.quotationId as string]
    if (!bom) return new HttpResponse(null, { status: 404 })
    if (bom.is_locked) return HttpResponse.json({ detail: 'BOM이 잠금 상태입니다' }, { status: 403 })
    return HttpResponse.json(bom)
  }),

  http.post(`${BASE}/boms/:quotationId/approve`, ({ params }) => {
    const bom = (data.boms as any)[params.quotationId as string]
    if (!bom) return new HttpResponse(null, { status: 404 })
    return HttpResponse.json({ ...bom, is_locked: true })
  }),

  http.get(`${BASE}/boms/:quotationId/routing`, ({ params }) => {
    const routing = (data.routing as any)[params.quotationId as string] ?? []
    return HttpResponse.json(routing)
  }),
]
```

---

## Step 8: 서비스 레이어 (lib/api/endpoints/quotation.ts)

```typescript
import { apiClient } from '../client'

export const quotationApi = {
  // --- Drawings ---
  getUploadUrl: (body: {
    drawing_no: string; format: 'DWG' | 'PDF'; file_size: number;
    customer?: string; description?: string
  }) => apiClient.post('/drawings/upload-url', body),

  startAnalysis:   (id: string) => apiClient.post(`/drawings/${id}/analyze`),
  getAnalysisStatus: (id: string) => apiClient.get(`/drawings/${id}/status`),
  getFeatures:     (id: string) => apiClient.get(`/drawings/${id}/features`),
  correctFeature:  (id: string, fid: string, body: { corrected_value: object; reason: string }) =>
    apiClient.patch(`/drawings/${id}/features/${fid}`, body),
  deleteFeature:   (id: string, fid: string) => apiClient.delete(`/drawings/${id}/features/${fid}`),

  // --- Quotations ---
  listQuotations: (params?: {
    page?: number; page_size?: number;
    status?: string; customer?: string; date_from?: string; date_to?: string
  }) => apiClient.get('/quotations', { params }),

  createQuotation: (body: {
    drawing_id?: string; customer: string; title: string; profit_rate?: number
  }) => apiClient.post('/quotations', body),

  getQuotation:    (id: string) => apiClient.get(`/quotations/${id}`),
  updateQuotation: (id: string, body: object) => apiClient.patch(`/quotations/${id}`, body),
  deleteQuotation: (id: string) => apiClient.delete(`/quotations/${id}`),
  getSimilar:      (id: string) => apiClient.get(`/quotations/${id}/similar`),
  exportPdf:       (id: string) => apiClient.post(`/quotations/${id}/export`, {}, { responseType: 'blob' }),
  submitQuotation: (id: string) => apiClient.post(`/quotations/${id}/submit`),
  approveQuotation:(id: string, body: { reason?: string }) => apiClient.post(`/quotations/${id}/approve`, body),
  rejectQuotation: (id: string, body: { reason: string }) => apiClient.post(`/quotations/${id}/reject`, body),
  generateBom:     (id: string) => apiClient.post(`/quotations/${id}/bom`),

  // --- BOMs ---
  getBom:          (quotationId: string) => apiClient.get(`/boms/${quotationId}`),
  updateBom:       (quotationId: string, body: object) => apiClient.patch(`/boms/${quotationId}`, body),
  approveBom:      (quotationId: string) => apiClient.post(`/boms/${quotationId}/approve`),
  getRouting:      (quotationId: string) => apiClient.get(`/boms/${quotationId}/routing`),
}
```

---

## Step 9: CadUploadZone 컴포넌트

```tsx
// 경로: components/mes/quotation/CadUploadZone.tsx

interface CadUploadZoneProps {
  onUploadComplete: (drawingId: string) => void
  accept?: string[]           // 기본: ['.dwg', '.pdf']
  maxSizeMb?: number          // 기본: 100
}

// 렌더링 구조:
// <div onDragOver onDrop>
//   {!file ? (
//     <UploadPlaceholder>   // 파일 선택 또는 드래그&드롭
//       [DWG/PDF 아이콘] "도면 파일을 끌어다 놓거나 클릭하세요"
//       "지원 형식: DWG, PDF | 최대 100MB"
//       <input type="file" hidden ref={inputRef} accept=".dwg,.pdf" />
//     </UploadPlaceholder>
//   ) : (
//     <FilePreview>         // 선택된 파일 정보
//       [파일명] [크기] [형식 배지]
//       <ProgressBar value={uploadProgress} />   // 업로드 진행률 0~100
//       {error && <AlertBanner type="error" message={error} />}
//     </FilePreview>
//   )}
// </div>

// 상태:
//   file: File | null
//   uploadProgress: number      // 0~100
//   uploading: boolean
//   error: string | null

// 업로드 플로우:
//   1. 파일 선택/드롭 → 크기·형식 검증 (100MB, .dwg/.pdf)
//   2. POST /drawings/upload-url → { drawing_id, presigned_url }
//   3. XMLHttpRequest.upload.onprogress → uploadProgress 업데이트
//   4. PUT presigned_url (S3/MinIO 직접 전송)
//   5. 완료 → onUploadComplete(drawing_id) 콜백
```

---

## Step 10: AnalysisStepIndicator 컴포넌트

```tsx
// 경로: components/mes/quotation/AnalysisStepIndicator.tsx

type AnalysisStep = 'parsing' | 'recognition' | 'dimension' | 'complete'

interface AnalysisStepIndicatorProps {
  currentStep: AnalysisStep | null
  progress: number        // 0~100
  status: 'pending' | 'running' | 'done' | 'failed'
  errorMsg?: string | null
}

// 4단계 정의:
const STEPS = [
  { id: 'parsing',     label: '도면 파싱',  icon: FileIcon },
  { id: 'recognition', label: '형상 인식',  icon: ScanIcon },
  { id: 'dimension',   label: '치수 추출',  icon: RulerIcon },
  { id: 'complete',    label: '분석 완료',  icon: CheckCircleIcon },
]

// 렌더링:
// 수평 스텝 바 (4개 원 + 연결선)
//   완료 단계:    filled green circle + checkmark
//   현재 단계:    animated pulse circle (blue) + 단계명
//   미완료 단계:  empty gray circle
// 현재 진행률 ProgressBar (전체 너비, 0~100)
// status=failed → AlertBanner(type=error, message=errorMsg)

// 폴링 로직 (페이지에서 관리, 이 컴포넌트는 순수 뷰):
//   useEffect → setInterval(2000ms) → quotationApi.getAnalysisStatus(drawingId)
//   status=done 또는 failed → clearInterval
```

---

## Step 11: FeatureTable + FeatureCorrectionModal 컴포넌트

### FeatureTable

```tsx
// 경로: components/mes/quotation/FeatureTable.tsx

interface FeatureTableProps {
  features: FeatureOut[]
  onCorrect: (featureId: string, correctedValue: object, reason: string) => void
  onDelete:  (featureId: string) => void
  loading?: boolean
}

// 테이블 컬럼:
// | 형상 타입 | 치수 (JSON 렌더) | 재질 | 신뢰도(ConfidenceBadge) | 보정여부 | 액션(보정/삭제) |

// 신뢰도 < 0.7인 행:
//   - 행 배경 bg-red-50
//   - ConfidenceBadge(red)
//   - "확인 필수" 텍스트 표시 (R-M3-7)

// 보정 버튼 → FeatureCorrectionModal open
// 삭제 버튼 → onDelete 콜백 (확인 다이얼로그 포함)
```

### FeatureCorrectionModal

```tsx
// 경로: components/mes/quotation/FeatureCorrectionModal.tsx

interface FeatureCorrectionModalProps {
  open: boolean
  feature: FeatureOut | null
  onClose: () => void
  onSave:  (featureId: string, correctedValue: object, reason: string) => void
}

// MESModal 컴포넌트 래핑
// 필드:
//   - 형상 타입 (readonly 표시)
//   - 치수 편집 (형상 타입에 따라 동적 필드: diameter, length 등)
//   - 재질 선택 (Select: STS304 / STS316L / CS / AL)
//   - 보정 사유 (Textarea, 필수)
// 저장 시: PATCH /drawings/{id}/features/{fid} → feature_corrections 기록 (BR-6)
```

---

## Step 12: QuoteLineTable 컴포넌트

```tsx
// 경로: components/mes/quotation/QuoteLineTable.tsx

interface QuoteLineTableProps {
  lines: QuotationLineOut[]
  editable?: boolean          // false이면 수정 불가 (approved 상태)
  onLinesChange?: (lines: QuotationLineOut[]) => void
}

// 테이블 컬럼:
// | # | 항목명 | 재료비 | 가공비 | 수량 | 단가(편집) | 소계(자동계산) |

// 인라인 편집:
//   - editable=true: 단가·수량 셀 클릭 → Input 편집
//   - 수량 × 단가 → 소계 자동 계산 (실시간)
//   - 마지막 행: "합계" 행 (bold, 전체 소계 합산)

// 하단 요약:
//   SummaryCard × 4:
//     총액 (합계) | 재료비 합 | 가공비 합 | 이윤율(%)
//
// 이윤율 편집 Input (0~100 범위 검증)
// 저장 시 PATCH /quotations/{id} → version +1 분기 (BR-7)
```

---

## Step 13: BomTreeTable + ApprovalPanel + ConfidenceBadge

### BomTreeTable

```tsx
// 경로: components/mes/quotation/BomTreeTable.tsx

interface BomTreeTableProps {
  items: BomItemOut[]         // 루트 레벨만 전달 (children 재귀 포함)
  isLocked: boolean
  onItemUpdate?: (id: string, data: Partial<BomItemUpdate>) => void
}

// 계층 트리 렌더 (최대 3단계):
//   루트 행: expand/collapse toggle [▶/▼]
//   들여쓰기: depth × 24px 좌측 패딩
//
// 컬럼: | 확장 | 품번 | 품명 | 재질 | 수량(편집) | 단위 | 공정(편집) | 잠금상태 |
//
// isLocked=true: 편집 불가, 배경 bg-gray-50, 잠금 아이콘 표시 (R-M3-15)
// isLocked=false: 수량·공정 인라인 편집

// 재귀 렌더 함수:
//   renderRows(items: BomItemOut[], depth: number): JSX.Element[]
```

### ApprovalPanel

```tsx
// 경로: components/mes/quotation/ApprovalPanel.tsx

interface ApprovalPanelProps {
  quotation: QuotationOut
  currentUserRole: 'manager' | 'operator' | 'viewer'
  onSubmit:  () => void
  onApprove: (reason?: string) => void
  onReject:  (reason: string) => void
}

// 상태 머신 UI:
//   draft      → [제출] 버튼 활성 (operator/manager)
//   submitted  → [승인] [반려] 버튼 활성 (manager만)
//   approved   → 승인 완료 배지 + 승인일시·담당자
//   rejected   → 반려 사유 표시 박스 (AlertBanner type=warning)
//
// 이윤율 < 15% 승인 시: MESModal 열어 사유 입력 요구 (BR-4)
// 반려 시: MESModal 열어 사유 입력 요구 (R-M3-19)
//
// 이력 타임라인 (하단):
//   created_at / submitted_at / approved_at|rejected_at 단계별 표시
//   ApprovalPanel 내 인라인 타임라인 (LotTimeline 패턴 참조)
```

### ConfidenceBadge

```tsx
// 경로: components/mes/quotation/ConfidenceBadge.tsx

interface ConfidenceBadgeProps {
  value: number       // 0.0 ~ 1.0
  showValue?: boolean // 기본 true
}

// 색상 로직:
//   value >= 0.9  → bg-green-50  text-green-700  border-green-200  레이블: "높음"
//   value >= 0.7  → bg-yellow-50 text-yellow-700 border-yellow-200 레이블: "보통"
//   value <  0.7  → bg-red-50    text-red-700    border-red-200    레이블: "낮음 ⚠"
//
// 표시: "{레이블} {value*100:.0f}%"  예: "높음 92%"
// 용도: FeatureTable 신뢰도 컬럼, recognition 페이지
```

---

## Step 14: 페이지 구현 상세

### `/quotation/cad-upload` (CAD 파일 업로드)

```
PageHeader (title: CAD 도면 업로드, breadcrumb: 수주견적 > 도면 업로드)

<Grid cols-2>
  <Left>
    CadUploadZone
      onUploadComplete → router.push('/quotation/cad-analysis?id={drawingId}')

  <Right>
    SummaryCard (업로드 가이드)
      - 지원 형식: DWG(AutoCAD), PDF 스캔 도면
      - 최대 파일 크기: 100MB
      - 업로드 후 AI 분석 자동 시작
    AlertBanner (tip: "도면 품질이 높을수록 AI 인식 정확도가 향상됩니다")

상태: drawingId(string|null), uploadDone(boolean)
데이터 흐름: CadUploadZone → onUploadComplete(id) → router.push
```

### `/quotation/cad-analysis` (AI 분석 진행)

```
PageHeader (title: AI 도면 분석)
SearchParams: id (drawing_id)

<Card>
  도면 정보 요약 (drawing_no, format, customer, 업로드일시)

<Card>
  AnalysisStepIndicator
    currentStep / progress / status / errorMsg
    폴링: useEffect → setInterval(2000ms) → quotationApi.getAnalysisStatus(id)
    status=done → AlertBanner(success: "분석 완료") + [인식 결과 보기] 버튼
    status=failed → AlertBanner(error) + [재시도] 버튼

  [분석 시작] 버튼 (status=uploaded인 경우만 활성)
    → quotationApi.startAnalysis(id)

상태: job(AnalysisStatusOut|null), polling(boolean)
```

### `/quotation/recognition` (Feature 인식 결과)

```
PageHeader (title: 도면 인식 결과, actions: [견적 산출] 버튼)
SearchParams: id (drawing_id)

AlertBanner (신뢰도 < 0.7 Feature 건수 > 0 이면 경고 표시, R-M3-7)
  예: "⚠ 3개 형상의 신뢰도가 낮습니다. 수동 보정 후 견적을 진행하세요."

FeatureTable
  features: quotationApi.getFeatures(id) 결과
  onCorrect → quotationApi.correctFeature(id, fid, body) → features 재조회
  onDelete  → quotationApi.deleteFeature(id, fid)        → features 재조회

[견적 산출] 버튼:
  → POST /quotations (drawing_id=id, customer, title 입력 모달)
  → 완료 시 router.push('/quotation/auto-quote?id={quotationId}')

상태: features(FeatureOut[]), correctionModal({open, feature})
```

### `/quotation/auto-quote` (자동 견적 결과)

```
PageHeader (title: 자동 견적, actions: [PDF 출력] [ML 분석])
SearchParams: id (quotation_id)

{accuracy_status==='review_required' &&
  AlertBanner(warning: "AI 정확도 ±5% 초과 — 검토 필요", BR-1)}

<Grid cols-3>
  SummaryCard (총 견적금액, 재료비, 가공비, 이윤율)

QuoteLineTable
  lines: quotation.lines
  editable: quotation.status === 'draft'
  onLinesChange → quotationApi.updateQuotation(id, {...})

<Sidebar>
  유사 견적 사례 목록 (quotationApi.getSimilar(id))
  SimilarQuotationItem × 최대 5건
    (제목, 고객사, 총액, 유사도 배지)

[PDF 출력] → quotationApi.exportPdf(id) (DRAFT 워터마크 포함, BR-3)
[ML 분석] → router.push('/quotation/ml-analysis?id={id}')
[BOM 생성] → quotationApi.generateBom(id) → router.push('/quotation/bom?id={id}')

상태: quotation(QuotationOut|null), similar(SimilarQuotationOut[])
```

### `/quotation/ml-analysis` (AI 비용 분석)

```
PageHeader (title: AI 비용 분석)
SearchParams: id (quotation_id)

SegmentControl (분석 기간: 최근 3건 / 최근 6건 / 전체)

<Grid cols-2>
  <BarChart>
    title: "비용 항목별 구성"
    data: [재료비, 가공비, 이윤] → 각 금액 + 비중(%)
    colors: [blue, orange, green]

  <BarChart>
    title: "유사 견적 비용 비교"
    data: similar 5건 비교 (총액 기준)

<Card>
  XGBoost 주요 영향 요인 (Mock)
  | 요인 | 영향도(%) |
  | 재질(STS304) | 38% |
  | 두께(12mm)   | 22% |
  | 용접 길이    | 19% |
  | 노즐 수량    | 12% |
  | 후처리 항목  | 9%  |

상태: quotation(QuotationOut|null), similar(SimilarQuotationOut[])
```

### `/quotation/bom` (BOM 관리)

```
PageHeader (title: BOM 관리, actions: [공정 라우팅 보기] [BOM 승인])
SearchParams: id (quotation_id)

{bom.is_locked &&
  AlertBanner(info: "BOM이 승인·잠금 상태입니다. 수정 불가 (BR-5)")}

BomTreeTable
  items: bom.items
  isLocked: bom.is_locked
  onItemUpdate → quotationApi.updateBom(id, updatedItems)

<Collapsible title="공정 라우팅 제안">
  DataTable (step_no | 공정 | 설비 | 소요시간 | 비고)
  data: quotationApi.getRouting(id) 결과

[BOM 승인] 버튼 (is_locked=false 인 경우만):
  MESModal 확인 → quotationApi.approveBom(id) → is_locked=true

상태: bom(BomOut|null), routing(RoutingStepOut[])
```

### `/quotation/list` (견적 목록)

```
PageHeader (title: 견적 목록, actions: [+ 새 견적])

SummaryCard × 4 (전체 / draft / submitted / approved 건수)

FilterBar
  - 상태 Select (전체/draft/submitted/approved/rejected)
  - 고객사 Input
  - 날짜 범위 DateRangePicker

DataTable
  columns: | 견적번호 | 제목 | 고객사 | 총액 | 이윤율 | 상태(StatusBadge) | 버전 | 작성일 | 액션 |
  data: quotationApi.listQuotations(filters)
  pagination: page, page_size
  행 클릭 → router.push('/quotation/auto-quote?id={id}')
  액션: [상세보기] [승인/반려] [PDF] [삭제]

상태: quotations(QuotationListOut), filters({status,customer,date_from,date_to}), page(number)
```

### `/quotation/approval` (승인 워크플로우)

```
PageHeader (title: 견적 승인)
SearchParams: id (quotation_id)

<Grid cols-2>
  <Left>
    <Card title="견적 상세">
      견적 정보 요약 (제목, 고객사, 총액, 이윤율, 버전)
      QuoteLineTable (editable=false, 읽기 전용)

  <Right>
    ApprovalPanel
      quotation / currentUserRole / onSubmit / onApprove / onReject
      이윤율 < 15% 경고 배지 (AlertBanner type=warning, BR-4)

상태: quotation(QuotationOut|null), userRole(string)
데이터 흐름:
  onSubmit  → quotationApi.submitQuotation(id)  → 상태 갱신
  onApprove → quotationApi.approveQuotation(id, {reason?}) → 상태 갱신
  onReject  → quotationApi.rejectQuotation(id, {reason})   → 상태 갱신
```

---

## Step 15: browser.ts 핸들러 등록

```typescript
// frontend/src/mocks/browser.ts — 기존 핸들러 배열에 추가 (실제 수정은 통합 단계)
import { quotationHandlers } from './handlers/quotation'

export const worker = setupWorker(
  ...existingHandlers,
  ...quotationHandlers,    // 21개 핸들러 등록
)
```

---

## 주요 설계 결정 (Key Notes)

1. **AI Adapter ABC 패턴**: `backend/app/adapters/base.py`에 `DrawingAnalyzerBase`, `QuotationEstimatorBase`, `BomGeneratorBase` ABC 인터페이스 정의. Mock 구현체는 `*_mock.py`에 분리. 환경변수 `AI_ADAPTER=mock|real`로 주입 → 실 YOLO/XGBoost 교체 시 라우터 코드 변경 없음.

2. **Celery 비동기 분석 + 폴링**: `POST /drawings/{id}/analyze` 즉시 job_id 반환. Celery worker가 `drawing_tasks.analyze_drawing(job_id)` 실행 (4단계 시뮬레이션). 프론트엔드 `cad-analysis` 페이지는 2초 간격 `GET /drawings/{id}/status` 폴링 → `status=done|failed` 시 인터벌 클리어.

3. **오브젝트 스토리지 추상화**: presigned URL 발급 시 `STORAGE_ENDPOINT` 환경변수 1개로 MinIO(로컬) ↔ AWS S3(프로덕션) 전환. 클라이언트는 presigned URL에 직접 PUT 업로드하므로 백엔드 메모리에 파일이 올라오지 않음.

4. **견적 버전 분기**: `quotations.version` 필드를 이윤율/단가 수정 시 +1 증가. 현재 구현은 단일 레코드 in-place 업데이트 + version 카운터(단순). 전체 버전 이력 트리(별도 테이블)는 Phase 2에서 구현 (BR-7 최소 충족).

5. **PDF DRAFT 워터마크 강제 적용**: `POST /quotations/{id}/export` 엔드포인트에서 DB `status` 컬럼을 직접 조회 — 요청 파라미터가 아닌 서버 상태 기준으로 판단. `status != 'approved'`이면 ReportLab `canvas.setFillAlpha(0.15)` + `drawString("DRAFT")` 대각선 삽입 (BR-3).

6. **Redis 유사 견적 캐시**: `GET /quotations/{id}/similar` 호출 시 `Redis.get("similar:{id}")` → 캐시 히트면 즉시 반환. 미스 시 Mock 유사도 계산 후 `Redis.setex("similar:{id}", 3600, json)` 저장. 실 구현에서는 Feature 벡터 코사인 유사도 교체 예정.

7. **BOM 잠금 이중 검증**: `PATCH /boms/{quotationId}` 라우터에서 DB `is_locked` 재조회 후 `True`이면 `HTTP 403 Forbidden` 반환. 프론트엔드 `BomTreeTable`의 `isLocked` prop도 UI 비활성화 처리 — 클라이언트·서버 양쪽에서 이중 방어 (BR-5).
