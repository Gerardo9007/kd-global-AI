# FastAPI 엔드포인트 명세 — Foundation + Module 1 + Module 2

> 작성: enterprise-expert (Phase 4 API 설계)
> 기준: `docs/spec.md` / `mockup/data/*.json` / `docs/planning/module-2-inventory/wireframe.md`
> 스택: FastAPI (Python 3.12) · PostgreSQL · MongoDB · Redis · JWT · Celery+SQS
> 파일: `docs/02-design/api/foundation-m1-m2.md`

---

## 0. 문서 사용 규약

- 경로 prefix: `/api/v1`
- 모든 시각은 KST(`Asia/Seoul`) 기준, ISO-8601 직렬화(`2026-05-28T09:30:00+09:00`).
- Pydantic v2 스타일(`model_config = ConfigDict(...)`, `Annotated[...]`) 사용.
- 응답은 항상 `data` 키 아래에 페이로드를 둠(목록은 `pagination` 추가).
- 한국어 필드 설명, 영어 코드. 예외는 BR(Business Rule) 위반 시 422 + `code`.

---

# PART 1 — 공통 기반 (FOUNDATION)

## 1-1. 공통 헤더

```
Authorization: Bearer {jwt_token}        # 모든 보호 엔드포인트 필수
Content-Type:  application/json
X-Request-ID:  {uuid v4}                  # 요청 추적, 없으면 서버가 생성하여 응답 헤더로 반환
Accept-Language: ko-KR                    # 기본 ko-KR (에러 메시지 i18n)
```

응답 헤더(공통):
```
X-Request-ID:       {echo or generated}
X-RateLimit-Remaining: {n}
X-Cache:            HIT | MISS | BYPASS   # Redis 캐시 적용 응답에 한해 노출
```

## 1-2. 공통 응답 포맷

```python
from datetime import datetime
from typing import Annotated, Generic, List, Optional, TypeVar
from pydantic import BaseModel, ConfigDict, Field

T = TypeVar("T")


class Pagination(BaseModel):
    page: Annotated[int, Field(ge=1, description="현재 페이지(1-base)")]
    limit: Annotated[int, Field(ge=1, le=200, description="페이지 크기")]
    total: Annotated[int, Field(ge=0, description="전체 항목 수")]
    total_pages: Annotated[int, Field(ge=0, description="전체 페이지 수")]


class MetaInfo(BaseModel):
    timestamp: datetime              # 응답 생성 시각(서버)
    cached_at: Optional[datetime] = None   # Redis 캐시 적중 시 캐시 생성 시각
    request_id: str                  # X-Request-ID 에코


class SingleResponse(BaseModel, Generic[T]):
    data: T
    meta: MetaInfo


class ListResponse(BaseModel, Generic[T]):
    data: List[T]
    pagination: Pagination
    meta: MetaInfo


class FieldError(BaseModel):
    field: str                       # 예: "qty"
    code: str                        # 예: "MUST_BE_POSITIVE"
    message: str                     # 한국어 사용자 메시지


class ErrorDetail(BaseModel):
    code: str                        # 예: VALIDATION_ERROR
    message: str                     # 한국어 사용자 메시지
    details: Optional[List[FieldError]] = None


class ErrorResponse(BaseModel):
    error: ErrorDetail
    meta: MetaInfo
```

## 1-3. 공통 에러 코드

| HTTP | code | 설명 | 비고 |
|------|------|------|------|
| 400 | `VALIDATION_ERROR` | 요청 파라미터/바디 형식 오류 | `details[]` 포함 |
| 401 | `UNAUTHORIZED` | JWT 없음/만료 | refresh 유도 |
| 403 | `FORBIDDEN` | 권한 부족(RBAC) | role 정보는 노출 금지 |
| 404 | `NOT_FOUND` | 리소스 없음 | 존재 유무를 추측 가능한 경우 403으로 마스킹 검토 |
| 409 | `CONFLICT` | 중복(예: 동일 LOT 재등록) | |
| 422 | `UNPROCESSABLE` | 비즈니스 규칙 위반(BR 위반) | 예: 사용된 LOT 삭제 |
| 423 | `LOCKED` | 동기화/잠금 충돌 | ERP 동기화 진행 중 |
| 429 | `RATE_LIMITED` | 요청 폭주 | `Retry-After` 헤더 |
| 500 | `INTERNAL_ERROR` | 서버 내부 오류 | 추적용 `request_id` 강조 |
| 503 | `UPSTREAM_UNAVAILABLE` | ERP/외부 시스템 장애 | |

**비즈니스 규칙 코드 네임스페이스:**
- `BR-M2-001` ~ : 모듈 2(입고재고) 규칙
- `BR-M1-001` ~ : 모듈 1(대시보드) 규칙

에러 응답 예시:
```json
{
  "error": {
    "code": "UNPROCESSABLE",
    "message": "합격 판정 전에는 재고를 이동할 수 없습니다.",
    "details": [
      { "field": "inspection_result", "code": "BR-M2-002", "message": "검사 결과가 'pass'여야 합니다." }
    ]
  },
  "meta": { "timestamp": "...", "request_id": "..." }
}
```

## 1-4. 인증 엔드포인트 (M6 상세는 별도 문서, 여기선 계약만)

