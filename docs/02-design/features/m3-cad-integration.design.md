# m3-cad-integration Design Document

> **Summary**: M3 수주견적AI 모듈 — CAD 도면 업로드부터 AI 자동 견적 생성·BOM 자동생성·승인 워크플로우까지 백엔드+프론트엔드 통합 설계
>
> **Project**: KD Global Tec MES (경동글로벌텍)
> **Version**: 1.0
> **Author**: Frontend Architect (bkit)
> **Date**: 2026-05-29
> **Status**: Draft
> **Based On**: `m3-cad-integration.plan.md`, `docs/02-design/api/m3-m4.md`

---

## 1. 프로젝트 구조 (변경분)

현재 `backend/` 기준으로 M3 구현 시 추가·변경되는 경로:

```
backend/
├── app/
│   ├── routers/
│   │   ├── stub.py                        # M3 stub 2개 제거 (/quotations, /drawings/upload-url)
│   │   ├── drawings.py                    # [신규] 도면 업로드·분석·Feature 엔드포인트
│   │   └── quotations.py                  # [신규] 견적·BOM·승인 엔드포인트
│   ├── services/
│   │   ├── drawing_service.py             # [신규] 도면 비즈니스 로직 (presigned URL, 분석 트리거)
│   │   └── quotation_service.py           # [신규] 견적·BOM 비즈니스 로직 (원가계산, 승인흐름)
│   ├── adapters/
│   │   ├── __init__.py                    # [신규]
│   │   ├── base.py                        # [신규] ABC 인터페이스 정의
│   │   ├── drawing_analyzer_mock.py       # [신규] Mock AI 도면 분석 (3단계 시뮬레이션)
│   │   ├── quotation_estimator_mock.py    # [신규] Mock XGBoost 원가 계산
│   │   └── bom_generator_mock.py          # [신규] Mock GNN BOM/라우팅 생성
│   ├── models/
│   │   ├── drawing.py                     # [신규] Drawing SQLAlchemy 모델
│   │   └── quotation.py                   # [신규] Quotation, QuotationCostLine, BomNode, BomRouting 모델
│   ├── schemas/
│   │   ├── drawing.py                     # [신규] Pydantic v2 도면 요청/응답 스키마
│   │   └── quotation.py                   # [신규] 견적·BOM 스키마
│   ├── tasks/
│   │   ├── __init__.py                    # [신규] Celery app 인스턴스
│   │   └── drawing_tasks.py               # [신규] analyze_drawing Celery task
│   └── core/
│       ├── config.py                      # [수정] MinIO·Celery·MongoDB 환경변수 추가
│       └── storage.py                     # [신규] MinIO/S3 호환 클라이언트 래퍼
├── alembic/versions/
│   └── 002_m3_drawings_quotations.py      # [신규] Alembic 마이그레이션
├── docker-compose.yml                     # [수정] MinIO + Celery worker 서비스 추가
└── tests/
    ├── test_drawings.py                   # [신규] 도면 업로드·분석 단위 테스트
    └── test_quotations.py                 # [신규] 견적 CRUD·승인 단위 테스트

frontend/src/
├── lib/api/endpoints/
│   └── quotation.ts                       # [신규] 견적·도면 API 클라이언트
└── hooks/
    ├── use-quotation.ts                   # [신규] TanStack Query 견적 훅
    └── use-drawing-upload.ts              # [신규] presigned URL 업로드 + 상태 폴링 훅
```

---

## 2. Docker Compose 추가 (MinIO + Celery worker)

`docker-compose.yml`에 다음 서비스를 추가한다.

```yaml
services:
  # ── 기존 서비스 (postgres, redis, mongodb) 유지 ──────────────────────

  minio:
    image: minio/minio:latest
    container_name: kd-mes-minio
    ports:
      - "9000:9000"   # S3 API
      - "9001:9001"   # MinIO Console UI
    environment:
      MINIO_ROOT_USER: minioadmin
      MINIO_ROOT_PASSWORD: minioadmin
    command: server /data --console-address ":9001"
    volumes:
      - minio_data:/data
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:9000/minio/health/live"]
      interval: 30s
      timeout: 10s
      retries: 3

  minio-init:
    image: minio/mc:latest
    container_name: kd-mes-minio-init
    depends_on:
      minio:
        condition: service_healthy
    entrypoint: >
      /bin/sh -c "
      mc alias set local http://minio:9000 minioadmin minioadmin;
      mc mb --ignore-existing local/drawings;
      mc mb --ignore-existing local/quotations;
      mc anonymous set download local/quotations;
      exit 0;
      "

  celery-worker:
    build:
      context: ./backend
      dockerfile: Dockerfile
    container_name: kd-mes-celery-worker
    command: celery -A app.tasks worker --loglevel=info --concurrency=4 -Q analysis,bom_gen,pdf_render
    environment:
      DATABASE_URL: postgresql+asyncpg://mes_user:mes_pass_dev@postgres:5432/kd_mes_dev
      REDIS_URL: redis://redis:6381/0
      CELERY_BROKER_URL: redis://redis:6381/0
      MONGODB_URL: mongodb://mongodb:27017/kd_mes_dev
      MINIO_ENDPOINT: http://minio:9000
      MINIO_ACCESS_KEY: minioadmin
      MINIO_SECRET_KEY: minioadmin
      MINIO_BUCKET_DRAWINGS: drawings
      AI_ADAPTER_MODE: mock
    depends_on:
      - postgres
      - redis
      - mongodb
      - minio
    volumes:
      - ./backend:/app
    restart: unless-stopped

  celery-flower:
    image: mher/flower:latest
    container_name: kd-mes-flower
    ports:
      - "5555:5555"
    environment:
      CELERY_BROKER_URL: redis://redis:6381/0
    depends_on:
      - redis
    restart: unless-stopped

volumes:
  minio_data:
```

### 환경변수 추가 목록 (`.env.dev` 확장)

```ini
# MinIO (로컬) / AWS S3 (프로덕션) 공통
MINIO_ENDPOINT=http://localhost:9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET_DRAWINGS=drawings
MINIO_BUCKET_QUOTATIONS=quotations

# Celery
CELERY_BROKER_URL=redis://localhost:6381/0
CELERY_RESULT_BACKEND=redis://localhost:6381/1

# MongoDB (기존 MONGODB_URL 에서 이름 통일)
MONGODB_URL=mongodb://localhost:27017/kd_mes_dev

# AI Adapter
AI_ADAPTER_MODE=mock   # mock | real
```

---

## 3. DB 스키마 (Alembic 002)

### 3-1. PostgreSQL 테이블

