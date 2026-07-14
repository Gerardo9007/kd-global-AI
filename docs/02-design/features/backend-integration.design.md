# Design: backend-integration
> KD Global Tec MES — Phase 7 백엔드 통합 설계
> 작성일: 2026-05-28 | 레벨: Dynamic | 참조: backend-integration.plan.md

---

## 1. 프로젝트 초기화

### 1-1. 디렉토리 위치

```
C:\gerardo\01 SmallSF\KD-Global-Tec\
└── backend/          ← FastAPI 프로젝트 루트
```

### 1-2. 초기화 명령

```bash
# uv 설치 (없는 경우)
pip install uv

# FastAPI 프로젝트 생성
mkdir backend && cd backend
uv init --no-workspace
uv add fastapi uvicorn[standard] sqlalchemy asyncpg alembic \
       python-jose[cryptography] passlib[bcrypt] pydantic-settings \
       redis motor httpx python-multipart
uv add --dev pytest pytest-asyncio httpx ruff

# 환경 변수 파일
cp .env.example .env.dev
```

### 1-3. Docker Compose — `docker-compose.dev.yml`

```yaml
version: '3.9'
services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: kd_mes_dev
      POSTGRES_USER: mes_user
      POSTGRES_PASSWORD: mes_pass_dev
    ports: ["5432:5432"]
    volumes: [pg_data:/var/lib/postgresql/data]

  mongodb:
    image: mongo:7-jammy
    ports: ["27017:27017"]
    volumes: [mongo_data:/data/db]

  redis:
    image: redis:7-alpine
    command: redis-server --appendonly yes
    ports: ["6379:6379"]
    volumes: [redis_data:/data]

  api:
    build: .
    ports: ["8000:8000"]
    environment:
      DATABASE_URL: postgresql+asyncpg://mes_user:mes_pass_dev@postgres:5432/kd_mes_dev
      MONGODB_URL: mongodb://mongodb:27017/kd_mes_dev
      REDIS_URL: redis://redis:6379/0
      JWT_SECRET: dev-secret-change-in-production
      JWT_ALGORITHM: HS256
      CORS_ORIGINS: '["http://localhost:3000"]'
    depends_on: [postgres, mongodb, redis]
    volumes: [.:/app]
    command: uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

volumes:
  pg_data:
  mongo_data:
  redis_data:
```

---

## 2. 프로젝트 구조

```
backend/
├── pyproject.toml
├── .env.dev                        # 개발 환경 변수 (gitignore)
├── .env.example                    # 환경 변수 템플릿
├── Dockerfile
├── alembic.ini
├── alembic/
│   └── versions/
│       └── 001_initial_schema.py
├── app/
│   ├── main.py                     # FastAPI 앱 + CORS + 미들웨어
│   ├── core/
│   │   ├── config.py               # pydantic-settings
│   │   ├── deps.py                 # 의존성 (DB 세션, 현재 사용자)
│   │   ├── security.py             # JWT 발급·검증, 비밀번호 해싱
│   │   └── redis.py                # Redis 비동기 클라이언트
│   ├── models/                     # SQLAlchemy 2.0 ORM 모델
│   │   ├── base.py
│   │   ├── user.py
│   │   ├── alarm.py
│   │   └── dashboard.py
│   ├── schemas/                    # Pydantic v2 요청/응답 스키마
│   │   ├── common.py               # SingleResponse, ListResponse
│   │   ├── auth.py
│   │   └── dashboard.py
│   ├── routers/                    # 엔드포인트 라우터
│   │   ├── auth.py
│   │   ├── dashboard.py
│   │   ├── alarms.py
│   │   ├── inventory.py            # TODO: ERP 항목 stub
│   │   ├── quotation.py
│   │   ├── shipment.py
│   │   ├── process.py
│   │   ├── admin.py
│   │   ├── master.py
│   │   ├── data_mgmt.py
│   │   ├── ai_agent.py
│   │   └── kpi.py
│   ├── services/                   # 비즈니스 로직
│   │   ├── auth_service.py
│   │   ├── dashboard_service.py
│   │   └── alarm_service.py
│   └── ws/                         # WebSocket
│       ├── manager.py              # 연결 관리 (ConnectionManager)
│       └── alarms.py               # /ws/alarms 핸들러
└── seed/
    └── initial_data.py             # 초기 사용자·코드 데이터
```

---

## 3. 핵심 파일 명세

### 3-1. `app/main.py`

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.routers import auth, dashboard, alarms  # 외 모듈 라우터