### POST /api/v1/auth/login
**설명:** 사번 + 비밀번호로 로그인하여 Access/Refresh Token 발급.
**인증:** 불필요
**요청 바디:**
```python
class LoginRequest(BaseModel):
    employee_no: Annotated[str, Field(min_length=1, max_length=20)]  # 사번
    password:    Annotated[str, Field(min_length=8, max_length=128)]
```
**응답 200:**
```python
class TokenPair(BaseModel):
    access_token:  str
    refresh_token: str
    token_type:    str = "Bearer"
    expires_in:    int   # access token 유효 초 (예: 3600)
    user: "UserBrief"

class UserBrief(BaseModel):
    user_id:     str
    employee_no: str
    name:        str
    roles:       List[str]   # 예: ["production_manager", "qa_staff"]
```
**에러:** 401 `UNAUTHORIZED` (사번/비밀번호 불일치), 423 `LOCKED` (5회 실패 잠금)

### POST /api/v1/auth/refresh
**설명:** Refresh Token으로 Access Token 재발급.
**인증:** Refresh Token(바디로 전달)
**요청 바디:** `{ "refresh_token": "..." }`
**응답 200:** `TokenPair` (refresh rotation 적용 — 새 refresh 동시 발급)

### POST /api/v1/auth/logout
**설명:** 현재 Access/Refresh 토큰 무효화(Redis 블랙리스트 등록).
**인증:** Bearer 필수
**응답 204:** No Content

## 1-5. WebSocket 채널

| 채널 | 경로 | 인증 | 페이로드 | 권한 |
|------|------|------|----------|------|
| 실시간 위험 알람 | `WS /ws/alarms` | JWT(query `?token=`) | `AlarmEvent` | 전체 |
| 설비별 IoT 스트림 | `WS /ws/equipment/{equipment_id}` | JWT | `EquipmentTelemetry` | 공정관리 권한 |
| AI 분석 진행률 | `WS /ws/analysis/{job_id}` | JWT | `AnalysisProgress` | 작업 소유자 |

**구독/이벤트 포맷(공통):**
```python
class WsEvent(BaseModel):
    type: str           # "alarm.created" | "alarm.acked" | "iot.telemetry" | "ai.progress"
    payload: dict
    server_time: datetime
```
- 하트비트: 서버 → 클라이언트 30초 주기 `{"type":"ping"}`. 60초 무응답 시 종료.
- 백프레셔: 클라이언트 미응답 큐가 100건 초과 시 서버가 강제 종료.
- 인증 만료: 토큰 만료 시 `{"type":"auth.expired"}` 후 close(code=4401).

---

# PART 2 — 모듈 1: AI 대시보드 API

## 2-0. 모듈 1 공통

- **Redis 캐시 키 네임스페이스:** `mes:m1:{endpoint}:{hash(params)}`
- **권한 매트릭스:** 본 모듈 조회는 `dashboard_view` 권한 보유자 전체.
- **as_of:** 모든 응답에 `as_of`(데이터 기준시각)와 `meta.cached_at`을 분리하여 노출 — UI의 "기준시각 09:30 [동기화 OK]" 배지 구현용.

### 공통 쿼리 파라미터

| 파라미터 | 타입 | 필수 | 설명 |
|---------|------|------|------|
| `period` | `today \| week \| month` | N (기본 `today`) | 집계 기간 |
| `process_id` | `str` | N | 공정 ID(절단/성형/용접 등) |
| `line_id` | `str` | N | 라인 ID(A/B/C 라인) |

---

### GET /api/v1/dashboard/summary
**설명:** 4대 요약 카드(생산/품질/설비/출하) 집계 데이터를 한 번에 반환.
**인증:** Bearer JWT 필수
**권한:** `dashboard_view`

**쿼리 파라미터:**
| 파라미터 | 타입 | 필수 | 설명 |
|---------|------|------|------|
| `period` | `today \| week \| month` | N | 기본 `today` |
| `process_id` | `str` | N | 공정 필터 |
| `line_id` | `str` | N | 라인 필터 |

**응답 200:**
```python
from enum import Enum

class CardStatus(str, Enum):
    normal   = "normal"
    warning  = "warning"
    critical = "critical"


class ProductionCard(BaseModel):
    value:    int         # 생산 건수
    unit:     str = "건"
    progress: int         # 진행률(%)
    status:   CardStatus
    trend:    str         # "+3" / "-1" 등 전일 대비
    target:   int         # 목표치
    label:    str = "생산현황"


class QualityCard(BaseModel):
    value:       str      # 불량률(%) 문자열 — 소수 처리 일관성
    unit:        str = "%"
    status:      CardStatus
    trend:       str
    top_defect:  str      # 최다 불량 유형 (예: "용접부 기공")
    label:       str = "불량률"


class EquipmentCard(BaseModel):
    value:   str          # 가동률(%) 문자열
    unit:    str = "%"
    status:  CardStatus
    alarms:  int          # 미해제 알람 수
    total:   int          # 전체 설비 수
    running: int          # 가동 중 설비 수
    label:   str = "설비가동률"


class ShipmentCard(BaseModel):
    value:    int
    unit:     str = "건"
    delayed:  int
    ontime:   int
    progress: int
    status:   CardStatus
    label:    str = "출하현황"


class DashboardSummary(BaseModel):
    production: ProductionCard
    quality:    QualityCard
    equipment:  EquipmentCard
    shipment:   ShipmentCard
    as_of:      datetime          # 데이터 기준시각

# 최종 응답: SingleResponse[DashboardSummary]
```

**주요 로직:**
- PostgreSQL 집계 뷰(`v_dashboard_summary_today` 등)에서 카드별 사전 계산 값 조회.
- `period` 변경 시 다른 뷰/머터리얼라이즈드 뷰로 라우팅.
- 임계 규칙(예: 불량률 ≥ 3.0% → `warning`)은 기준정보 M7.1에서 로드.