```sql
-- ── drawings ─────────────────────────────────────────────────────────
CREATE TABLE drawings (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    drawing_no      VARCHAR(100),                      -- 사용자 입력 도면번호 (분석 시 확정)
    file_key        VARCHAR(500) NOT NULL,              -- MinIO/S3 오브젝트 키
    filename        VARCHAR(255) NOT NULL,
    file_size       BIGINT NOT NULL,                   -- bytes
    mime_type       VARCHAR(100) NOT NULL,             -- application/dwg|pdf|dxf
    file_hash       VARCHAR(64),                       -- SHA-256 (중복분석 방지용)
    status          VARCHAR(30) NOT NULL DEFAULT 'uploading',
                    -- uploading | uploaded | analyzing | done | failed
    customer_id     UUID,                              -- 사전 메타
    upload_id       VARCHAR(500),                      -- S3 multipart upload ID
    created_by      UUID NOT NULL REFERENCES users(id),
    tenant_id       UUID NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_drawings_tenant ON drawings(tenant_id);
CREATE INDEX idx_drawings_file_hash ON drawings(file_hash);
CREATE INDEX idx_drawings_drawing_no ON drawings(drawing_no);

-- ── drawing_analysis_jobs ─────────────────────────────────────────────
CREATE TABLE drawing_analysis_jobs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    drawing_id      UUID NOT NULL REFERENCES drawings(id) ON DELETE CASCADE,
    celery_task_id  VARCHAR(255) UNIQUE,               -- Celery task ID
    status          VARCHAR(30) NOT NULL DEFAULT 'queued',
                    -- queued | running | done | failed | cancelled
    overall_progress INT NOT NULL DEFAULT 0,           -- 0~100
    started_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    error_message   TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_analysis_jobs_drawing ON drawing_analysis_jobs(drawing_id);

-- ── quotations ───────────────────────────────────────────────────────
CREATE TABLE quotations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quote_no        VARCHAR(30) UNIQUE NOT NULL,       -- Q-2405-1 (자동채번)
    drawing_id      UUID REFERENCES drawings(id),
    customer_id     UUID NOT NULL,
    customer_name   VARCHAR(200) NOT NULL,
    quantity        INT NOT NULL DEFAULT 1,
    status          VARCHAR(30) NOT NULL DEFAULT 'draft',
                    -- draft | submitted | approved | rejected
    profit_rate     NUMERIC(5,2) NOT NULL DEFAULT 18.00,  -- %
    subtotal        BIGINT NOT NULL DEFAULT 0,         -- 소계(원)
    total           BIGINT NOT NULL DEFAULT 0,         -- 최종합계 = subtotal * (1 + profit_rate/100)
    accuracy        NUMERIC(6,3),                      -- AI 정확도 ±%
    accuracy_status VARCHAR(30),                       -- normal|warning|analyzing|rejected
    bom_status      VARCHAR(30) NOT NULL DEFAULT 'not_generated',
                    -- not_generated | draft | approved
    bom_version     INT NOT NULL DEFAULT 0,
    needs_recalc    BOOLEAN NOT NULL DEFAULT FALSE,    -- Feature 보정 후 재산출 필요
    notes           TEXT,
    delivery_date   DATE,
    submitted_at    TIMESTAMPTZ,
    approved_at     TIMESTAMPTZ,
    approved_by     UUID REFERENCES users(id),
    reject_reason   TEXT,
    low_margin_reason TEXT,                            -- BR-4: 이윤율 < 15% 승인 사유
    created_by      UUID NOT NULL REFERENCES users(id),
    tenant_id       UUID NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_quotations_tenant ON quotations(tenant_id);
CREATE INDEX idx_quotations_status ON quotations(status);
CREATE INDEX idx_quotations_drawing ON quotations(drawing_id);

-- ── quotation_cost_lines ─────────────────────────────────────────────
CREATE TABLE quotation_cost_lines (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_id    UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
    process         VARCHAR(50) NOT NULL,
                    -- material | laser_cut | welding | machining | surface
    label_ko        VARCHAR(100) NOT NULL,
    quantity        INT NOT NULL DEFAULT 1,
    unit_price      BIGINT NOT NULL DEFAULT 0,
    amount          BIGINT NOT NULL DEFAULT 0,         -- quantity * unit_price
    is_ai_generated BOOLEAN NOT NULL DEFAULT TRUE,
    corrected_by    UUID REFERENCES users(id),
    corrected_at    TIMESTAMPTZ,
    correction_reason TEXT,
    seq             INT NOT NULL DEFAULT 0
);
CREATE INDEX idx_cost_lines_quotation ON quotation_cost_lines(quotation_id);

-- ── bom_nodes ────────────────────────────────────────────────────────
CREATE TABLE bom_nodes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_id    UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
    parent_id       UUID REFERENCES bom_nodes(id),     -- NULL = 루트
    item_code       VARCHAR(100) NOT NULL,
    item_name       VARCHAR(200) NOT NULL,
    item_type       VARCHAR(30) NOT NULL,               -- assembly|sub_assembly|part
    quantity        NUMERIC(10,3) NOT NULL DEFAULT 1,
    unit            VARCHAR(20) NOT NULL DEFAULT 'EA',
    material        VARCHAR(100),
    specification   VARCHAR(500),                      -- 판재 6t 2000x1000
    bom_version     INT NOT NULL DEFAULT 1,
    is_ai_generated BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_bom_nodes_quotation ON bom_nodes(quotation_id, parent_id);

-- ── bom_routings ─────────────────────────────────────────────────────
CREATE TABLE bom_routings (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_id    UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
    bom_version     INT NOT NULL DEFAULT 1,
    sequence        INT NOT NULL,
    process         VARCHAR(100) NOT NULL,             -- 절단/벤딩/용접/가공/표면처리
    equipment       VARCHAR(200),
    estimated_hours NUMERIC(6,2) NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_bom_routings_quotation ON bom_routings(quotation_id, sequence);
```

### 3-2. MongoDB 컬렉션