app = FastAPI(title="KD MES API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 요청 로깅 미들웨어 (X-Request-ID, 소요시간)
@app.middleware("http")
async def log_requests(request, call_next):
    request_id = request.headers.get("X-Request-ID", str(uuid4()))
    start = time.time()
    response = await call_next(request)
    duration = round((time.time() - start) * 1000, 2)
    logger.info(f"[{request_id}] {request.method} {request.url.path} {response.status_code} {duration}ms")
    response.headers["X-Request-ID"] = request_id
    return response

app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(dashboard.router, prefix="/api/v1/dashboard", tags=["dashboard"])
app.include_router(alarms.router, prefix="/api/v1", tags=["alarms"])
# WebSocket
app.include_router(ws_alarms.router)
```

### 3-2. `app/core/config.py`

```python
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env.dev", env_file_encoding="utf-8")

    DATABASE_URL:  str
    MONGODB_URL:   str
    REDIS_URL:     str

    JWT_SECRET:    str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES:  int = 60
    REFRESH_TOKEN_EXPIRE_DAYS:    int = 7

    CORS_ORIGINS: list[str] = ["http://localhost:3000"]

settings = Settings()
```

### 3-3. `app/core/security.py`

```python
from datetime import datetime, timedelta, timezone
from jose import JWTError, jwt
from passlib.context import CryptContext

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)

def create_access_token(sub: str, roles: list[str]) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    return jwt.encode({"sub": sub, "roles": roles, "exp": expire, "type": "access"}, settings.JWT_SECRET, settings.JWT_ALGORITHM)

def create_refresh_token(sub: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    return jwt.encode({"sub": sub, "exp": expire, "type": "refresh"}, settings.JWT_SECRET, settings.JWT_ALGORITHM)

def decode_token(token: str) -> dict:
    return jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
```

### 3-4. `app/core/deps.py`

```python
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

bearer = HTTPBearer()

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(bearer)) -> dict:
    try:
        payload = decode_token(credentials.credentials)
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        # Redis 블랙리스트 확인
        if await redis_client.get(f"blacklist:{credentials.credentials}"):
            raise HTTPException(status_code=401, detail="Token revoked")
        return payload
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

def require_roles(roles: list[str]):
    async def checker(user = Depends(get_current_user)):
        if not any(r in user.get("roles", []) for r in roles):
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user
    return checker
```

---

## 4. 인증 API 명세

### 4-1. `app/routers/auth.py`

```python
@router.post("/login")
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)):
    """
    요청: { employee_no: str, password: str }
    응답: { access_token, refresh_token, token_type, expires_in, user: UserBrief }
    에러: 401 UNAUTHORIZED | 423 LOCKED (5회 실패)
    """

@router.post("/refresh")
async def refresh(body: RefreshRequest):
    """Refresh Rotation — 새 access + refresh 동시 발급"""

@router.post("/logout", status_code=204)
async def logout(user = Depends(get_current_user)):
    """Redis 블랙리스트 등록 — TTL = 토큰 남은 유효시간"""
```

---

## 5. M1 대시보드 API

### 5-1. `app/routers/dashboard.py`

```python
@router.get("/summary")
async def get_summary(
    period: Literal["today", "week", "month"] = "today",
    process_id: str | None = None,
    line_id: str | None = None,
    user = Depends(get_current_user),
):
    """
    캐시 키: mes:m1:summary:{period}:{process_id}:{line_id}
    TTL: 30초
    응답: SingleResponse[DashboardSummary]
    """
    cache_key = f"mes:m1:summary:{period}:{process_id}:{line_id}"
    cached = await redis_client.get(cache_key)
    if cached:
        return json.loads(cached)
    data = await dashboard_service.get_summary(period, process_id, line_id)
    await redis_client.setex(cache_key, 30, json.dumps(data))
    return single_response(data)

@router.get("/production")     # 공정별 생산량 차트
@router.get("/equipment")      # 설비 현황 그리드 (8대)
@router.get("/quality")        # 불량률 트렌드 + 임계치
@router.get("/shipment")       # 출하 예정 목록
```

### 5-2. `app/schemas/dashboard.py`

```python
from enum import Enum
from pydantic import BaseModel
from datetime import datetime

class CardStatus(str, Enum):
    normal   = "normal"
    warning  = "warning"
    critical = "critical"

class ProductionCard(BaseModel):
    value: int; unit: str = "건"; progress: int
    status: CardStatus; trend: str; target: int; label: str = "생산현황"

class QualityCard(BaseModel):
    value: str; unit: str = "%"; status: CardStatus
    trend: str; top_defect: str; label: str = "불량률"

class EquipmentCard(BaseModel):
    value: str; unit: str = "%"; status: CardStatus
    alarms: int; total: int; running: int; label: str = "설비가동률"

class ShipmentCard(BaseModel):
    value: int; unit: str = "건"; delayed: int
    ontime: int; progress: int; status: CardStatus; label: str = "출하현황"

class DashboardSummary(BaseModel):
    production: ProductionCard
    quality:    QualityCard
    equipment:  EquipmentCard
    shipment:   ShipmentCard
    as_of:      datetime