**캐시/성능:**
- Redis `mes:m1:summary:{period}:{process}:{line}` TTL 30초.
- 캐시 미스 시 집계 200ms 이내(인덱스 + 뷰 사전 계산 전제).
- `Cache-Control: private, max-age=20` 권장.

**에러:** 403(`FORBIDDEN`), 422 (잘못된 period 값)

---

### GET /api/v1/dashboard/production-chart
**설명:** 공정별 생산량 vs 목표 차트 데이터.
**인증:** Bearer JWT 필수
**권한:** `dashboard_view`

**쿼리 파라미터:**
| 파라미터 | 타입 | 필수 | 설명 |
|---------|------|------|------|
| `period` | `today \| week \| month` | N | 기본 `today` |
| `process_id` | `str` | N | 특정 공정 필터 |

**응답 200:**
```python
class ProductionChartPoint(BaseModel):
    label:  str   # 공정명(절단/성형/용접/가공/조립/검사)
    value:  int   # 생산량
    target: int   # 목표량

class ProductionChartData(BaseModel):
    points: List[ProductionChartPoint]
    as_of:  datetime
# 응답: SingleResponse[ProductionChartData]
```

**주요 로직:** 공정별 합계 GROUP BY → `process_master.display_order`로 정렬.
**캐시:** Redis TTL 60초.
**에러:** 403, 422

---

### GET /api/v1/dashboard/equipment-status
**설명:** 8개 설비 현황 그리드(라인 그룹화).
**인증:** Bearer JWT 필수
**권한:** `dashboard_view`

**응답 200:**
```python
class EquipmentStatus(str, Enum):
    normal   = "normal"
    warning  = "warning"
    critical = "critical"
    offline  = "offline"

class EquipmentItem(BaseModel):
    equipment_id: str
    name:         str            # 예: "레이저커팅2"
    status:       EquipmentStatus
    line:         str            # "A라인"
    uptime:       int            # 가동률(%) 0~100
    alarm:        Optional[str] = None   # 현재 알람 메시지 1줄 요약

class EquipmentStatusData(BaseModel):
    items: List[EquipmentItem]
    as_of: datetime
# 응답: SingleResponse[EquipmentStatusData]
```

**주요 로직:**
- 최근 5분 IoT 텔레메트리 평균/최신 상태로 산출.
- `status` 결정 규칙은 BR-M1-010(임계 초과 시 critical 등).

**캐시:** Redis TTL 15초 (실시간성 강조). WS `/ws/equipment/{id}` 가 보조.
**에러:** 403

---

### GET /api/v1/dashboard/quality-trend
**설명:** 일자별 불량률 트렌드 + 임계선.
**인증:** Bearer JWT 필수
**권한:** `dashboard_view`

**쿼리 파라미터:**
| 파라미터 | 타입 | 필수 | 설명 |
|---------|------|------|------|
| `days` | `int` (1~30) | N | 기본 7 |
| `process_id` | `str` | N | 공정 필터 |

**응답 200:**
```python
class QualityTrendPoint(BaseModel):
    date:         str    # "05/28" 또는 "2026-05-28"
    defect_rate:  float  # 단위 %

class QualityTrendData(BaseModel):
    points:    List[QualityTrendPoint]
    threshold: float                 # 예: 3.0
    as_of:     datetime
# 응답: SingleResponse[QualityTrendData]
```

**주요 로직:** `quality_inspection` 일자별 합계 / 총 검사수 × 100. threshold는 M7.1 기준 로드.
**캐시:** Redis TTL 5분(분 단위 집계로 충분).
**에러:** 403, 422 (days 범위 초과)

---

### GET /api/v1/dashboard/shipment-schedule
**설명:** 출하 일정 + 생산 진행률 연계.
**인증:** Bearer JWT 필수
**권한:** `dashboard_view`

**쿼리 파라미터:**
| 파라미터 | 타입 | 필수 | 설명 |
|---------|------|------|------|
| `from_date` | `date` | N | 시작일(기본: 오늘) |
| `to_date` | `date` | N | 종료일(기본: 오늘 + 7일) |
| `status` | `normal \| warning \| critical \| all` | N | 기본 `all` |

**응답 200:**
```python
class ShipmentScheduleItem(BaseModel):
    order_no: str         # "ORD-2026-0188"
    customer: str
    item:     str
    due_date: str         # "2026-05-28" (KST date)
    status:   CardStatus  # normal/warning/critical
    progress: int         # 0~100

class ShipmentScheduleData(BaseModel):
    items: List[ShipmentScheduleItem]
    as_of: datetime
# 응답: SingleResponse[ShipmentScheduleData]
```

**주요 로직:**
- M4(출하물류) 출하 일정 + M5(공정) 생산 진척률 조인.
- `status` 결정: due_date 임박 + progress 부족 → `warning/critical` (BR-M1-020).

**캐시:** Redis TTL 60초.
**에러:** 403, 422

---

### GET /api/v1/alarms
**설명:** 활성 알람 목록(대시보드 우상단/AlarmCenter 공용).
**인증:** Bearer JWT 필수
**권한:** `dashboard_view`

**쿼리 파라미터:**
| 파라미터 | 타입 | 필수 | 설명 |
|---------|------|------|------|
| `status` | `active \| acked \| all` | N | 기본 `active` |
| `severity` | `critical \| warning \| all` | N | 기본 `all` |
| `equipment_id` | `str` | N | 특정 설비 |
| `page` | `int` | N | 기본 1 |
| `limit` | `int` (1~100) | N | 기본 20 |

