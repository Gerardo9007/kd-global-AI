# 네이밍 규칙 — KD Global Tec MES

> Phase 2 산출물 | Dynamic 레벨

---

## 1. 도메인 용어 영문 변환 (마스터)

코드 전체에서 아래 변환 테이블을 **유일한 기준**으로 사용.

| 한국어 | 코드 영문 | 약어 | 모듈 |
|--------|----------|------|------|
| 수주 | order | ord | M3, M4 |
| 견적 | quotation | quot | M3 |
| 입고 | receiving | rcv | M2 |
| 재고 | inventory | inv | M2 |
| 출하 | shipment | shp | M4 |
| 공정 | process | proc | M5 |
| 작업지시 | work_order | wo | M5 |
| 설비 | equipment | eqp | M5 |
| 불량 | defect | def | M5 |
| 납기 | delivery_date | dld | M3, M4 |
| 자재 | material | mat | M2 |
| BOM | bom | bom | M3, M5 |
| 협력사/거래처 | vendor | vnd | M2, M7 |
| 사용자 | user | usr | M6 |
| 권한 | permission | perm | M6 |
| 감사로그 | audit_log | alog | M6 |
| 대시보드 | dashboard | dash | M1 |
| KPI | kpi | kpi | M10 |
| AI 에이전트 | agent | agt | M9 |
| 작업표준 | work_standard | ws | M9 |

---

## 2. Frontend 네이밍 규칙 (TypeScript)

### 2.1 파일/폴더

| 대상 | 규칙 | 예시 |
|------|------|------|
| 컴포넌트 파일 | kebab-case | `order-dashboard.tsx` |
| 훅 파일 | `use-` + kebab-case | `use-order-list.ts` |
| 서비스 파일 | kebab-case + `.service` | `order.service.ts` |
| 타입 파일 | kebab-case + `.types` | `order.types.ts` |
| 상수 파일 | kebab-case + `.constants` | `order.constants.ts` |
| 유틸 파일 | kebab-case + `.utils` | `date.utils.ts` |
| 스토어 파일 | kebab-case + `.store` | `iot.store.ts` |
| 페이지 폴더 (App Router) | kebab-case | `work-order/`, `inventory/` |

### 2.2 변수/함수

| 대상 | 규칙 | 예시 |
|------|------|------|
| 변수 | camelCase | `orderList`, `defectRate` |
| 함수 | camelCase | `getOrderById`, `formatDeliveryDate` |
| 이벤트 핸들러 | `handle` + PascalCase | `handleStatusChange`, `handleSubmit` |
| 불리언 변수 | `is/has/can` 접두사 | `isLoading`, `hasDefect`, `canEdit` |
| 비동기 함수 | 동사 명확히 | `fetchOrders`, `createWorkOrder` |
| 정적 상수 | UPPER_SNAKE_CASE | `MAX_DEFECT_RATE`, `DEFAULT_PAGE_SIZE` |

### 2.3 타입/인터페이스

| 대상 | 규칙 | 예시 |
|------|------|------|
| 도메인 타입 | PascalCase | `Order`, `WorkOrder`, `Equipment` |
| Props 타입 | 컴포넌트명 + `Props` | `OrderCardProps`, `InventoryTableProps` |
| API 요청 DTO | 동사 + 도메인 + `Dto` | `CreateOrderDto`, `UpdateInventoryDto` |
| API 응답 타입 | 도메인 + `Response` | `OrderResponse`, `QuotationResponse` |
| Enum | PascalCase | `OrderStatus`, `ProcessStage`, `DefectType` |
| Enum 값 | UPPER_SNAKE_CASE | `IN_PROGRESS`, `COMPLETED`, `CANCELLED` |

### 2.4 Enum 예시 (도메인 공통)

```typescript
// types/order.types.ts
export enum OrderStatus {
  DRAFT = 'DRAFT',           // 초안
  CONFIRMED = 'CONFIRMED',   // 확정
  IN_PRODUCTION = 'IN_PRODUCTION', // 생산중
  SHIPPED = 'SHIPPED',       // 출하됨
  COMPLETED = 'COMPLETED',   // 완료
  CANCELLED = 'CANCELLED',   // 취소
}

export enum ProcessStage {
  CUTTING = 'CUTTING',       // 절삭
  WELDING = 'WELDING',       // 용접
  ASSEMBLY = 'ASSEMBLY',     // 조립
  INSPECTION = 'INSPECTION', // 검사
  PAINTING = 'PAINTING',     // 도장
}

export enum DefectType {
  DIMENSION = 'DIMENSION',   // 치수 불량
  SURFACE = 'SURFACE',       // 표면 불량
  WELD = 'WELD',             // 용접 불량
  FUNCTIONAL = 'FUNCTIONAL', // 기능 불량
}
```

---

## 3. Backend 네이밍 규칙 (Python / FastAPI)

### 3.1 파일/모듈

| 대상 | 규칙 | 예시 |
|------|------|------|
| 라우터 파일 | snake_case + `_router` | `order_router.py` |
| 서비스 파일 | snake_case + `_service` | `order_service.py` |
| 리포지토리 파일 | snake_case + `_repository` | `order_repository.py` |
| Pydantic 스키마 | snake_case + `_schema` | `order_schema.py` |
| DB 모델 파일 | snake_case + `_model` | `order_model.py` |
| AI 서비스 파일 | snake_case + `_ai` | `quotation_ai.py`, `defect_ai.py` |