```

---

## 6. 공통 응답 스키마 — `app/schemas/common.py`

```python
from typing import Generic, TypeVar
from pydantic import BaseModel
from datetime import datetime
import uuid

T = TypeVar("T")

class MetaInfo(BaseModel):
    timestamp:  datetime
    request_id: str
    cached_at:  datetime | None = None

class SingleResponse(BaseModel, Generic[T]):
    data: T
    meta: MetaInfo

class Pagination(BaseModel):
    page: int; limit: int; total: int; total_pages: int

class ListResponse(BaseModel, Generic[T]):
    data: list[T]
    pagination: Pagination
    meta: MetaInfo

class FieldError(BaseModel):
    field: str; code: str; message: str

class ErrorDetail(BaseModel):
    code: str; message: str
    details: list[FieldError] | None = None

class ErrorResponse(BaseModel):
    error: ErrorDetail
    meta: MetaInfo

def single_response(data: T, cached_at: datetime | None = None) -> dict:
    return {
        "data": data,
        "meta": {"timestamp": datetime.utcnow(), "request_id": str(uuid.uuid4()), "cached_at": cached_at}
    }
```

---

## 7. WebSocket — 알람 스트리밍

### 7-1. `app/ws/manager.py`

```python
class ConnectionManager:
    def __init__(self):
        self.active: list[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket):
        self.active.remove(ws)

    async def broadcast(self, message: dict):
        dead = []
        for ws in self.active:
            try:
                await ws.send_json(message)
            except:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

manager = ConnectionManager()
```

### 7-2. `app/ws/alarms.py`

```python
@router.websocket("/ws/alarms")
async def ws_alarms(websocket: WebSocket, token: str = Query(...)):
    try:
        payload = decode_token(token)   # JWT 쿼리 파라미터 검증
    except JWTError:
        await websocket.close(code=4401)
        return

    await manager.connect(websocket)
    try:
        while True:
            # 하트비트 30초
            await asyncio.sleep(30)
            await websocket.send_json({"type": "ping", "server_time": datetime.utcnow().isoformat()})
    except WebSocketDisconnect:
        manager.disconnect(websocket)
```

### 7-3. Frontend `hooks/use-websocket.ts` (Phase 6에서 이연)

```ts
// src/hooks/use-websocket.ts
'use client'
import { useEffect, useRef, useCallback } from 'react'
import { useAuthStore } from '@/stores/auth.store'

interface Options<T> { url: string; onMessage: (e: T) => void; enabled?: boolean }