```javascript
// features 컬렉션 — AI 인식 형상 원시 결과
{
  _id: ObjectId,
  drawing_id: "uuid-string",           // PostgreSQL drawings.id 참조
  tenant_id: "uuid-string",
  shape: "hole",                        // hole|slot|face|flange|nozzle
  label_ko: "홀",
  dimension: { diameter: 12 },          // 가변 구조
  material: "SUS304",
  thickness: 12.0,
  confidence: 0.87,                     // 0~1 (BR-2: < 0.7 needs_review)
  bbox: { x: 120.5, y: 340.2, width: 24.0, height: 24.0 },
  layer: "shape",                       // shape|dimension|material
  is_corrected: false,
  needs_review: false,                  // confidence < 0.7
  correction_history: [                 // BR-6 감사로그
    {
      user_id: "uuid",
      user_name: "홍길동",
      before: { dimension: { diameter: 10 } },
      after: { dimension: { diameter: 12 } },
      reason: "도면 재측정 결과 반영",
      corrected_at: "2026-05-29T09:00:00Z"
    }
  ],
  created_at: ISODate
}
// 인덱스: { drawing_id: 1 }, { drawing_id: 1, confidence: 1 }

// analysis_steps 컬렉션 — Celery 단계별 진행 상태
{
  _id: ObjectId,
  job_id: "celery-task-id",
  drawing_id: "uuid-string",
  steps: [
    {
      name: "autodesk_parse",
      label_ko: "Autodesk 도면 파싱",
      status: "done",                   // pending|running|done|failed
      progress: 100,
      duration_ms: 1200,
      detected_count: null,
      error_message: null
    },
    {
      name: "yolo_detect",
      label_ko: "YOLO 형상 인식",
      status: "done",
      progress: 100,
      duration_ms: 3800,
      detected_count: 14,
      error_message: null
    },
    {
      name: "ocr_extract",
      label_ko: "OCR 치수 추출",
      status: "running",
      progress: 60,
      duration_ms: null,
      detected_count: null,
      error_message: null
    },
    {
      name: "feature_refine",
      label_ko: "Feature 정제",
      status: "pending",
      progress: 0,
      duration_ms: null,
      detected_count: null,
      error_message: null
    }
  ],
  overall_progress: 65,
  warnings: [],
  started_at: ISODate,
  completed_at: null
}
// 인덱스: { job_id: 1 }, TTL 인덱스: { created_at: 1 } expireAfterSeconds: 86400

// audit_logs 컬렉션 — 견적·Feature 변경 감사로그 (append-only, BR-6/BR-7)
{
  _id: ObjectId,
  entity_type: "quotation",            // quotation|drawing_feature|bom_node
  entity_id: "uuid-string",
  action: "approve",                   // create|update|submit|approve|reject|feature_correct|bom_approve
  actor_id: "uuid-string",
  actor_name: "박진혁",
  before: { status: "submitted" },
  after: { status: "approved", approved_by: "..." },
  reason: null,
  tenant_id: "uuid-string",
  timestamp: ISODate
}
// 인덱스: { entity_id: 1, timestamp: -1 }, { actor_id: 1 }
```

---

## 4. Adapter 패턴 상세 코드

### 4-1. ABC 인터페이스 (`app/adapters/base.py`)

```python
from abc import ABC, abstractmethod


class DrawingAnalyzerBase(ABC):
    """CAD 도면 분석 인터페이스 — Mock ↔ Autodesk+YOLO+OCR 교체 가능"""

    @abstractmethod
    async def analyze(
        self,
        file_key: str,
        drawing_id: str,
        job_id: str,
        progress_callback,   # Callable[[str, int], Awaitable[None]]
    ) -> dict:
        """
        분석 실행. progress_callback(step_name, progress_pct) 를 각 단계에서 호출.

        Returns:
            {
                "features": list[dict],        # Feature 목록
                "accuracy": float,             # ±% 예측 정확도
                "warnings": list[str]
            }
        """
        ...


class QuotationEstimatorBase(ABC):
    """원가 계산 인터페이스 — Mock XGBoost ↔ 실 XGBoost 모델 교체 가능"""

    @abstractmethod
    async def estimate(self, features: list[dict], quantity: int) -> dict:
        """
        Returns:
            {
                "cost_lines": list[dict],      # 공정별 원가 라인
                "subtotal": int,               # 원
                "accuracy": float              # ±%
            }
        """
        ...


class BomGeneratorBase(ABC):
    """BOM 생성 인터페이스 — Mock GNN ↔ 실 GNN 모델 교체 가능"""

    @abstractmethod
    async def generate(self, quotation_id: str, features: list[dict]) -> dict:
        """
        Returns:
            {
                "nodes": list[dict],           # BOM 트리 노드
                "routing": list[dict],         # 공정 라우팅
                "total_estimated_hours": float
            }
        """
        ...
```

### 4-2. Mock 도면 분석기 (`app/adapters/drawing_analyzer_mock.py`)

```python
import asyncio
import uuid
from app.adapters.base import DrawingAnalyzerBase

_MOCK_FEATURES = [
    {
        "feature_id": None,          # 저장 시 UUID 할당
        "shape": "hole",
        "label_ko": "홀",
        "dimension": {"diameter": 12},
        "material": "SUS304",
        "thickness": 12.0,
        "confidence": 0.92,
        "bbox": {"x": 120.5, "y": 340.2, "width": 24.0, "height": 24.0},
        "layer": "shape",
    },
    {
        "feature_id": None,
        "shape": "flange",
        "label_ko": "플랜지",
        "dimension": {"diameter": 200, "bolt_circle": 160},
        "material": "SUS304",
        "thickness": 16.0,
        "confidence": 0.88,
        "bbox": {"x": 50.0, "y": 100.0, "width": 200.0, "height": 200.0},
        "layer": "shape",
    },
    {
        "feature_id": None,
        "shape": "nozzle",
        "label_ko": "노즐",
        "dimension": {"diameter": 50, "length": 150},
        "material": "SUS316L",
        "thickness": 8.0,
        "confidence": 0.65,           # < 0.7 → needs_review = True (BR-2)
        "bbox": {"x": 300.0, "y": 200.0, "width": 60.0, "height": 160.0},
        "layer": "shape",
    },
]

_STEPS = [
    ("autodesk_parse", "Autodesk 도면 파싱", 1.5),
    ("yolo_detect",    "YOLO 형상 인식",    3.0),
    ("ocr_extract",    "OCR 치수 추출",     2.5),
    ("feature_refine", "Feature 정제",      1.0),
]


class MockDrawingAnalyzer(DrawingAnalyzerBase):
    async def analyze(self, file_key, drawing_id, job_id, progress_callback) -> dict:
        for step_name, _label, delay in _STEPS:
            await progress_callback(step_name, 0)
            await asyncio.sleep(delay / 2)
            await progress_callback(step_name, 50)
            await asyncio.sleep(delay / 2)
            await progress_callback(step_name, 100)

        features = []
        for f in _MOCK_FEATURES:
            item = f.copy()
            item["feature_id"] = str(uuid.uuid4())
            item["drawing_id"] = drawing_id
            item["is_corrected"] = False
            item["needs_review"] = item["confidence"] < 0.7
            item["correction_history"] = []
            features.append(item)

        return {
            "features": features,
            "accuracy": 9.2,          # BR-1: > 5% → warning
            "warnings": [],
        }


def get_drawing_analyzer() -> DrawingAnalyzerBase:
    """환경변수 AI_ADAPTER_MODE 에 따라 구현체 반환"""
    from app.core.config import settings
    if settings.AI_ADAPTER_MODE == "real":
        # 향후: from app.adapters.drawing_analyzer_real import AutodeskYOLOAnalyzer
        # return AutodeskYOLOAnalyzer()
        raise NotImplementedError("실 Autodesk 어댑터 미구현 — AI_ADAPTER_MODE=mock 사용")
    return MockDrawingAnalyzer()
```

### 4-3. Mock 원가 계산기 (`app/adapters/quotation_estimator_mock.py`)