**응답 200:**
```python
class AlarmSeverity(str, Enum):
    critical = "critical"
    warning  = "warning"
    info     = "info"

class AlarmItem(BaseModel):
    id:           int
    type:         AlarmSeverity     # mockup의 'type' 필드 매핑
    equipment:    str               # "레이저커팅기2"
    equipment_id: str
    lot:          Optional[str]     # "LOT-20260528-CUT-003"
    message:      str               # 한국어 메시지
    occurred_at:  datetime          # 발생 시각
    time_display: str               # "09:12" UI 표시용
    acked:        bool
    acked_by:     Optional[str] = None
    acked_at:     Optional[datetime] = None

# 응답: ListResponse[AlarmItem]
```

**주요 로직:**
- 기본 정렬: `severity` 내림차순(critical 우선) + `occurred_at` 내림차순.
- 페이지네이션 표준 적용. 새 알람 발생 시 WS `/ws/alarms` 푸시.

**캐시:** 캐시 미적용(실시간성 우선). DB 인덱스: `(status, severity, occurred_at desc)`.
**에러:** 403, 422

---

### PATCH /api/v1/alarms/{alarm_id}/ack
**설명:** 알람 확인(ack) 처리.
**인증:** Bearer JWT 필수
**권한:** 해당 설비 담당자 이상(`equipment_operator | production_manager | admin`)

**요청 바디:**
```python
class AlarmAckRequest(BaseModel):
    comment: Optional[Annotated[str, Field(max_length=500)]] = None
```

**응답 200:**
```python
class AlarmAckResult(BaseModel):
    id:       int
    acked:    bool
    acked_by: str          # 사번
    acked_at: datetime
    comment:  Optional[str] = None
# 응답: SingleResponse[AlarmAckResult]
```

**주요 로직:**
- `UPDATE alarm SET acked=true, acked_by=:user, acked_at=now() WHERE id=:id AND acked=false RETURNING ...`
  → 0행 갱신 시 409 (`ALREADY_ACKED`).
- 이력 테이블 `alarm_ack_log` INSERT (감사용).
- WS `/ws/alarms` 로 `alarm.acked` 이벤트 브로드캐스트.

**캐시:** 캐시 무관(쓰기). 관련 list 캐시 invalidate 불요(목록은 무캐시).
**에러:** 401, 403, 404, 409(이미 ack)

---

# PART 3 — 모듈 2: 입고재고관리 API

## 3-0. 모듈 2 공통

**비즈니스 규칙 요약(wireframe D-1 ~ D-6 근거):**
- `BR-M2-001` (LR-1): LOT 번호 수동 입력 불가. 서버 원자적 채번.
- `BR-M2-002`: 합격(`pass`) 판정 전에는 사용/출하 이동 불가.
- `BR-M2-003` (LR-4): 사용된 LOT 삭제 불가(소프트 삭제도 차단). 미사용 분만 소프트 삭제.
- `BR-M2-004` (V-01~V-06): 중량 0/음수 금지, 미래 일자 금지, 미등록 품목/공급처 금지.
- `BR-M2-005` (ER-2): ERP 충돌 시 MES가 SoR.
- `BR-M2-006`: 불합격/보류 LOT은 사용 금지 배너 강제, API 차원에서 이동 거부.

**Redis 키:** `mes:m2:{resource}:{params_hash}`
**MongoDB 컬렉션:** `inbound_attachment` (시험성적서/사진 메타), `ai_query_log` (2.5 AI 질의 로그)

---

## 3.1 입고 관련

### GET /api/v1/receipts
**설명:** 입고 목록 조회(필터/페이지네이션).
**인증:** Bearer JWT 필수
**권한:** `inventory_view`

**쿼리 파라미터:**
| 파라미터 | 타입 | 필수 | 설명 |
|---------|------|------|------|
| `item_code` | `str` | N | 품목코드 부분일치 |
| `supplier_id` | `str` | N | 공급처 ID (예: `SUP-007`) |
| `from_date` | `date` | N | 입고 시작일 |
| `to_date` | `date` | N | 입고 종료일 |
| `inspection_result` | `pass \| conditional \| fail \| pending \| all` | N | 기본 `all` |
| `keyword` | `str` | N | LOT/품명/공급처 통합 검색 |
| `page` | `int` | N | 기본 1 |
| `limit` | `int` (1~200) | N | 기본 50 |
| `sort` | `inbound_at_desc \| inbound_at_asc \| lot_asc` | N | 기본 `inbound_at_desc` |

**응답 200:**
```python
class InspectionResult(str, Enum):
    pass_   = "pass"           # 'pass'는 예약어 → alias 'pass'
    conditional = "conditional"
    fail    = "fail"
    pending = "pending"

    model_config = ConfigDict(use_enum_values=True)


class ReceiptListItem(BaseModel):
    receipt_id:        str    # "INB-20260528-001"
    lot_no:            str    # "LOT-20260528-STL-001"
    item_code:         str
    item_name:         str
    spec:              str    # "1200×2400 t10"
    qty:               float
    unit:              str    # "매", "본", "개", "kg" 등
    weight_kg:         float
    supplier_id:       str
    supplier_name:     str
    inbound_at:        datetime
    inbound_at_display: str   # "08:20" UI 표시용
    inspection_result: InspectionResult
    status:            str    # "입고완료" | "보류중" | "불합격" | "반품처리중"

# 응답: ListResponse[ReceiptListItem]
```

