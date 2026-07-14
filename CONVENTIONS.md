# KD Global Tec MES — 개발 컨벤션

> 프로젝트: 경동글로벌텍 제조AI MES | 레벨: Dynamic | Phase 2

---

## 1. 전체 원칙

1. **가독성 우선** — 짧은 코드보다 명확한 코드
2. **이중 스택 일관성** — Frontend(Next.js/TS)와 Backend(FastAPI/Python) 각각의 언어 표준 준수
3. **한국어 도메인 용어 보존** — 수주, 공정, 입고 등 제조 도메인 용어는 영문 변환 테이블 준수
4. **No Magic Numbers** — 모든 상수는 명명된 상수로 정의
5. **IoT 데이터 분리** — 실시간 센서 데이터 경로는 일반 CRUD 경로와 명확히 구분

---

## 2. 도메인 용어 영문 변환 테이블

한국어 도메인 용어를 코드에서 일관되게 사용하기 위한 기준 테이블.

| 한국어 | 영문 (코드용) | 약어 | 설명 |
|--------|-------------|------|------|
| 수주 | order | ord | 고객 주문 접수 |
| 견적 | quotation | quot | 견적서 |
| 입고 | receiving | rcv | 자재 입고 |
| 재고 | inventory | inv | 재고 현황 |
| 출하 | shipment | shp | 제품 출하 |
| 공정 | process | proc | 제조 공정 |
| 작업지시 | work_order | wo | 작업 지시서 |
| 설비 | equipment | eqp | 생산 설비 |
| 불량 | defect | def | 품질 불량 |
| 납기 | delivery_date | dld | 납품 기한 |
| 자재 | material | mat | 원자재/부품 |
| BOM | bom | bom | Bill of Materials |
| KPI | kpi | kpi | 핵심 성과 지표 |
| 에이전트 | agent | agt | AI Agent |

---

## 3. Frontend 컨벤션 (Next.js / TypeScript)

### 3.1 네이밍 규칙

| 대상 | 규칙 | 예시 |
|------|------|------|
| 컴포넌트 | PascalCase | `OrderDashboard`, `InventoryTable` |
| 훅 | camelCase, `use` 접두사 | `useOrderList`, `useEquipmentStatus` |
| 유틸 함수 | camelCase | `formatDeliveryDate`, `calcDefectRate` |
| 상수 | UPPER_SNAKE_CASE | `MAX_DEFECT_RATE`, `DEFAULT_PAGE_SIZE` |
| 타입/인터페이스 | PascalCase, `I` 접두사 금지 | `Order`, `WorkOrder`, `EquipmentSensor` |
| Enum | PascalCase | `OrderStatus`, `ProcessStage` |
| 파일명 (컴포넌트) | kebab-case | `order-dashboard.tsx`, `inventory-table.tsx` |
| 파일명 (훅) | kebab-case | `use-order-list.ts` |
| CSS 클래스 | Tailwind 유틸리티 우선 | — |

### 3.2 컴포넌트 작성 규칙

```tsx
// 1. named export (default export 금지 — 이름 추적 어려움)
export function OrderCard({ order, onStatusChange }: OrderCardProps) { ... }

// 2. Props 인터페이스는 컴포넌트 파일 상단에 정의
interface OrderCardProps {
  order: Order
  onStatusChange: (id: string, status: OrderStatus) => void
}

// 3. 이벤트 핸들러 명명: handle + 동사
const handleStatusChange = (status: OrderStatus) => { ... }

// 4. 조건부 렌더링은 삼항 연산자 대신 early return 선호
if (!order) return <EmptyState />
```

### 3.3 상태 관리 규칙

- **서버 상태**: TanStack Query (`useQuery`, `useMutation`)
- **클라이언트 UI 상태**: `useState` / `useReducer`
- **전역 클라이언트 상태**: Zustand (모듈별 store 분리)
- **실시간 IoT 상태**: WebSocket + Zustand (별도 `iot` store)

### 3.4 API 호출 규칙

```typescript
// services/ 레이어에서만 fetch 호출
// hooks/에서 service 함수를 useQuery로 래핑
// components/에서 직접 fetch 금지

// services/order.service.ts
export const orderService = {
  getList: (params: OrderListParams) =>
    apiClient.get<Order[]>('/orders', { params }),
  create: (dto: CreateOrderDto) =>
    apiClient.post<Order>('/orders', dto),
}

// hooks/use-order-list.ts
export function useOrderList(params: OrderListParams) {
  return useQuery({
    queryKey: ['orders', params],
    queryFn: () => orderService.getList(params),
  })
}
```