```python
import asyncio
from app.adapters.base import QuotationEstimatorBase

_UNIT_PRICES = {
    "material":  {"label_ko": "재료비",      "base": 1_200_000},
    "laser_cut": {"label_ko": "레이저 커팅", "base": 350_000},
    "welding":   {"label_ko": "용접",        "base": 800_000},
    "machining": {"label_ko": "가공/밀링",   "base": 600_000},
    "surface":   {"label_ko": "표면처리",    "base": 250_000},
}


class MockQuotationEstimator(QuotationEstimatorBase):
    async def estimate(self, features: list[dict], quantity: int) -> dict:
        await asyncio.sleep(0.3)   # 모델 추론 시뮬레이션

        # Feature 수·재질 복잡도 기반 간단 시뮬레이션
        complexity = 1.0 + len(features) * 0.05
        sus316_count = sum(1 for f in features if "316" in (f.get("material") or ""))
        complexity += sus316_count * 0.15

        lines = []
        subtotal = 0
        for process, info in _UNIT_PRICES.items():
            unit_price = int(info["base"] * complexity)
            amount = unit_price * quantity
            subtotal += amount
            lines.append({
                "process": process,
                "label_ko": info["label_ko"],
                "quantity": quantity,
                "unit_price": unit_price,
                "amount": amount,
                "is_ai_generated": True,
            })

        return {
            "cost_lines": lines,
            "subtotal": subtotal,
            "accuracy": 9.2,
        }


def get_quotation_estimator() -> QuotationEstimatorBase:
    from app.core.config import settings
    if settings.AI_ADAPTER_MODE == "real":
        raise NotImplementedError("실 XGBoost 어댑터 미구현")
    return MockQuotationEstimator()
```

### 4-4. Mock BOM 생성기 (`app/adapters/bom_generator_mock.py`)

```python
import asyncio
import uuid
from app.adapters.base import BomGeneratorBase


class MockBomGenerator(BomGeneratorBase):
    async def generate(self, quotation_id: str, features: list[dict]) -> dict:
        await asyncio.sleep(1.0)   # GNN 추론 시뮬레이션

        root_id = str(uuid.uuid4())
        body_id = str(uuid.uuid4())
        nozzle_id = str(uuid.uuid4())

        nodes = [
            {
                "id": root_id, "parent_id": None,
                "item_code": "REACTOR-001", "item_name": "반응기 본체 조립",
                "item_type": "assembly", "quantity": 1, "unit": "EA",
                "material": None, "specification": None,
            },
            {
                "id": body_id, "parent_id": root_id,
                "item_code": "BODY-SUS304", "item_name": "동체 SUS304",
                "item_type": "sub_assembly", "quantity": 1, "unit": "EA",
                "material": "SUS304", "specification": "판재 6t 2000×1000",
            },
            {
                "id": nozzle_id, "parent_id": root_id,
                "item_code": "NOZZLE-50A", "item_name": "노즐 50A",
                "item_type": "part", "quantity": 2, "unit": "EA",
                "material": "SUS316L", "specification": "Sch10",
            },
        ]

        routing = [
            {"sequence": 1, "process": "레이저 절단", "equipment": "레이저커팅기2", "estimated_hours": 2.0},
            {"sequence": 2, "process": "벤딩",       "equipment": "프레스브레이크1", "estimated_hours": 1.5},
            {"sequence": 3, "process": "용접",       "equipment": "TIG용접기3",     "estimated_hours": 3.5},
            {"sequence": 4, "process": "가공/밀링",  "equipment": "CNC머시닝센터1",  "estimated_hours": 1.2},
        ]

        return {
            "nodes": nodes,
            "routing": routing,
            "total_estimated_hours": sum(r["estimated_hours"] for r in routing),
        }


def get_bom_generator() -> BomGeneratorBase:
    from app.core.config import settings
    if settings.AI_ADAPTER_MODE == "real":
        raise NotImplementedError("실 GNN 어댑터 미구현")
    return MockBomGenerator()
```

---

## 5. API 엔드포인트 명세 (전체)

> 기존 `docs/02-design/api/m3-m4.md` 를 준수하되, 이 설계 문서에서는 구현 시 필요한 라우터별 상세 명세를 정리한다.

### 5-1. 도면 라우터 (`app/routers/drawings.py`)

| Method | Path | 설명 | 인증 권한 | 상태코드 |
|--------|------|------|----------|---------|
| POST | `/api/v1/drawings/upload-url` | presigned URL 발급 | ROLE_SALES, ROLE_ADMIN | 200 |
| POST | `/api/v1/drawings/{drawing_id}/complete-upload` | 멀티파트 업로드 완료 | ROLE_SALES, ROLE_ADMIN | 200 |
| POST | `/api/v1/drawings/{drawing_id}/analyze` | 분석 시작 (job_id 반환) | ROLE_SALES, ROLE_ADMIN | 202 |
| GET  | `/api/v1/analysis-jobs/{job_id}` | 분석 상태 폴링 | ROLE_SALES, ROLE_PRODUCTION | 200 |
| POST | `/api/v1/analysis-jobs/{job_id}/cancel` | 분석 취소 | ROLE_SALES, ROLE_ADMIN | 200 |
| GET  | `/api/v1/drawings/{drawing_id}/features` | Feature 목록 | ROLE_SALES, ROLE_PRODUCTION | 200 |
| PATCH | `/api/v1/drawings/{drawing_id}/features/{feature_id}` | Feature 수동 보정 | ROLE_SALES, ROLE_PRODUCTION | 200 |
| POST | `/api/v1/drawings/{drawing_id}/features` | Feature 수동 추가 | ROLE_SALES, ROLE_PRODUCTION | 201 |

#### `POST /api/v1/drawings/upload-url` — stub 교체 대상

```python
# 요청
class UploadUrlRequest(BaseModel):
    filename: str          # "DWG-C-051.dwg"
    file_size: int         # bytes (max 500MB = 524_288_000)
    content_type: str      # "application/dwg" | "application/pdf" | "image/vnd.dxf"
    customer_id: str | None = None

# 응답 200
class PartUploadUrl(BaseModel):
    part_number: int
    presigned_url: str
    expires_in: int        # seconds (기본 3600)

class UploadUrlResponse(BaseModel):
    drawing_id: str        # UUID (PostgreSQL drawings.id)
    upload_id: str         # MinIO multipart upload ID
    chunk_size: int        # 5 * 1024 * 1024 (5MB)
    parts: list[PartUploadUrl]
    s3_key: str            # "drawings/{year}/{month}/{drawing_id}/{filename}"
    complete_url: str      # "POST /api/v1/drawings/{drawing_id}/complete-upload"

# 에러
# 400 INVALID_REQUEST — 지원 안 되는 포맷(DWG/DXF/PDF 외)
# 413 PAYLOAD_TOO_LARGE — 500MB 초과
```

#### `POST /api/v1/drawings/{drawing_id}/analyze` — 분석 시작

```python
# 요청
class AnalyzeRequest(BaseModel):
    drawing_no: str
    customer_id: str
    notes: str | None = None
    force_rerun: bool = False

# 응답 202
class AnalyzeResponse(BaseModel):
    job_id: str            # Celery task ID
    drawing_id: str
    status: str            # "queued"
    estimated_duration_sec: int  # 8 (Mock) / 60~180 (실)
    websocket_topic: str   # "ws://.../ ws/analysis/{job_id}"

# 에러
# 409 CONFLICT — 이미 분석 중 or 완료 (force_rerun=false)
# 422 BUSINESS_RULE_VIOLATION — drawing.status != 'uploaded'
```