**주요 로직:**
- DB 인덱스: `(inbound_at desc)`, `(item_code, inbound_at desc)`, `(supplier_id, inbound_at desc)`.
- `keyword`는 GIN 인덱스(`lot_no, item_name, supplier_name` trigram) 사용.
- 행 좌측 보더 강조(🔴 불합격)는 클라이언트에서 `inspection_result == fail` 판단.

**캐시:** 캐시 미적용(쓰기 빈도 높음). 단, 동일 파라미터 1초 이내 중복 호출은 Redis 1초 TTL 디바운스 캐시.
**에러:** 403, 422

---

### POST /api/v1/receipts
**설명:** 입고 등록(QC 검사 결과 포함). LOT 번호는 서버 자동 채번.
**인증:** Bearer JWT 필수
**권한:** `inventory_create` (입고담당 이상)

**요청 바디:**
```python
class ReceiptCreateRequest(BaseModel):
    item_code:         Annotated[str, Field(min_length=1, max_length=40)]
    supplier_id:       Annotated[str, Field(pattern=r"^SUP-\d{3,}$")]
    qty:               Annotated[float, Field(gt=0, description="수량 (> 0)")]
    unit:              Annotated[str, Field(min_length=1, max_length=10)]
    weight_kg:         Annotated[float, Field(gt=0, description="중량 kg (> 0)")]
    inspection_result: InspectionResult
    inbound_at:        Optional[datetime] = None  # 기본 now(), 미래 일자 금지
    remark:            Optional[Annotated[str, Field(max_length=1000)]] = None
    attachment_ids:    Optional[List[str]] = None # 사전 업로드된 첨부 ID
    client_request_id: Annotated[str, Field(description="멱등성 키(UUID)")]

    model_config = ConfigDict(extra="forbid")
```

**응답 201:**
```python
class ReceiptCreateResult(BaseModel):
    receipt_id: str       # 서버 채번 "INB-20260528-006"
    lot_no:     str       # 서버 채번 "LOT-20260528-STL-001"
    status:     str       # "입고완료" 등
    label_url:  Optional[str]  # QR/바코드 라벨 PDF URL (비동기 생성, polling 또는 WS)
# 응답: SingleResponse[ReceiptCreateResult]
```

**주요 로직 (BR-M2-001, D-1 원자적 채번):**
1. 멱등성 검사: `client_request_id` 동일 요청 5분 내 재호출 → 동일 결과 반환.
2. 트랜잭션 시작.
3. 품목 마스터(M7) / 공급처 마스터 존재 검증 (없으면 422 `BR-M2-004`).
4. `inbound_at` 미래 일자 → 422.
5. LOT 채번:
   ```sql
   INSERT INTO lot_seq (lot_date, item_group, seq)
   VALUES (:date, :group, 1)
   ON CONFLICT (lot_date, item_group)
   DO UPDATE SET seq = lot_seq.seq + 1
   RETURNING seq;
   ```
   → `LOT-YYYYMMDD-{GRP}-{seq:03d}` 포맷.
6. `receipts` INSERT + `lot` INSERT (FK).
7. 트랜잭션 커밋 → 라벨 생성 Celery 작업 큐잉(SQS).
8. 응답에서 `label_url`은 비동기이므로 `None` 가능, 완료 시 WS `/ws/analysis/{job_id}`로 통지.

**캐시:** 쓰기 — 관련 캐시(없지만 향후 list 캐시 추가 시 invalidate 필요).
**에러:**
- 422 `BR-M2-004` (검증 실패: 중량 0, 미래일자, 미등록 품목/공급처)
- 409 `CONFLICT` (멱등 키 충돌 + 다른 페이로드)
- 423 `LOCKED` (해당 품목군의 채번 시퀀스 락 대기 시간 초과)

---

### GET /api/v1/receipts/{receipt_id}
**설명:** 입고 상세 단건 조회(첨부, 검사 항목 포함).
**인증:** Bearer JWT 필수
**권한:** `inventory_view`

**응답 200:**
```python
class AttachmentRef(BaseModel):
    attachment_id: str
    filename:      str
    content_type:  str
    size_bytes:    int
    download_url:  str   # S3 presigned URL (TTL 5분)

class InspectionFindings(BaseModel):
    method:       str             # 외관/치수/성적서 등
    result:       InspectionResult
    inspector:    str             # 검사자 사번
    inspected_at: datetime
    note:         Optional[str] = None

class ReceiptDetail(ReceiptListItem):
    remark:        Optional[str]
    attachments:   List[AttachmentRef]
    inspections:   List[InspectionFindings]
    created_by:    str
    created_at:    datetime
    updated_by:    Optional[str] = None
    updated_at:    Optional[datetime] = None
# 응답: SingleResponse[ReceiptDetail]
```

**주요 로직:** `receipts` + `lot` + `inspection` + MongoDB `inbound_attachment` 조인 후 S3 presigned URL 발급.
**캐시:** 미적용(상세 페이지는 신선도 우선).
**에러:** 403, 404

---

### PATCH /api/v1/receipts/{receipt_id}/inspect
**설명:** 검사 결과 업데이트(합격/불합격/조건부/보류). 결과 변경 시 LOT 상태 전파.
**인증:** Bearer JWT 필수
**권한:** `qa_staff` 또는 `qa_manager`

