# 프로젝트 구조 규칙 — KD Global Tec MES

> Phase 2 산출물 | Dynamic 레벨

---

## 1. 전체 모노레포 구조

```
kd-mes/
├── frontend/                    # Next.js 14 (App Router)
├── backend/                     # FastAPI
├── ai/                          # AI/ML 모듈 (독립 서비스)
├── iot/                         # IoT 게이트웨이 서비스
├── docs/                        # 프로젝트 문서
│   ├── 01-planning/             # Phase 1: 기획·디자인·QA
│   ├── 02-convention/           # Phase 2: 컨벤션 (현재 파일)
│   ├── 03-mockup/               # Phase 3: 목업
│   └── ...
├── infrastructure/              # AWS IaC (Terraform)
├── docker-compose.yml           # 로컬 개발 환경
├── docker-compose.prod.yml      # 프로덕션 참조
├── CONVENTIONS.md               # 개발 컨벤션 (최상위)
└── CLAUDE.md                    # Claude Code 가이드
```

---

## 2. Frontend 구조 (Next.js 14 App Router)

```
frontend/
├── app/                         # Next.js App Router
│   ├── (auth)/                  # 인증 관련 페이지 그룹
│   │   ├── login/
│   │   └── layout.tsx
│   ├── (dashboard)/             # MES 메인 레이아웃 그룹
│   │   ├── layout.tsx           # 공통 사이드바/헤더
│   │   ├── page.tsx             # AI 대시보드 (M1)
│   │   ├── inventory/           # M2 입고재고관리
│   │   │   ├── page.tsx
│   │   │   └── [id]/page.tsx
│   │   ├── orders/              # M3 수주견적
│   │   ├── shipments/           # M4 출하물류
│   │   ├── processes/           # M5 공정관리
│   │   ├── admin/               # M6 사용자/시스템관리
│   │   ├── master/              # M7 기준정보관리
│   │   ├── data/                # M8 데이터관리
│   │   ├── agents/              # M9 AI Agent
│   │   └── kpi/                 # M10 KPI관리
│   ├── api/                     # Next.js API Routes (BFF)
│   └── globals.css
│
├── components/                  # 전역 재사용 컴포넌트
│   ├── ui/                      # shadcn/ui 기반 원자 컴포넌트
│   │   ├── button.tsx
│   │   ├── table.tsx
│   │   ├── badge.tsx
│   │   └── ...
│   ├── layout/                  # 레이아웃 컴포넌트
│   │   ├── sidebar.tsx
│   │   ├── header.tsx
│   │   └── breadcrumb.tsx
│   ├── charts/                  # 차트 컴포넌트 (Recharts)
│   │   ├── kpi-gauge.tsx
│   │   ├── production-trend.tsx
│   │   └── defect-heatmap.tsx
│   └── common/                  # 공통 패턴 컴포넌트
│       ├── data-table.tsx       # 페이지네이션 테이블
│       ├── search-input.tsx
│       ├── status-badge.tsx
│       └── empty-state.tsx
│
├── features/                    # 모듈별 기능 컴포넌트
│   ├── inventory/               # M2
│   │   ├── components/
│   │   │   ├── inventory-table.tsx
│   │   │   └── receiving-form.tsx
│   │   ├── hooks/
│   │   │   ├── use-inventory-list.ts
│   │   │   └── use-receiving.ts
│   │   └── types/
│   │       └── inventory.types.ts
│   ├── orders/                  # M3
│   ├── shipments/               # M4
│   ├── processes/               # M5
│   ├── admin/                   # M6
│   ├── master/                  # M7
│   ├── data/                    # M8
│   ├── agents/                  # M9
│   └── kpi/                     # M10
│
├── hooks/                       # 전역 커스텀 훅
│   ├── use-auth.ts
│   ├── use-permissions.ts
│   └── use-toast.ts
│
├── services/                    # API 서비스 레이어
│   ├── api-client.ts            # Axios 인스턴스
│   ├── order.service.ts
│   ├── inventory.service.ts
│   └── ...
│
├── stores/                      # Zustand 전역 상태
│   ├── auth.store.ts
│   ├── iot.store.ts             # IoT 실시간 데이터
│   └── notification.store.ts
│
├── types/                       # 전역 타입 정의
│   ├── api.types.ts             # API 공통 타입
│   ├── auth.types.ts
│   └── domain/                  # 도메인별 타입
│       ├── order.types.ts
│       ├── inventory.types.ts
│       └── ...
│
├── lib/                         # 인프라/유틸리티
│   ├── api/
│   │   └── client.ts
│   ├── auth/
│   │   └── session.ts
│   └── utils/
│       ├── date.utils.ts
│       ├── number.utils.ts
│       └── cn.ts                # tailwind-merge + clsx
│
├── constants/                   # 전역 상수
│   ├── routes.ts
│   ├── query-keys.ts
│   └── domain.constants.ts
│
└── public/                      # 정적 파일
```