#### `GET /api/v1/drawings/{drawing_id}/features` — Feature 목록

```python
# 쿼리 파라미터
confidence_min: float = 0.0
confidence_max: float = 1.0
shape_type: str | None = None     # hole|slot|face|dimension
only_low_confidence: bool = False  # true → confidence < 0.7 만 반환
corrected_only: bool = False

# 응답 200
class FeatureListResponse(BaseModel):
    data: list[Feature]
    meta: MetaInfo
    summary: dict  # {total, avg_confidence, low_confidence_count}

# needs_review = confidence < 0.7 (BR-2)
```

### 5-2. 견적 라우터 (`app/routers/quotations.py`)

| Method | Path | 설명 | 인증 권한 | 상태코드 |
|--------|------|------|----------|---------|
| GET | `/api/v1/quotations` | 목록 (필터/페이지네이션) | ROLE_SALES, ROLE_PRODUCTION, ROLE_EXEC, ROLE_ADMIN | 200 |
| POST | `/api/v1/quotations` | 생성 (XGBoost 원가 산출) | ROLE_SALES | 201 |
| GET | `/api/v1/quotations/{id}` | 상세 | ROLE_SALES, ROLE_PRODUCTION, ROLE_EXEC, ROLE_ADMIN | 200 |
| PATCH | `/api/v1/quotations/{id}` | 수정 (이윤율·단가) | ROLE_SALES (draft/submitted), ROLE_ADMIN | 200 |
| DELETE | `/api/v1/quotations/{id}` | 삭제 (draft만) | ROLE_SALES (본인), ROLE_ADMIN | 204 |
| POST | `/api/v1/quotations/{id}/submit` | 결재 제출 | ROLE_SALES | 200 |
| POST | `/api/v1/quotations/{id}/approve` | 승인 (BR-4) | ROLE_EXEC, ROLE_ADMIN | 200 |
| POST | `/api/v1/quotations/{id}/reject` | 반려 (사유 필수) | ROLE_EXEC, ROLE_ADMIN | 200 |
| POST | `/api/v1/quotations/{id}/export` | PDF 출력 (BR-3 DRAFT) | ROLE_SALES, ROLE_PRODUCTION, ROLE_EXEC | 200 |
| GET | `/api/v1/quotations/{id}/similar-cases` | 유사 견적 | ROLE_SALES, ROLE_PRODUCTION, ROLE_EXEC | 200 |
| GET | `/api/v1/quotations/{id}/bom` | BOM 트리 | ROLE_SALES, ROLE_PRODUCTION | 200 |
| POST | `/api/v1/quotations/{id}/bom/generate` | BOM 자동생성 | ROLE_PRODUCTION, ROLE_ADMIN | 202 |
| PATCH | `/api/v1/quotations/{id}/bom/{node_id}` | BOM 노드 수정 | ROLE_PRODUCTION | 200 |
| POST | `/api/v1/quotations/{id}/bom/approve` | BOM 승인 (BR-5 게이트) | ROLE_PRODUCTION | 200 |
| GET | `/api/v1/quotations/{id}/audit-log` | 감사 로그 | ROLE_EXEC, ROLE_ADMIN | 200 |

#### `POST /api/v1/quotations` — stub 교체 대상

```python
# 요청
class QuotationCreateRequest(BaseModel):
    drawing_id: str
    customer_id: str
    quantity: int = 1
    profit_rate_override: float | None = None  # 미지정 시 18.0%
    delivery_date: str | None = None
    notes: str | None = None

# 응답 201
class QuotationCreateResponse(BaseModel):
    data: QuotationDetail
    similar_cases: list[SimilarCase]
    accuracy_prediction: dict  # {value, status, threshold}
    meta: MetaInfo

# 에러
# 422 BUSINESS_RULE_VIOLATION — drawing 분석 미완료 또는 저신뢰 Feature 미확정 (BR-2)
# 404 RESOURCE_NOT_FOUND — drawing_id 없음
```

#### `POST /api/v1/quotations/{id}/approve` — BR-4 적용

```python
# 요청
class ApproveRequest(BaseModel):
    comment: str | None = None
    low_margin_reason: str | None = None  # BR-4: profit_rate < 15.0 시 필수

# 에러
# 422 BUSINESS_RULE_VIOLATION — profit_rate < 15.0 AND low_margin_reason is None
# 409 CONFLICT — status != 'submitted'
```

#### `POST /api/v1/quotations/{id}/export` — BR-3 DRAFT 워터마크

```python
# 요청
class ExportRequest(BaseModel):
    format: str = "standard"
    include_bom: bool = False
    include_vat: bool = True
    language: str = "ko"

# 응답 200
{
    "download_url": "http://minio:9000/quotations/...?presigned",
    "expires_in": 3600,
    "watermark": "DRAFT",   # BR-3: status != 'approved' 이면 강제
    "filename": "견적서_Q-2405-3.pdf",
    "size_bytes": 245678
}
```

---

## 6. Celery 작업 흐름

### 6-1. 도면 분석 파이프라인 (`app/tasks/drawing_tasks.py`)

```
[클라이언트]                    [FastAPI]                    [Celery Worker]
     │                              │                              │
     │ POST /drawings/{id}/analyze  │                              │
     │──────────────────────────────▶                              │
     │                              │  celery.send_task(           │
     │                              │    "analyze_drawing",        │
     │                              │    args=[drawing_id, job_id] │
     │                              │  )                           │
     │                              │─────────────────────────────▶│
     │  202 { job_id }              │                              │
     │◀─────────────────────────────│                              │
     │                              │                              │ Step 1: autodesk_parse
     │                              │                              │   Redis Pub/Sub → analysis:{job_id}
     │ GET /analysis-jobs/{job_id}  │                              │ Step 2: yolo_detect
     │──────────────────────────────▶                              │   Redis Pub/Sub → analysis:{job_id}
     │  { status, progress, steps } │                              │ Step 3: ocr_extract
     │◀─────────────────────────────│                              │   Redis Pub/Sub → analysis:{job_id}
     │   (2초 간격 폴링)             │                              │ Step 4: feature_refine
     │                              │                              │   MongoDB features INSERT
     │                              │                              │   PostgreSQL drawing.status = 'done'
     │                              │                              │   Redis Pub/Sub → 완료 이벤트
```

```python
# app/tasks/__init__.py
from celery import Celery
from app.core.config import settings

celery_app = Celery(
    "kd-mes-tasks",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=["app.tasks.drawing_tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    task_routes={
        "app.tasks.drawing_tasks.analyze_drawing": {"queue": "analysis"},
        "app.tasks.drawing_tasks.generate_bom": {"queue": "bom_gen"},
        "app.tasks.drawing_tasks.render_pdf": {"queue": "pdf_render"},
    },
)
```