**요청 바디:**
```python
class InspectUpdateRequest(BaseModel):
    inspection_result: InspectionResult
    method:            Optional[Annotated[str, Field(max_length=40)]] = None
    note:              Annotated[str, Field(min_length=1, max_length=1000)]   # 변경 사유 필수
    attachment_ids:    Optional[List[str]] = None
```

**응답 200:**
```python
class InspectUpdateResult(BaseModel):
    receipt_id:        str
    lot_no:            str
    inspection_result: InspectionResult
    status:            str           # 새로운 상태(예: "불합격")
    propagated:        bool          # 사용 차단 등 후속 전파 여부
    inspected_at:      datetime
    inspector:         str
# 응답: SingleResponse[InspectUpdateResult]
```

**주요 로직:**
- BR-M2-006: 결과가 `fail` 또는 `pending`으로 변경되면 → 해당 LOT의 사용/이동 가능 상태 차단(`lot.use_blocked = true`).
- `inspection` 이력 INSERT(append-only). 기존 행 UPDATE 금지(감사 추적).
- 결과 변경 시 WS `/ws/alarms` 로 `alarm.created`(불합격 입고) 푸시.
- ERP 동기화 큐에 LOT 상태 변경 이벤트 enqueue.

**캐시:** 미적용.
**에러:** 401, 403, 404, 422 (`note` 누락 등)

---

## 3.2 LOT 이력

### GET /api/v1/lots/{lot_id}/history
**설명:** LOT의 입고 → 사용 → 출하 3단계 타임라인.
**인증:** Bearer JWT 필수
**권한:** `inventory_view`

**경로 파라미터:** `lot_id` (예: `LOT-20260528-STL-001`). QR 스캔 결과를 그대로 전달.

**응답 200:**
```python
class LotStage(str, Enum):
    inbound  = "inbound"
    in_use   = "in_use"
    consumed = "consumed"
    shipped  = "shipped"
    blocked  = "blocked"

class LotTimelineEntry(BaseModel):
    stage:       LotStage           # inbound | in_use | shipped
    occurred_at: Optional[datetime] # 미발생 단계는 None
    qty:         Optional[float]
    weight_kg:   Optional[float]
    ref_id:      Optional[str]      # INB-... / WO-... / SHIP-...
    ref_module:  Optional[str]      # "M2" | "M5" | "M4"
    sub:         Optional[str]      # 보조 설명("레이저커팅" 등)
    completed:   bool               # ●완료(true) / ○대기(false)

class LotHistory(BaseModel):
    lot_no:             str
    item_code:          str
    item_name:          str
    supplier_id:        str
    supplier_name:      str
    inspection_result:  InspectionResult
    current_stage:      LotStage
    inbound_weight_kg:  float
    consumed_weight_kg: float
    remaining_weight_kg:float
    use_blocked:        bool        # true면 UI에서 ⛔ 사용 금지 배너
    timeline:           List[LotTimelineEntry]
# 응답: SingleResponse[LotHistory]
```

**주요 로직:**
- `lot` 헤더 + `receipts`(M2) + `work_order_consumption`(M5) + `shipment_line`(M4) 좌측 외부 조인.
- 미발생 단계는 `completed=false`, `occurred_at=None` 로 반환(UI 빈 원 ○).
- 인덱스: `lot.lot_no` (PK 또는 unique). 조회 500ms 이내 목표.

**캐시:** Redis TTL 30초 (`mes:m2:lot:history:{lot}`) — 빈번한 추적 조회 대비.
**에러:** 403, 404 (LOT 미존재)

---

### GET /api/v1/lots/{lot_id}/impact
**설명:** 불합격/조건부 LOT의 영향 범위(역추적) 분석. 클레임 대응용.
**인증:** Bearer JWT 필수
**권한:** `qa_staff | qa_manager | production_manager`

**쿼리 파라미터:**
| 파라미터 | 타입 | 필수 | 설명 |
|---------|------|------|------|
| `include_shipped` | `bool` | N | 기본 true(출하분 포함) |
| `format` | `json \| csv \| pdf` | N | 기본 json. csv/pdf는 비동기 |

**응답 200 (json):**
```python
class ImpactedProductionLot(BaseModel):
    production_lot:  str    # "PLOT-2026-0345"
    work_order:      str    # "WO-2026-0345"
    process:         str    # "레이저커팅"
    consumed_at:     datetime
    qty:             float

class ImpactedShipment(BaseModel):
    shipment_id:  str       # "SHIP-2026-0090"
    order_no:     str
    customer:     str
    shipped_at:   Optional[datetime]   # None → 미출하
    is_shipped:   bool

class LotImpactReport(BaseModel):
    lot_no:               str
    inspection_result:    InspectionResult
    impacted_production:  List[ImpactedProductionLot]
    impacted_shipments:   List[ImpactedShipment]
    not_shipped_count:    int
    shipped_count:        int
    export_url:           Optional[str] = None   # format != json 시 비동기 생성 결과 URL
# 응답: SingleResponse[LotImpactReport]
```

**응답 202 (csv/pdf 비동기):**
```python
class ExportJobAccepted(BaseModel):
    job_id:    str
    status:    str = "queued"
    poll_url:  str    # GET /api/v1/jobs/{job_id}
    ws_channel:str    # "/ws/analysis/{job_id}"
```

**주요 로직:**
- 역추적: `lot` → `work_order_consumption` → `production_lot` → `shipment_line`.
- 재귀 그래프 탐색은 PostgreSQL `WITH RECURSIVE` CTE 사용, 깊이 제한 5.
- CSV/PDF 생성은 Celery 작업으로 분리.