### 3.5 에러 처리

```typescript
// API 에러는 Error Boundary + react-query의 onError 조합
// 사용자 노출 에러는 반드시 한국어 메시지
const ERROR_MESSAGES: Record<string, string> = {
  UNAUTHORIZED: '로그인이 필요합니다.',
  FORBIDDEN: '접근 권한이 없습니다.',
  ORDER_LOCKED: '이미 확정된 수주는 수정할 수 없습니다.',
}
```

---

## 4. Backend 컨벤션 (FastAPI / Python)

### 4.1 네이밍 규칙

| 대상 | 규칙 | 예시 |
|------|------|------|
| 모듈/파일 | snake_case | `order_router.py`, `inventory_service.py` |
| 함수/메서드 | snake_case | `get_order_list`, `calculate_defect_rate` |
| 클래스 | PascalCase | `OrderService`, `InventoryRepository` |
| 상수 | UPPER_SNAKE_CASE | `MAX_DEFECT_RATE = 0.05` |
| Pydantic 모델 | PascalCase + 접미사 | `OrderCreate`, `OrderResponse`, `OrderUpdate` |
| DB 테이블 | snake_case, 복수형 | `work_orders`, `equipment_sensors` |
| DB 컬럼 | snake_case | `delivery_date`, `defect_count` |

### 4.2 라우터 구조

```python
# routers/order_router.py
router = APIRouter(prefix="/orders", tags=["수주관리"])

@router.get("/", response_model=Page[OrderResponse])
async def list_orders(params: OrderListParams = Depends()):
    ...

@router.post("/", response_model=OrderResponse, status_code=201)
async def create_order(dto: OrderCreate, service: OrderService = Depends()):
    ...
```

### 4.3 레이어 구조

```
Router → Service → Repository → DB
          ↑
       AI Model (별도 ai/ 모듈)
```

- **Router**: 요청/응답 변환, 의존성 주입
- **Service**: 비즈니스 로직, 트랜잭션 조율
- **Repository**: DB 쿼리 (SQLAlchemy)
- **AI Module**: YOLO, XGBoost, RAG 추론

### 4.4 Pydantic 모델 네이밍

```python
class OrderBase(BaseModel):      # 공통 필드
class OrderCreate(OrderBase):    # POST 요청 바디
class OrderUpdate(BaseModel):    # PATCH 요청 바디 (모두 Optional)
class OrderResponse(OrderBase):  # 응답 스키마
class OrderInDB(OrderBase):      # DB 저장 형태 (내부용)
```

### 4.5 IoT / 실시간 데이터 규칙

```python
# IoT 데이터 엔드포인트는 /iot/ 접두사 분리
# WebSocket: /ws/{module}/{equipment_id}
# TimescaleDB 시계열 쿼리는 별도 ts_repository.py

@router.websocket("/ws/process/{equipment_id}")
async def equipment_status_ws(websocket: WebSocket, equipment_id: str):
    ...
```

---

## 5. API 설계 규칙

### 5.1 URL 패턴

```
GET    /api/v1/{module}              # 목록
POST   /api/v1/{module}              # 생성
GET    /api/v1/{module}/{id}         # 단건 조회
PATCH  /api/v1/{module}/{id}         # 부분 수정
DELETE /api/v1/{module}/{id}         # 삭제

# 중첩 리소스
GET    /api/v1/orders/{id}/processes # 수주별 공정 목록

# IoT 실시간
WS     /api/v1/ws/process/{eqp_id}  # 설비 실시간 상태
GET    /api/v1/iot/{eqp_id}/metrics # 센서 시계열 조회

# AI 추론
POST   /api/v1/ai/quotation/estimate # 견적 AI 추론
POST   /api/v1/ai/defect/detect      # 불량 감지 (YOLO)
```

### 5.2 응답 포맷

```json
// 성공 (단건)
{ "data": { ... } }

// 성공 (목록)
{ "data": [...], "total": 100, "page": 1, "size": 20 }

// 에러
{ "error": { "code": "ORDER_LOCKED", "message": "이미 확정된 수주입니다." } }
```

### 5.3 HTTP 상태 코드

| 상황 | 코드 |
|------|------|
| 조회 성공 | 200 |
| 생성 성공 | 201 |
| 비즈니스 규칙 위반 | 422 |
| 인증 실패 | 401 |
| 권한 없음 | 403 |
| 리소스 없음 | 404 |