```python
# app/tasks/drawing_tasks.py
import asyncio
from app.tasks import celery_app
from app.adapters.drawing_analyzer_mock import get_drawing_analyzer


@celery_app.task(
    name="app.tasks.drawing_tasks.analyze_drawing",
    bind=True,
    max_retries=3,
    default_retry_delay=10,
)
def analyze_drawing(self, drawing_id: str, job_id: str):
    """
    비동기 AI 분석 Celery 작업.
    각 단계 진행률을 Redis Pub/Sub으로 발행하고
    결과를 MongoDB features 컬렉션에 저장한다.
    """
    asyncio.run(_run_analysis(self, drawing_id, job_id))


async def _run_analysis(task, drawing_id: str, job_id: str):
    import redis.asyncio as aioredis
    import motor.motor_asyncio
    from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
    from app.core.config import settings

    redis = aioredis.from_url(settings.CELERY_BROKER_URL, decode_responses=True)
    mongo = motor.motor_asyncio.AsyncIOMotorClient(settings.MONGODB_URL)
    db = mongo.get_default_database()

    # 1. 분석 상태 초기화 (MongoDB)
    await db.analysis_steps.update_one(
        {"job_id": job_id},
        {"$set": {"status": "running", "overall_progress": 0}},
        upsert=True,
    )

    async def progress_callback(step_name: str, progress: int):
        """단계별 진행률 → Redis Pub/Sub 발행"""
        await db.analysis_steps.update_one(
            {"job_id": job_id, "steps.name": step_name},
            {"$set": {"steps.$.status": "running" if progress < 100 else "done",
                       "steps.$.progress": progress}},
        )
        await redis.publish(
            f"analysis:{job_id}",
            f'{{"step": "{step_name}", "progress": {progress}}}',
        )

    try:
        # 2. Adapter 실행
        analyzer = get_drawing_analyzer()
        result = await analyzer.analyze(
            file_key=drawing_id,  # 실 구현에서는 drawings.file_key 로드
            drawing_id=drawing_id,
            job_id=job_id,
            progress_callback=progress_callback,
        )

        # 3. Features MongoDB 저장
        if result["features"]:
            await db.features.insert_many(result["features"])

        # 4. PostgreSQL drawing.status = 'done' 업데이트
        engine = create_async_engine(settings.DATABASE_URL)
        async with AsyncSession(engine) as session:
            await session.execute(
                "UPDATE drawings SET status='done', updated_at=now() WHERE id=:id",
                {"id": drawing_id},
            )
            await session.commit()
        await engine.dispose()

        # 5. 완료 이벤트 발행
        await db.analysis_steps.update_one(
            {"job_id": job_id},
            {"$set": {"status": "done", "overall_progress": 100}},
        )
        await redis.publish(f"analysis:{job_id}", '{"status": "done", "progress": 100}')

    except Exception as exc:
        await db.analysis_steps.update_one(
            {"job_id": job_id},
            {"$set": {"status": "failed", "error_message": str(exc)}},
        )
        await redis.publish(f"analysis:{job_id}", f'{{"status": "failed"}}')
        raise task.retry(exc=exc)
    finally:
        await redis.aclose()
        mongo.close()
```

### 6-2. BOM 생성 작업

```
[FastAPI] POST /quotations/{id}/bom/generate
    │
    ├─ Celery.send_task("generate_bom", args=[quotation_id])
    │
    └─ [Worker]
        ├─ features = MongoDB.find({drawing_id})
        ├─ BomGeneratorAdapter.generate(quotation_id, features)
        ├─ PostgreSQL bom_nodes + bom_routings BULK INSERT
        ├─ quotations.bom_status = 'draft' 업데이트
        └─ Redis Pub/Sub → bom:{quotation_id} 완료 이벤트
```

### 6-3. PDF 렌더 작업

```
[FastAPI] POST /quotations/{id}/export
    │
    ├─ Redis 캐시 확인 (동일 옵션·상태)
    ├─ [캐시 HIT] presigned URL 즉시 반환
    └─ [캐시 MISS]
        ├─ Celery.send_task("render_pdf", args=[quotation_id, options])
        │
        └─ [Worker]
            ├─ quotation + cost_lines + bom 데이터 로드
            ├─ ReportLab으로 PDF 생성
            ├─ BR-3: status != 'approved' → 대각선 "DRAFT" 워터마크 삽입
            ├─ MinIO quotations/{id}/... 업로드
            ├─ presigned download URL 생성 (TTL 3600s)
            └─ Redis 캐시 TTL 3600s
```

---

## 7. 프론트엔드 훅/API 클라이언트

### 7-1. API 클라이언트 (`frontend/src/lib/api/endpoints/quotation.ts`)

```typescript
import { apiClient } from "@/lib/api/client";

// ── 타입 정의 ──────────────────────────────────────────────────────────

export interface UploadUrlRequest {
  filename: string;
  file_size: number;
  content_type: string;
  customer_id?: string;
}

export interface UploadUrlResponse {
  drawing_id: string;
  upload_id: string;
  chunk_size: number;
  parts: { part_number: number; presigned_url: string; expires_in: number }[];
  s3_key: string;
  complete_url: string;
}

export interface AnalysisJobStatus {
  job_id: string;
  drawing_id: string;
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  overall_progress: number;
  steps: {
    name: string;
    label_ko: string;
    status: "pending" | "running" | "done" | "failed";
    progress: number;
    duration_ms: number | null;
    detected_count: number | null;
  }[];
  started_at: string;
  completed_at: string | null;
  warnings: string[];
}

export interface QuotationListItem {
  id: string;
  drawing_no: string;
  customer_id: string;
  customer_name: string;
  amount: number | null;
  accuracy: number | null;
  accuracy_status: "normal" | "warning" | "analyzing" | "rejected";
  status: "draft" | "submitted" | "approved" | "rejected";
  profit_rate: number | null;
  created_at: string;
  created_by: string;
  reject_reason: string | null;
}

export interface QuotationDetail extends QuotationListItem {
  drawing_id: string;
  cost_lines: CostLine[];
  cost_breakdown: CostBreakdown;
  bom_status: "not_generated" | "draft" | "approved";
  submitted_at: string | null;
  approved_at: string | null;
  approved_by: string | null;
}

export interface CostLine {
  id: string;
  process: string;
  label_ko: string;
  quantity: number;
  unit_price: number;
  amount: number;
  is_ai_generated: boolean;
  corrected_by: string | null;
  corrected_at: string | null;
}

export interface CostBreakdown {
  material: number;
  laser_cut: number;
  welding: number;
  machining: number;
  surface: number;
  subtotal: number;
  profit_rate: number;
  profit: number;
  total: number;
}

// ── API 함수 ───────────────────────────────────────────────────────────

export const quotationApi = {
  // 도면
  getUploadUrl: (body: UploadUrlRequest) =>
    apiClient.post<UploadUrlResponse>("/api/v1/drawings/upload-url", body),

  completeUpload: (drawingId: string, body: { upload_id: string; parts: { part_number: number; etag: string }[] }) =>
    apiClient.post(`/api/v1/drawings/${drawingId}/complete-upload`, body),

  startAnalysis: (
    drawingId: string,
    body: { drawing_no: string; customer_id: string; notes?: string; force_rerun?: boolean }
  ) => apiClient.post<{ job_id: string; status: string; estimated_duration_sec: number }>(
    `/api/v1/drawings/${drawingId}/analyze`,
    body
  ),

  getAnalysisJob: (jobId: string) =>
    apiClient.get<AnalysisJobStatus>(`/api/v1/analysis-jobs/${jobId}`),

  getFeatures: (drawingId: string, params?: { only_low_confidence?: boolean }) =>
    apiClient.get(`/api/v1/drawings/${drawingId}/features`, params as Record<string, string>),

  // 견적
  listQuotations: (params?: Record<string, string>) =>
    apiClient.get<{ data: QuotationListItem[]; pagination: unknown }>("/api/v1/quotations", params),

  createQuotation: (body: {
    drawing_id: string;
    customer_id: string;
    quantity?: number;
    profit_rate_override?: number;
  }) => apiClient.post<{ data: QuotationDetail }>("/api/v1/quotations", body),

  getQuotation: (id: string) =>
    apiClient.get<{ data: QuotationDetail }>(`/api/v1/quotations/${id}`),

  patchQuotation: (id: string, body: { profit_rate?: number; cost_lines?: unknown[]; notes?: string }) =>
    apiClient.patch<{ data: QuotationDetail }>(`/api/v1/quotations/${id}`, body),

  submitQuotation: (id: string, body?: { comment?: string }) =>
    apiClient.post(`/api/v1/quotations/${id}/submit`, body ?? {}),

  approveQuotation: (id: string, body: { comment?: string; low_margin_reason?: string }) =>
    apiClient.post(`/api/v1/quotations/${id}/approve`, body),

  rejectQuotation: (id: string, body: { reject_reason: string }) =>
    apiClient.post(`/api/v1/quotations/${id}/reject`, body),

  exportPdf: (id: string, body?: { include_bom?: boolean; include_vat?: boolean }) =>
    apiClient.post<{ download_url: string; watermark?: string; expires_in: number }>(
      `/api/v1/quotations/${id}/export`,
      body ?? {}
    ),

  // BOM
  getBom: (quotationId: string) =>
    apiClient.get(`/api/v1/quotations/${quotationId}/bom`),

  generateBom: (quotationId: string, body?: { force_regenerate?: boolean; include_routing?: boolean }) =>
    apiClient.post(`/api/v1/quotations/${quotationId}/bom/generate`, body ?? {}),

  approveBom: (quotationId: string, body?: { comment?: string }) =>
    apiClient.post(`/api/v1/quotations/${quotationId}/bom/approve`, body ?? {}),
};
```