**캐시:** Redis TTL 2분(역추적 비용 큼). 동일 LOT 재조회 시 캐시 적중.
**에러:** 403, 404, 422 (`format` 잘못된 값)

---

## 3.3 재고 현황

### GET /api/v1/inventory
**설명:** 재고 현황 목록(위치/품목/안전재고 대비 상태).
**인증:** Bearer JWT 필수
**권한:** `inventory_view`

**쿼리 파라미터:**
| 파라미터 | 타입 | 필수 | 설명 |
|---------|------|------|------|
| `location` | `str` | N | 창고 위치(부분일치, 예: "A-창고") |
| `item_code` | `str` | N | 품목코드 |
| `status` | `normal \| warning \| critical \| all` | N | 기본 `all` |
| `below_safety` | `bool` | N | true면 안전재고 미달분만 |
| `page` | `int` | N | 기본 1 |
| `limit` | `int` (1~200) | N | 기본 50 |

**응답 200:**
```python
class StockStatus(str, Enum):
    normal   = "normal"
    warning  = "warning"
    critical = "critical"

class InventoryItem(BaseModel):
    item_code:       str
    item_name:       str
    location:        str          # "A-창고-01"
    current_qty:     float
    unit:            str
    current_weight:  float         # kg
    safety_qty:      float
    max_qty:         float
    status:          StockStatus
    last_updated:    datetime
    last_updated_display: str      # "09:30" 또는 "전일"

# 응답: ListResponse[InventoryItem]
```

**주요 로직:**
- 머터리얼라이즈드 뷰 `mv_current_inventory` (LOT 합산 + 사용 차감). 5분 주기 리프레시 + 입고/소비 트리거 시 즉시 갱신.
- `status` 결정: `current_qty < safety_qty` → `critical`, `current_qty < safety_qty * 1.2` → `warning`, else `normal` (BR-M2-100, 임계 비율은 M7 기준정보 로드).

**캐시:** Redis TTL 60초 (`mes:m2:inventory:{filters_hash}`).
**에러:** 403, 422

---

### GET /api/v1/inventory/alerts
**설명:** 재고 경보(critical/warning 항목 + 권장 조치).
**인증:** Bearer JWT 필수
**권한:** `inventory_view`

**쿼리 파라미터:**
| 파라미터 | 타입 | 필수 | 설명 |
|---------|------|------|------|
| `type` | `critical \| warning \| all` | N | 기본 `all` |

**응답 200:**
```python
class InventoryAlertType(str, Enum):
    critical = "critical"
    warning  = "warning"

class InventoryAlert(BaseModel):
    type:        InventoryAlertType
    item_code:   str
    item_name:   str
    message:     str           # 사용자 친화 한국어 메시지
    action:      str           # 권장 조치 ("발주 권장", "긴급 발주 필요" 등)
    current_qty: float
    safety_qty:  float
    unit:        str
    detected_at: datetime
# 응답: ListResponse[InventoryAlert]
```

**주요 로직:**
- `mv_current_inventory` 에서 `status != normal` 행 필터 + 사유 메시지 합성.
- `message`/`action`은 룰 엔진(간단한 매핑 테이블 또는 기준정보 M7.x)에서 생성.

**캐시:** Redis TTL 30초.
**에러:** 403

---

## 3.5 AI Agent 질의

### POST /api/v1/inventory/ai-query
**설명:** 자연어 질의 → RAG 기반 AI Agent 응답(판단 칩 + 근거 출처). 스트리밍 지원.
**인증:** Bearer JWT 필수
**권한:** `inventory_view` (AI Agent 사용)

**요청 바디:**
```python
class AiQueryContext(BaseModel):
    lot_no:        Optional[str] = None     # 현재 화면 LOT 자동 주입
    item_code:     Optional[str] = None
    supplier_id:   Optional[str] = None
    screen:        Optional[str] = None     # "lot_trace" / "inbound_list" 등

class InventoryAiQueryRequest(BaseModel):
    question:           Annotated[str, Field(min_length=1, max_length=1000)]
    context:            Optional[AiQueryContext] = None
    conversation_id:    Optional[str] = None       # 대화 이어가기
    stream:             bool = False               # true면 SSE/Chunked 응답
    client_request_id:  Annotated[str, Field(description="멱등성 키")]
```

**응답 200 (stream=false):**
```python
class AiVerdict(str, Enum):
    pass_       = "pass"          # 🟢 합격 권장
    conditional = "conditional"   # 🟡 조건부
    fail        = "fail"          # 🔴 불합격 권장
    unknown     = "unknown"       # "모름" — 근거 부족 시

class AiSourceChip(BaseModel):
    source_type: str   # "supplier_quality" | "inspection_standard" | "lot_history" | "defect_case"
    source_id:   str   # "SUP-007/2025"
    label:       str   # "공급처 품질(SUP-007/2025)" — UI 칩 표시 텍스트
    link:        Optional[str] = None   # 원본으로 이동할 내부 경로

class AiSimilarCase(BaseModel):
    case_id: str
    title:   str
    summary: str

class InventoryAiQueryResponse(BaseModel):
    conversation_id: str
    answer:          str                # 자연어 응답 본문
    verdict:         AiVerdict          # 판단 칩
    sources:         List[AiSourceChip] # 근거 출처(필수 — 비어있으면 verdict=unknown)
    similar_cases:   List[AiSimilarCase]
    is_grounded:     bool               # sources 기반인지 (false면 추측 — 그러면 verdict=unknown 강제)
    generated_at:    datetime
    elapsed_ms:      int
# 응답: SingleResponse[InventoryAiQueryResponse]
```