---

## 6. 데이터베이스 규칙

### 6.1 PostgreSQL (관계형)

- 테이블명: `snake_case`, 복수형 (`work_orders`, `quotations`)
- PK: `id UUID DEFAULT gen_random_uuid()`
- 감사 컬럼: 모든 테이블에 `created_at`, `updated_at`, `created_by` 포함
- Soft Delete: `deleted_at TIMESTAMP NULL` (물리 삭제 금지, 규정 준수)
- 마이그레이션: Alembic 사용, 파일명 `YYYYMMDD_HHMM_description.py`

### 6.2 MongoDB (비정형)

- 컬렉션명: `camelCase` (`cadFiles`, `quotationDrafts`)
- 사용 대상: CAD 파일 메타, AI 추론 로그, 작업표준 문서
- `_id`: ObjectId 사용 (UUID 변환 불필요)

### 6.3 TimescaleDB (IoT 시계열)

- Hypertable: `equipment_metrics` (`time`, `equipment_id`, `metric_type`, `value`)
- 파티션 기준: `time` (1일 chunk)
- 보존 정책: 원시 데이터 90일, 집계 데이터 3년

---

## 7. 환경변수 규칙

### 7.1 프리픽스 규칙

| 프리픽스 | 용도 | 노출 범위 |
|----------|------|----------|
| `NEXT_PUBLIC_` | 클라이언트 노출 | 브라우저 |
| `DB_` | PostgreSQL | 서버 전용 |
| `MONGO_` | MongoDB | 서버 전용 |
| `REDIS_` | Redis | 서버 전용 |
| `AUTH_` | 인증 | 서버 전용 |
| `AI_` | AI 모델/서비스 | 서버 전용 |
| `ERP_` | 이카운트 ERP 연동 | 서버 전용 |
| `IOT_` | PLC/IoT 게이트웨이 | 서버 전용 |
| `AWS_` | AWS 서비스 | 서버 전용 |
| `CAD_` | Autodesk API | 서버 전용 |

### 7.2 .env 파일 구조

```
.env.example          # Git 포함 (값 비움)
.env.local            # 로컬 개발 (Git 제외)
.env.development      # 개발 서버 기본값
.env.staging          # 스테이징 기본값
.env.production       # 프로덕션 (민감정보 제외, CI/CD Secrets 사용)
```

---

## 8. AI/ML 모듈 규칙

### 8.1 모델 파일 경로

```
models/
├── yolo/            # YOLO v8 체크포인트 (.pt)
├── xgboost/         # XGBoost 모델 (.json)
└── rag/             # RAG 벡터 인덱스
```

### 8.2 추론 서비스 인터페이스

```python
# 모든 AI 서비스는 동일한 인터페이스
class BaseAIService(Protocol):
    async def predict(self, input: AIInput) -> AIOutput: ...
    async def health_check(self) -> bool: ...
```

### 8.3 AI 추론 로그

- MongoDB `ai_inference_logs` 컬렉션에 저장
- 필드: `model_name`, `input_hash`, `output`, `confidence`, `latency_ms`, `created_at`
- 환각 방지: confidence < 임계값 시 인간 검토 플래그

---

## 9. Git 규칙

### 9.1 브랜치 전략 (GitHub Flow)

```
main              # 프로덕션
develop           # 개발 통합
feature/{이슈번호}-{설명}   # 기능 개발
fix/{이슈번호}-{설명}       # 버그 수정
```

### 9.2 커밋 메시지 (Conventional Commits)

```
feat: 수주 견적 AI 추론 기능 추가
fix: 입고 재고 수량 계산 오류 수정
refactor: 공정관리 서비스 레이어 분리
docs: API 명세 업데이트
test: 출하 물류 단위 테스트 추가
```

---

## 10. 코드 품질 규칙

### Frontend
- ESLint + Prettier 적용 (`.eslintrc`, `.prettierrc` 공유)
- `any` 타입 사용 금지 (`unknown` 또는 타입 정의 필수)
- 컴포넌트당 파일 1개
- JSX 50줄 초과 시 분리 검토

### Backend
- `ruff` + `black` 적용
- 함수당 20줄 이하 권장
- 타입 힌트 필수 (Python 3.11+)
- `# TODO:` 주석은 이슈 번호 명시 필수: `# TODO: #42 ERP 연동 후 실제 API로 교체`