### 7-2. 견적 TanStack Query 훅 (`frontend/src/hooks/use-quotation.ts`)

```typescript
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { quotationApi } from "@/lib/api/endpoints/quotation";
import { toast } from "sonner";

// 견적 목록
export function useQuotations(filters?: Record<string, string>) {
  return useQuery({
    queryKey: ["quotations", filters],
    queryFn: () => quotationApi.listQuotations(filters),
    staleTime: 30_000,
  });
}

// 견적 상세
export function useQuotation(id: string) {
  return useQuery({
    queryKey: ["quotations", id],
    queryFn: () => quotationApi.getQuotation(id),
    enabled: !!id,
    staleTime: 60_000,
  });
}

// 견적 생성
export function useCreateQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: quotationApi.createQuotation,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["quotations"] });
      toast.success("견적서가 생성되었습니다.");
    },
    onError: (error: unknown) => {
      const msg = (error as { message?: string })?.message ?? "견적 생성 실패";
      toast.error(msg);
    },
  });
}

// 견적 수정
export function usePatchQuotation(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Parameters<typeof quotationApi.patchQuotation>[1]) =>
      quotationApi.patchQuotation(id, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["quotations", id] });
      toast.success("견적서가 수정되었습니다.");
    },
  });
}

// 제출 / 승인 / 반려
export function useQuotationWorkflow(id: string) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["quotations", id] });

  const submit = useMutation({
    mutationFn: (comment?: string) => quotationApi.submitQuotation(id, { comment }),
    onSuccess: () => { invalidate(); toast.success("결재 제출 완료"); },
  });

  const approve = useMutation({
    mutationFn: (body: { comment?: string; low_margin_reason?: string }) =>
      quotationApi.approveQuotation(id, body),
    onSuccess: () => { invalidate(); toast.success("견적서가 승인되었습니다."); },
    onError: () => toast.error("이윤율 15% 미만 시 사유를 입력해 주세요. (BR-4)"),
  });

  const reject = useMutation({
    mutationFn: (reason: string) => quotationApi.rejectQuotation(id, { reject_reason: reason }),
    onSuccess: () => { invalidate(); toast.warning("견적서가 반려되었습니다."); },
  });

  return { submit, approve, reject };
}
```

### 7-3. 도면 업로드 + 분석 폴링 훅 (`frontend/src/hooks/use-drawing-upload.ts`)

```typescript
import { useState, useCallback, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { quotationApi, AnalysisJobStatus } from "@/lib/api/endpoints/quotation";

export type UploadPhase =
  | "idle"
  | "requesting_url"
  | "uploading"
  | "completing"
  | "analyzing"
  | "done"
  | "error";

interface UseDrawingUploadOptions {
  customerId: string;
  drawingNo: string;
  onAnalysisDone?: (drawingId: string) => void;
}

export function useDrawingUpload({
  customerId,
  drawingNo,
  onAnalysisDone,
}: UseDrawingUploadOptions) {
  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [drawingId, setDrawingId] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // 분석 상태 폴링 (phase === 'analyzing' 일 때만 활성화, 2초 간격)
  const analysisQuery = useQuery({
    queryKey: ["analysis-job", jobId],
    queryFn: () => quotationApi.getAnalysisJob(jobId!),
    enabled: phase === "analyzing" && !!jobId,
    refetchInterval: (data) => {
      const status = (data as { data?: AnalysisJobStatus })?.data?.status;
      if (status === "done" || status === "failed" || status === "cancelled") return false;
      return 2000;
    },
  });

  // 분석 완료 감지
  const jobStatus = (analysisQuery.data as { data?: AnalysisJobStatus })?.data;
  if (jobStatus?.status === "done" && phase === "analyzing") {
    setPhase("done");
    onAnalysisDone?.(drawingId!);
  } else if (jobStatus?.status === "failed" && phase === "analyzing") {
    setPhase("error");
    setError("AI 분석에 실패했습니다. 다시 시도해 주세요.");
  }

  const upload = useCallback(
    async (file: File) => {
      setPhase("requesting_url");
      setError(null);
      abortRef.current = new AbortController();

      try {
        // Step 1. presigned URL 발급
        const urlRes = await quotationApi.getUploadUrl({
          filename: file.name,
          file_size: file.size,
          content_type: file.type || "application/octet-stream",
          customer_id: customerId,
        });
        const { drawing_id, upload_id, chunk_size, parts } = (urlRes as { data: ReturnType<typeof quotationApi.getUploadUrl> extends Promise<{ data: infer D }> ? D : never }).data;
        setDrawingId(drawing_id);
        setPhase("uploading");

        // Step 2. 청크별 업로드 (PUT to presigned URL)
        const etags: { part_number: number; etag: string }[] = [];
        for (const part of parts) {
          const start = (part.part_number - 1) * chunk_size;
          const chunk = file.slice(start, start + chunk_size);
          const res = await fetch(part.presigned_url, {
            method: "PUT",
            body: chunk,
            signal: abortRef.current.signal,
          });
          const etag = res.headers.get("ETag") ?? `"mock-etag-${part.part_number}"`;
          etags.push({ part_number: part.part_number, etag });
          setUploadProgress(Math.round((part.part_number / parts.length) * 100));
        }

        // Step 3. 멀티파트 완료 통지
        setPhase("completing");
        await quotationApi.completeUpload(drawing_id, { upload_id, parts: etags });

        // Step 4. AI 분석 시작
        setPhase("analyzing");
        const analyzeRes = await quotationApi.startAnalysis(drawing_id, {
          drawing_no: drawingNo,
          customer_id: customerId,
        });
        setJobId((analyzeRes as { data: { job_id: string } }).data.job_id);

      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setPhase("error");
        setError((err as { message?: string })?.message ?? "업로드 중 오류가 발생했습니다.");
      }
    },
    [customerId, drawingNo]
  );

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setPhase("idle");
    setError(null);
  }, []);

  const reset = useCallback(() => {
    setPhase("idle");
    setDrawingId(null);
    setJobId(null);
    setUploadProgress(0);
    setError(null);
  }, []);

  return {
    phase,
    drawingId,
    uploadProgress,
    analysisProgress: jobStatus?.overall_progress ?? 0,
    analysisSteps: jobStatus?.steps ?? [],
    error,
    upload,
    cancel,
    reset,
  };
}
```