**응답 200 (stream=true, `Content-Type: text/event-stream`):**
```
event: status
data: {"phase":"retrieving","message":"이력을 찾고 있어요"}

event: token
data: {"delta":"대한철강(SUP-007)은 "}

event: source
data: {"source_type":"supplier_quality","source_id":"SUP-007/2025","label":"공급처 품질(SUP-007/2025)"}

event: verdict
data: {"verdict":"pass"}

event: done
data: {"conversation_id":"...","elapsed_ms":2310}
```

**주요 로직 (wireframe D-3):**
1. 컨텍스트 보강: `lot_no` 주어지면 LOT 헤더/검사이력/공급처 품질을 벡터 검색에 인젝션.
2. RAG 검색: pgvector 또는 별도 벡터 DB에서 top-k 문서 추출.
3. LLM 생성 — system 프롬프트에서 "근거 없으면 unknown으로 답하라" 강제.
4. 응답 후처리: `sources`가 비어 있으면 `verdict=unknown`, `is_grounded=false` 강제.
5. MongoDB `ai_query_log` 에 질의·응답·출처·verdict 저장(M9.5 학습).
6. **최종 판단은 사람** — 응답에 디스클레이머 문구 포함 가능.

**캐시:**
- 동일 `client_request_id` 5분 내 재호출 멱등 처리.
- 동일 `(question_hash, context_hash)` 60초 TTL 캐시(스트리밍 미적용).

**성능 목표:** 5초 이내 1차 토큰 도착(B-5). p95 ≤ 8초.

**에러:**
- 422 `BR-M2-AI-001` — `question` 빈 문자열
- 503 `UPSTREAM_UNAVAILABLE` — LLM/벡터DB 장애 (이때 클라이언트는 "AI 응답 지연" 표시)
- 429 `RATE_LIMITED` — 사용자별 분당 20회 초과

---

# 부록 A. 권한(RBAC) 매트릭스

| Role | M1 조회 | M1 알람 ack | M2 조회 | 입고 등록 | 검사 결과 변경 | LOT 영향 분석 | AI Agent |
|------|---------|------------|---------|----------|---------------|----------------|----------|
| `admin` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `production_manager` | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ |
| `qa_manager` | ✅ | ✅(품질) | ✅ | ❌ | ✅ | ✅ | ✅ |
| `qa_staff` | ✅ | ❌ | ✅ | ❌ | ✅ | ✅ | ✅ |
| `inventory_staff` | ✅(요약) | ❌ | ✅ | ✅ | ❌ | ❌ | ✅ |
| `equipment_operator` | ✅ | ✅(담당설비) | ✅(조회) | ❌ | ❌ | ❌ | ❌ |
| `viewer` | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |

# 부록 B. 캐시 전략 요약

| 엔드포인트 | TTL | 키 |
|-----------|-----|-----|
| `GET /dashboard/summary` | 30초 | `mes:m1:summary:{period}:{process}:{line}` |
| `GET /dashboard/production-chart` | 60초 | `mes:m1:prod_chart:...` |
| `GET /dashboard/equipment-status` | 15초 | `mes:m1:equip:...` |
| `GET /dashboard/quality-trend` | 5분 | `mes:m1:quality_trend:...` |
| `GET /dashboard/shipment-schedule` | 60초 | `mes:m1:ship_sched:...` |
| `GET /alarms` | 미적용 | — (디바운스 1초만) |
| `GET /receipts` | 미적용(1초 디바운스) | — |
| `GET /lots/{id}/history` | 30초 | `mes:m2:lot:history:{lot}` |
| `GET /lots/{id}/impact` | 2분 | `mes:m2:lot:impact:{lot}` |
| `GET /inventory` | 60초 | `mes:m2:inv:{filters}` |
| `GET /inventory/alerts` | 30초 | `mes:m2:inv:alerts:{type}` |
| `POST /inventory/ai-query` | 60초(질의 해시) | `mes:m2:ai:{qhash}:{ctxhash}` |

# 부록 C. 멱등성 정책

- 모든 `POST` / `PATCH` 쓰기 엔드포인트는 `client_request_id` (UUID v4) 권장(필수: `POST /receipts`, `POST /inventory/ai-query`).
- Redis `mes:idem:{user_id}:{client_request_id}` TTL 5분에 결과 캐시 → 동일 키 재호출 시 동일 응답 반환.

# 부록 D. 페이지네이션 규약

- 기본 `page=1`, `limit`는 엔드포인트별 기본/최대 명시.
- 최대 `limit=200`. 초과 시 422.
- 200건 초과 내보내기는 비동기 export 엔드포인트(`format=csv|pdf`, 202 + job_id) 사용.

---

## 다음 단계
- M3(수주견적), M4(출하물류), M5(공정관리), M6(사용자/시스템), M7(기준정보), M8(데이터), M9(AI Agent 통합), M10(KPI) 각 담당자가 동일 포맷으로 명세 작성.
- 본 문서의 공통 모델(`SingleResponse`, `ListResponse`, `ErrorResponse`, `MetaInfo`, `Pagination`)을 모든 모듈에서 재사용.
- 구현 단계 진입 시 `packages/api-schema/` 에 Pydantic 모델 코드 생성 → OpenAPI 자동 추출 → Next.js `api-client` 패키지 생성.