### 3.2 함수/변수

| 대상 | 규칙 | 예시 |
|------|------|------|
| 함수/메서드 | snake_case | `get_order_list`, `create_work_order` |
| 변수 | snake_case | `order_id`, `defect_rate` |
| 상수 | UPPER_SNAKE_CASE | `MAX_DEFECT_RATE = 0.05` |
| 비공개 메서드 | `_` 접두사 | `_validate_delivery_date` |

### 3.3 Pydantic 모델

```python
# schemas/order_schema.py
class OrderBase(BaseModel):       # 공통 필드 (상속용)
class OrderCreate(OrderBase):     # POST 요청 바디
class OrderUpdate(BaseModel):     # PATCH 요청 바디 (모든 필드 Optional)
class OrderResponse(OrderBase):   # API 응답
class OrderInDB(OrderBase):       # DB 저장 형태 (내부 전용)
class OrderListResponse(BaseModel): # 목록 응답 (페이지네이션 포함)
```

### 3.4 DB 테이블/컬럼

| 대상 | 규칙 | 예시 |
|------|------|------|
| 테이블명 | snake_case, 복수형 | `orders`, `work_orders`, `equipment_sensors` |
| 컬럼명 | snake_case | `delivery_date`, `defect_count`, `created_at` |
| PK | `id` | `id UUID` |
| FK | `{참조테이블단수형}_id` | `order_id`, `equipment_id` |
| 감사 컬럼 | 고정 | `created_at`, `updated_at`, `created_by`, `deleted_at` |

---

## 4. API 경로 네이밍

### 4.1 모듈별 기본 경로

| 모듈 | API 경로 | 설명 |
|------|---------|------|
| M1 AI 대시보드 | `/api/v1/dashboard` | KPI 집계, 알림 |
| M2 입고재고관리 | `/api/v1/inventory`, `/api/v1/receiving` | 재고, 입고 |
| M3 수주견적 | `/api/v1/orders`, `/api/v1/quotations` | 수주, 견적 |
| M4 출하물류 | `/api/v1/shipments` | 출하 |
| M5 공정관리 | `/api/v1/processes`, `/api/v1/work-orders` | 공정, 작업지시 |
| M6 사용자관리 | `/api/v1/users`, `/api/v1/auth` | 사용자, 인증 |
| M7 기준정보 | `/api/v1/master` | 기준 데이터 |
| M8 데이터관리 | `/api/v1/data` | 문서, 이력 |
| M9 AI Agent | `/api/v1/agents` | AI 에이전트 |
| M10 KPI | `/api/v1/kpi` | KPI 관리 |
| IoT 실시간 | `/api/v1/ws/{module}/{id}` | WebSocket |
| AI 추론 | `/api/v1/ai/{model}/{action}` | AI 서비스 |

### 4.2 CRUD 경로 패턴

```
GET    /api/v1/{resource}           # 목록 조회 (페이지네이션)
POST   /api/v1/{resource}           # 생성
GET    /api/v1/{resource}/{id}      # 단건 조회
PATCH  /api/v1/{resource}/{id}      # 부분 수정
DELETE /api/v1/{resource}/{id}      # 삭제 (soft delete)

# 중첩 리소스
GET    /api/v1/orders/{id}/processes
POST   /api/v1/orders/{id}/work-orders

# 특수 액션
POST   /api/v1/orders/{id}/confirm  # 수주 확정
POST   /api/v1/shipments/{id}/ship  # 출하 처리
```

---

## 5. 환경변수 네이밍

### 5.1 프리픽스 → 용도 매핑

```bash
# Frontend (Next.js)
NEXT_PUBLIC_API_URL=              # API 베이스 URL
NEXT_PUBLIC_APP_NAME=KD-MES       # 앱 이름

# Database
DB_HOST=                          # PostgreSQL 호스트
DB_PORT=5432
DB_NAME=kd_mes
DB_USER=
DB_PASSWORD=
MONGO_URI=                        # MongoDB 연결 URI
REDIS_URL=                        # Redis 연결 URL

# Auth
AUTH_SECRET=                      # JWT 시크릿 (32자 이상)
AUTH_ACCESS_TOKEN_EXPIRE_MIN=60
AUTH_REFRESH_TOKEN_EXPIRE_DAYS=7

# External APIs
ERP_API_URL=                      # 이카운트 ERP API
ERP_API_KEY=
CAD_CLIENT_ID=                    # Autodesk API
CAD_CLIENT_SECRET=

# AI/ML
AI_YOLO_MODEL_PATH=models/yolo/
AI_XGBOOST_MODEL_PATH=models/xgboost/
AI_RAG_COLLECTION=kd_standards
AI_OPENAI_API_KEY=               # LangChain용

# IoT
IOT_GATEWAY_HOST=                 # LS산전 PLC 게이트웨이
IOT_GATEWAY_PORT=502              # Modbus TCP

# AWS
AWS_REGION=ap-northeast-2
AWS_S3_BUCKET=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
```