### 2.1 features/ 모듈 내부 구조

각 feature 모듈은 독립 유닛으로 아래 구조 준수:

```
features/{module}/
├── components/      # 해당 모듈 전용 컴포넌트
├── hooks/           # 해당 모듈 전용 훅
├── types/           # 해당 모듈 타입 (전역 types/에 없는 것)
└── constants/       # 해당 모듈 상수 (필요 시)
```

### 2.2 파일 분리 기준

| 조건 | 조치 |
|------|------|
| JSX 50줄 초과 | 컴포넌트 분리 |
| 동일 UI 패턴 2회 이상 | `components/common/` 또는 `features/{mod}/components/`로 추출 |
| 상태 관리 로직 | 반드시 훅으로 분리 |
| 2개 이상 페이지에서 사용 | `components/` 또는 `hooks/` (전역)으로 이동 |

---

## 3. Backend 구조 (FastAPI)

```
backend/
├── app/
│   ├── main.py                  # FastAPI 앱 진입점
│   ├── config.py                # 환경변수 로드 (pydantic-settings)
│   │
│   ├── routers/                 # API 라우터 (엔드포인트 정의)
│   │   ├── __init__.py
│   │   ├── order_router.py      # M3
│   │   ├── inventory_router.py  # M2
│   │   ├── shipment_router.py   # M4
│   │   ├── process_router.py    # M5
│   │   ├── auth_router.py       # M6
│   │   ├── user_router.py       # M6
│   │   ├── master_router.py     # M7
│   │   ├── data_router.py       # M8
│   │   ├── agent_router.py      # M9
│   │   ├── kpi_router.py        # M10
│   │   ├── dashboard_router.py  # M1
│   │   └── ws_router.py         # WebSocket (IoT 실시간)
│   │
│   ├── services/                # 비즈니스 로직
│   │   ├── order_service.py
│   │   ├── inventory_service.py
│   │   └── ...
│   │
│   ├── repositories/            # DB 쿼리 (SQLAlchemy)
│   │   ├── order_repository.py
│   │   ├── inventory_repository.py
│   │   ├── ts_repository.py     # TimescaleDB 시계열 쿼리
│   │   └── ...
│   │
│   ├── schemas/                 # Pydantic 모델 (요청/응답)
│   │   ├── order_schema.py
│   │   ├── inventory_schema.py
│   │   ├── common_schema.py     # Page, ErrorResponse 등 공통
│   │   └── ...
│   │
│   ├── models/                  # SQLAlchemy ORM 모델
│   │   ├── base.py              # 공통 컬럼 (created_at, deleted_at 등)
│   │   ├── order_model.py
│   │   ├── inventory_model.py
│   │   └── ...
│   │
│   ├── dependencies/            # FastAPI Depends 함수
│   │   ├── auth.py              # 인증/권한 검증
│   │   ├── db.py                # DB 세션
│   │   └── pagination.py        # 페이지네이션 파라미터
│   │
│   ├── core/                    # 핵심 인프라
│   │   ├── database.py          # SQLAlchemy 엔진/세션
│   │   ├── redis.py             # Redis 클라이언트
│   │   ├── security.py          # JWT, 패스워드 해싱
│   │   ├── exceptions.py        # 커스텀 예외 클래스
│   │   └── middleware.py        # CORS, 로깅 미들웨어
│   │
│   └── utils/                   # 유틸리티
│       ├── date.py
│       └── pagination.py
│
├── alembic/                     # DB 마이그레이션
│   ├── versions/
│   └── env.py
│
├── tests/
│   ├── unit/
│   └── integration/
│
├── requirements.txt
├── requirements-dev.txt
├── Dockerfile
└── .env.example
```