export function useWebSocket<T>({ url, onMessage, enabled = true }: Options<T>) {
  const token = useAuthStore(s => s.accessToken)
  const wsRef  = useRef<WebSocket | null>(null)
  const handler = useRef(onMessage)
  handler.current = onMessage

  const connect = useCallback(() => {
    if (!token) return
    const ws = new WebSocket(`${url}?token=${token}`)
    wsRef.current = ws
    ws.onmessage = (e) => { try { handler.current(JSON.parse(e.data)) } catch {} }
    ws.onclose   = (e) => { if (e.code !== 1000 && enabled) setTimeout(connect, 3_000) }
    return ws
  }, [url, token, enabled])

  useEffect(() => {
    if (!enabled) return
    const ws = connect()
    return () => ws?.close(1000)
  }, [connect, enabled])
}
```

---

## 8. PostgreSQL 초기 스키마 (Alembic 001)

```sql
-- 사용자/역할
CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) UNIQUE NOT NULL,   -- system_admin, production_manager 등
    name VARCHAR(100) NOT NULL,
    permissions JSONB DEFAULT '{}'
);

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_no VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(50) NOT NULL,
    hashed_password VARCHAR(255) NOT NULL,
    role_id UUID REFERENCES roles(id),
    status VARCHAR(20) DEFAULT 'active',   -- active | inactive | locked
    login_failures INT DEFAULT 0,
    locked_until TIMESTAMPTZ,
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 알람
CREATE TABLE alarms (
    id BIGSERIAL PRIMARY KEY,
    level VARCHAR(20) NOT NULL,          -- critical | warning
    module VARCHAR(10) NOT NULL,         -- M1~M10
    equipment_name VARCHAR(100),
    lot_no VARCHAR(50),
    message TEXT NOT NULL,
    acked BOOLEAN DEFAULT FALSE,
    acked_by UUID REFERENCES users(id),
    acked_at TIMESTAMPTZ,
    occurred_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_alarms_acked ON alarms (acked) WHERE acked = FALSE;

-- 대시보드 설정 (임계치)
CREATE TABLE dashboard_thresholds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    metric_name VARCHAR(50) UNIQUE NOT NULL,
    warning_value NUMERIC,
    critical_value NUMERIC,
    unit VARCHAR(20),
    updated_by UUID REFERENCES users(id),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 기본 임계치 초기 데이터
INSERT INTO dashboard_thresholds (metric_name, warning_value, critical_value, unit) VALUES
    ('defect_rate', 2.5, 3.0, '%'),
    ('equipment_uptime', 80.0, 70.0, '%'),
    ('shipment_delay', 1, 3, '건');
```

---

## 9. 초기 시드 데이터 — `seed/initial_data.py`

```python
INITIAL_ROLES = [
    {"code": "system_admin",       "name": "시스템관리자"},
    {"code": "production_manager", "name": "생산관리자"},
    {"code": "sales",              "name": "영업담당"},
    {"code": "shop_floor",         "name": "현장작업자"},
]

INITIAL_USERS = [
    {"employee_no": "EMP001", "name": "관리자", "password": "Admin1234!", "role": "system_admin"},
    {"employee_no": "EMP002", "name": "김생산", "password": "Admin1234!", "role": "production_manager"},
]
```

---

## 10. Frontend MSW → 실 API 전환

### 10-1. 환경변수 기반 토글

```bash
# frontend/.env.development (MSW 사용 — 기본)
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_USE_MSW=true

# frontend/.env.local (실 서버 연결 시)
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_USE_MSW=false
```

### 10-2. `app/msw-init.tsx` 수정

```tsx
export function MSWInit() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_USE_MSW !== 'true') return
    import('../mocks/browser').then(({ worker }) => {
      worker.start({ onUnhandledRequest: 'bypass' })
    })
  }, [])
  return null
}
```

### 10-3. `lib/api/endpoints/auth.ts` 분리

```ts
// 현재: login/page.tsx에서 직접 apiClient.post('/auth/login')
// 목표: lib/api/endpoints/auth.ts로 이동
export const authApi = {
  login:   (body: { employee_no: string; password: string }) =>
    apiClient.post<{ data: LoginResponse }>('/auth/login', body),
  refresh: (refreshToken: string) =>
    apiClient.post('/auth/refresh', { refresh_token: refreshToken }),
  logout:  () => apiClient.post('/auth/logout'),
}
```

---

## 11. Zero Script QA 계획

Docker 로그 기반 검증 (실 서버 기동 후):

```bash
# 전체 스택 기동
docker-compose -f docker-compose.dev.yml up -d

# API 로그 모니터링
docker-compose logs -f api

# 검증 시나리오 (브라우저 또는 curl)
curl -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"employee_no":"EMP001","password":"Admin1234!"}'
# → 로그: [req-id] POST /api/v1/auth/login 200 45ms

curl -H "Authorization: Bearer {token}" \
  http://localhost:8000/api/v1/dashboard/summary
# → 로그: [req-id] GET /api/v1/dashboard/summary 200 12ms (Cache: MISS)
# → 재요청: 200 2ms (Cache: HIT)
```

---

## 12. 구현 순서 체크리스트 (Do Phase)

```
[ ] Step 1: backend/ 프로젝트 초기화 (pyproject.toml, uv)
[ ] Step 2: docker-compose.dev.yml 작성
[ ] Step 3: app/core/ — config, security, redis, deps
[ ] Step 4: app/schemas/common.py — 공통 응답 모델
[ ] Step 5: Alembic 설정 + 001_initial_schema.py 마이그레이션
[ ] Step 6: seed/initial_data.py — 역할·사용자 초기 데이터
[ ] Step 7: app/routers/auth.py — login/refresh/logout
[ ] Step 8: app/schemas/dashboard.py + routers/dashboard.py
[ ] Step 9: app/ws/ — ConnectionManager + /ws/alarms
[ ] Step 10: app/routers/ 나머지 모듈 (기본 CRUD Stub)
[ ] Step 11: Frontend — use-websocket.ts 구현
[ ] Step 12: Frontend — lib/api/endpoints/auth.ts 분리
[ ] Step 13: Frontend — .env.local NEXT_PUBLIC_USE_MSW=false
[ ] Step 14: E2E 검증 (로그인 → 대시보드 → 실시간 알람)
[ ] Step 15: Zero Script QA — Docker 로그 기반 검증
```

---

## 13. 완료 기준 (Gap Analysis 기준)

| 항목 | 기준 |
|------|------|
| Docker | `docker-compose up -d` 전체 스택 기동 |
| 인증 | `POST /auth/login` → 실 JWT 반환 |
| 대시보드 | `GET /dashboard/summary` → 실 DB 데이터 |
| Redis | 동일 요청 2회: 1회 MISS → 2회 HIT |
| WebSocket | 브라우저 알람 실시간 수신 |
| E2E | `/login` → JWT → `/dashboard` 렌더링 |
| Frontend | TypeScript 에러 0건 |
| Backend | `pytest` 기본 통과 |