---

## 8. 구현 순서 체크리스트 (Step 1~15)

### Phase 0. 인프라 준비 (Day 1)

- [ ] **Step 1** — `docker-compose.yml` 에 MinIO + minio-init + celery-worker + celery-flower 서비스 추가
- [ ] **Step 2** — `.env.dev` 에 `MINIO_*`, `CELERY_*`, `AI_ADAPTER_MODE=mock` 환경변수 추가
- [ ] **Step 3** — `app/core/config.py` 에 신규 환경변수 필드 추가 (Settings 클래스 확장)
- [ ] **Step 4** — `app/core/storage.py` 신규 작성 — MinIO boto3 클라이언트 래퍼 (presigned URL, multipart)
- [ ] **Step 5** — Alembic `002_m3_drawings_quotations.py` 마이그레이션 작성 및 적용 (`alembic upgrade head`)

### Phase 1. 도면 업로드 (Day 2)

- [ ] **Step 6** — `app/models/drawing.py` SQLAlchemy 모델 정의 (`Drawing`, `DrawingAnalysisJob`)
- [ ] **Step 7** — `app/schemas/drawing.py` Pydantic v2 스키마 정의 (UploadUrlRequest/Response, AnalyzeRequest/Response, FeatureSchema)
- [ ] **Step 8** — `app/routers/drawings.py` 신규: `POST /upload-url`, `POST /{id}/complete-upload` 구현
- [ ] **Step 9** — `stub.py` 에서 `/drawings/upload-url` 제거

### Phase 2. AI 분석 파이프라인 (Day 3~4)

- [ ] **Step 10** — `app/adapters/` 전체 패키지 구현 (base.py ABC + mock 3종)
- [ ] **Step 11** — `app/tasks/__init__.py` + `app/tasks/drawing_tasks.py` Celery task 구현
- [ ] **Step 12** — `app/routers/drawings.py` 에 `POST /{id}/analyze`, `GET /analysis-jobs/{job_id}`, `GET /{id}/features`, `PATCH /{id}/features/{feature_id}` 추가

### Phase 3. 견적 CRUD + 승인 워크플로우 (Day 5~7)

- [ ] **Step 13** — `app/models/quotation.py` SQLAlchemy 모델 정의 (`Quotation`, `QuotationCostLine`, `BomNode`, `BomRouting`)
- [ ] **Step 14** — `app/schemas/quotation.py` Pydantic v2 스키마 + `app/services/quotation_service.py` 비즈니스 로직
- [ ] **Step 15** — `app/routers/quotations.py` 전체 구현 (14개 엔드포인트), `stub.py` 에서 `/quotations` 2개 제거

> Day 8~10: BOM 생성·승인, PDF 출력, 단위 테스트 (plan.md Step M5~M7 참조)

---

## 9. 완료 기준

### 기능 완료

- [ ] `stub.py` 의 M3 관련 엔드포인트 2개 완전히 제거됨 (`/quotations` GET/POST, `/drawings/upload-url` POST)
- [ ] 도면 업로드 → 분석 시작 → 상태 폴링 → 견적 생성 → 승인 → PDF 출력 E2E 흐름 수동 검증 완료
- [ ] FR-01 ~ FR-23 중 Must 항목 100% 구현 (`m3-cad-integration.plan.md` 참조)
- [ ] 비즈니스 규칙 BR-1 ~ BR-7 모두 구현 및 응답 필드에 반영

### 품질 기준

- [ ] 단위 테스트 커버리지 >= 80% (`pytest-cov`)
- [ ] `pytest` 전체 통과 (실패 0개)
- [ ] FastAPI `/docs` 에서 M3 엔드포인트 전체 확인 가능
- [ ] Mock Adapter → 실 API 교체를 위한 인터페이스 문서화 완료 (이 문서의 섹션 4)

### 아키텍처 기준

- [ ] AI Adapter ABC 인터페이스 정의 완료 — `get_*_analyzer()` 팩토리 함수로 Mock/실 교체 가능
- [ ] MinIO presigned URL 로직이 환경변수 `MINIO_ENDPOINT` 1개 변경만으로 AWS S3 전환 가능
- [ ] Celery worker가 `celery-worker` Docker Compose 서비스로 실행 가능
- [ ] 저신뢰 Feature(신뢰도 < 0.7) 포함 Mock 응답에서 `needs_review: true` 반환 확인 (BR-2)
- [ ] 이윤율 < 15% 견적 승인 시 `low_margin_reason` 미입력 → 422 반환 확인 (BR-4)

### 프론트엔드 연동 기준

- [ ] `frontend/src/lib/api/endpoints/quotation.ts` 구현 완료 — 모든 엔드포인트 함수 정의
- [ ] `use-quotation.ts` TanStack Query 훅 — 목록/상세/생성/수정/워크플로우 mutation 동작 확인
- [ ] `use-drawing-upload.ts` — presigned URL 멀티파트 업로드 + 2초 간격 폴링 → `done` 상태 전환 확인

---

## Version History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0 | 2026-05-29 | Initial design document | Frontend Architect (bkit) |

---

## Related Documents

- Plan: `docs/01-plan/features/m3-cad-integration.plan.md`
- API Spec: `docs/02-design/api/m3-m4.md`
- Current Stub: `backend/app/routers/stub.py`
- Backend Structure: `backend/app/`