### 3.1 라우터 → 서비스 → 레포지토리 흐름

```python
# ✅ 의존성 방향: Router → Service → Repository → DB
# ✅ AI 호출: Service → ai/ 모듈

# routers/order_router.py
@router.post("/", response_model=OrderResponse, status_code=201)
async def create_order(
    dto: OrderCreate,
    service: OrderService = Depends(get_order_service),
    current_user: User = Depends(get_current_user),
):
    return await service.create(dto, created_by=current_user.id)

# services/order_service.py
class OrderService:
    def __init__(self, repo: OrderRepository, ai: QuotationAI):
        self.repo = repo
        self.ai = ai

    async def create(self, dto: OrderCreate, created_by: UUID) -> Order:
        # 비즈니스 규칙 검증
        await self._validate_delivery_feasibility(dto)
        return await self.repo.create(dto, created_by)
```

---

## 4. AI 모듈 구조

```
ai/
├── main.py                      # FastAPI AI 서비스 (독립 포트)
├── models/                      # 모델 체크포인트 (Git LFS)
│   ├── yolo/
│   │   └── defect_v8.pt
│   ├── xgboost/
│   │   └── delivery_predict.json
│   └── rag/
│       └── work_standards/      # 벡터 인덱스
├── services/
│   ├── defect_ai.py             # YOLO v8 불량 감지
│   ├── quotation_ai.py          # XGBoost 견적 예측
│   ├── delivery_ai.py           # 납기 예측
│   └── rag_service.py           # LangChain RAG
├── schemas/
│   └── ai_schema.py             # AIInput, AIOutput, AILog
└── Dockerfile
```

---

## 5. IoT 게이트웨이 구조

```
iot/
├── main.py                      # asyncio 기반 게이트웨이
├── collectors/
│   ├── modbus_collector.py      # LS산전 XBC-DN32H Modbus TCP
│   └── mock_collector.py        # 개발용 시뮬레이터
├── publishers/
│   ├── redis_publisher.py       # Redis Pub/Sub
│   └── timescale_writer.py      # TimescaleDB 저장
├── config.py
└── Dockerfile
```

---

## 6. 인프라 구조

```
infrastructure/
├── terraform/
│   ├── modules/
│   │   ├── vpc/
│   │   ├── rds/                 # PostgreSQL (TimescaleDB)
│   │   ├── ec2/                 # API 서버
│   │   └── s3/                  # CAD 파일 저장
│   ├── environments/
│   │   ├── dev/
│   │   └── prod/
│   └── main.tf
└── docker/
    ├── nginx/
    └── scripts/
```

---

## 7. 파일 분리 원칙 요약

### Frontend

| 규칙 | 기준 |
|------|------|
| 글로벌 vs 모듈 로컬 | 2개 이상 모듈에서 사용 → `components/` 또는 `hooks/` |
| 컴포넌트 크기 | JSX 50줄 초과 → 분리 |
| 상태 격리 | 페이지 전용 상태 → 해당 `features/` 훅 |
| 전역 상태 | 인증, IoT 실시간, 알림 → `stores/` |

### Backend

| 규칙 | 기준 |
|------|------|
| 라우터 vs 서비스 | HTTP 파라미터 처리 → 라우터, 비즈니스 로직 → 서비스 |
| 서비스 vs 레포지토리 | DB 쿼리는 반드시 레포지토리에만 |
| AI 호출 | 서비스에서 AI 모듈 호출 (라우터 직접 호출 금지) |
| IoT 데이터 | 일반 REST와 분리: `ws_router.py`, `ts_repository.py` |

---

## 8. 환경별 설정 관리

```
로컬 개발:   docker-compose.yml + .env.local
CI/CD 테스트: docker-compose.yml + GitHub Secrets
스테이징:    AWS EC2 + 환경변수 (SSM Parameter Store)
프로덕션:   AWS EC2 + Secrets Manager
```

### docker-compose.yml 서비스 구성

```yaml
services:
  frontend:    # Next.js (port 3000)
  backend:     # FastAPI (port 8000)
  ai:          # AI 서비스 (port 8001)
  iot:         # IoT 게이트웨이 (port 8002)
  db:          # PostgreSQL + TimescaleDB (port 5432)
  mongo:       # MongoDB (port 27017)
  redis:       # Redis (port 6379)
```
