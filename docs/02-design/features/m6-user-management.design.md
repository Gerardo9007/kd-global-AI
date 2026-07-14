# Design: m6-user-management
> KD Global Tec MES — M6 사용자/시스템관리 완전 구현
> 작성일: 2026-06-07 | 레벨: Dynamic
> 기반 Plan: docs/01-plan/features/m6-user-management.plan.md

---

## 1. 구현 체크리스트 (15단계)

- [ ] Step 1: DB 마이그레이션 — users 테이블 컬럼 추가
- [ ] Step 2: DB 마이그레이션 — system_settings, notification_settings 테이블
- [ ] Step 3: Backend Pydantic 스키마 (users, roles, settings)
- [ ] Step 4: Backend `/api/v1/users` CRUD 라우터
- [ ] Step 5: Backend `/api/v1/roles` + `/api/v1/roles/permissions` 라우터
- [ ] Step 6: Backend `/api/v1/audit-logs` 라우터 (MongoDB)
- [ ] Step 7: Backend `/api/v1/notifications/settings` + `/api/v1/system/settings` 라우터
- [ ] Step 8: Frontend `RolePermissionMatrix` 컴포넌트
- [ ] Step 9: Frontend `UserActionMenu` 컴포넌트
- [ ] Step 10: Frontend `SecurityEventBadge` 컴포넌트
- [ ] Step 11: Frontend `/admin` 페이지 — 탭 레이아웃 + UserActionMenu 연결
- [ ] Step 12: Frontend `/admin/logs` 페이지 — 실 UI 구현
- [ ] Step 13: Frontend `/admin/notifications` 페이지 — 실 UI 구현
- [ ] Step 14: Frontend `/admin/settings` 페이지 — 신규 라우트
- [ ] Step 15: MSW 핸들러 + Mock 데이터 업데이트

---

## 2. 완료 기준

| 항목 | 기준 |
|------|------|
| RolePermissionMatrix | 5역할 × 10모듈 체크박스 렌더링, 저장 시 Role.permissions JSON 갱신 |
| UserActionMenu | 수정/비밀번호초기화/잠금 3개 동작 (MESModal 연동) |
| /admin/settings | 페이지 접근 가능, 설정 저장 시 system_settings 테이블 갱신 |
| /admin/logs | SecurityEventBadge 색상 강조, 이벤트타입 필터 동작 |
| /admin/notifications | 채널 ON/OFF 토글 저장, 임계값 폼 저장 |
| Gap Analysis | Match Rate ≥ 90% |

---

## 3. 파일 구조

```
backend/
├── alembic/versions/
│   └── 004_m6_user_management.py          # DB 마이그레이션
├── app/
│   ├── schemas/
│   │   └── admin.py                        # Pydantic 스키마
│   └── routers/
│       └── admin.py                        # M6 전체 라우터

frontend/src/
├── app/(dashboard)/admin/
│   ├── page.tsx                            # 보완: 탭 + UserActionMenu
│   ├── logs/page.tsx                       # 보완: SecurityEventBadge
│   ├── notifications/page.tsx              # 보완: 채널 설정 UI
│   └── settings/page.tsx                  # 신규
├── components/mes/admin/
│   ├── RolePermissionMatrix.tsx            # 신규
│   ├── UserActionMenu.tsx                  # 신규
│   ├── SecurityEventBadge.tsx              # 신규
│   └── NotificationChannelCard.tsx         # 신규
└── mocks/
    ├── data/admin.json                     # 확장
    └── handlers/admin.ts                   # MSW 핸들러 신규
```

---

## 4. DB 설계

### Step 1: users 테이블 컬럼 추가
```python
# alembic/versions/004_m6_user_management.py
def upgrade():
    op.add_column('users', sa.Column('department', sa.String(100), nullable=True))
    op.add_column('users', sa.Column('email', sa.String(200), nullable=True))
    op.add_column('users', sa.Column('is_force_change_password', sa.Boolean(), server_default='true'))
    # login_failures, locked_until 이미 존재 (user.py 확인됨)
```

### Step 2: system_settings, notification_settings 테이블
```python
def upgrade():
    op.create_table('system_settings',
        sa.Column('key', sa.String(100), primary_key=True),
        sa.Column('value', sa.Text(), nullable=False),
        sa.Column('description', sa.String(255), nullable=True),
        sa.Column('updated_at', sa.TIMESTAMP(timezone=True), server_default=sa.text('NOW()')),
        sa.Column('updated_by', postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_table('notification_settings',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('module_key', sa.String(50), nullable=False),
        sa.Column('threshold_key', sa.String(100), nullable=False),
        sa.Column('threshold_value', sa.Float(), nullable=True),
        sa.Column('email_enabled', sa.Boolean(), server_default='true'),
        sa.Column('sms_enabled', sa.Boolean(), server_default='false'),
        sa.Column('popup_enabled', sa.Boolean(), server_default='true'),
        sa.Column('recipients', postgresql.JSONB(), server_default="'[]'"),
        sa.UniqueConstraint('module_key', 'threshold_key'),
    )
    # Role.permissions JSON 컬럼 이미 존재 (models/user.py 확인됨)
    # 구조: { "m1": {"create":false,"read":true,"update":false,"delete":false}, ... }
```

---

## 5. Backend 설계

### Step 3: `backend/app/schemas/admin.py`

```python
from pydantic import BaseModel, Field
from uuid import UUID
from datetime import datetime
from typing import Optional, Dict

# ── 사용자 ────────────────────────────────────────────────────────────────────
class UserCreate(BaseModel):
    employee_no: str = Field(..., min_length=3, max_length=20)
    name: str = Field(..., min_length=2, max_length=50)
    role_id: Optional[UUID] = None
    department: Optional[str] = None
    email: Optional[str] = None

class UserUpdate(BaseModel):
    name: Optional[str] = None
    role_id: Optional[UUID] = None
    department: Optional[str] = None
    email: Optional[str] = None
    status: Optional[str] = None

class UserOut(BaseModel):
    id: UUID
    employee_no: str
    name: str
    role_id: Optional[UUID]
    department: Optional[str]
    status: str
    login_failures: int
    locked_until: Optional[datetime]
    last_login: Optional[datetime]
    model_config = {"from_attributes": True}

# ── 역할/권한 ─────────────────────────────────────────────────────────────────
MODULE_KEYS = ["m1","m2","m3","m4","m5","m6","m7","m8","m9","m10"]

class ModulePermission(BaseModel):
    create: bool = False
    read: bool = True
    update: bool = False
    delete: bool = False

class RolePermissionsUpdate(BaseModel):
    permissions: Dict[str, ModulePermission]  # key: MODULE_KEYS

class RoleOut(BaseModel):
    id: UUID
    code: str
    name: str
    permissions: Dict[str, ModulePermission]
    model_config = {"from_attributes": True}

# ── 감사 로그 ─────────────────────────────────────────────────────────────────
class AuditLogOut(BaseModel):
    id: str
    event_type: str  # LOGIN_SUCCESS|LOGIN_FAIL|PERMISSION_DENIED|DATA_CHANGE|SYSTEM_CHANGE
    user_id: Optional[str]
    user_name: Optional[str]
    ip: Optional[str]
    description: str
    severity: str  # info|warning|error
    timestamp: datetime

# ── 시스템 설정 ───────────────────────────────────────────────────────────────
class SystemSettingUpdate(BaseModel):
    value: str

class NotificationSettingUpdate(BaseModel):
    threshold_value: Optional[float] = None
    email_enabled: bool = True
    sms_enabled: bool = False
    popup_enabled: bool = True
    recipients: list[str] = []
```

### Step 4: `backend/app/routers/admin.py` — Users CRUD

```python
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.deps import get_db, require_roles
from app.models.user import User, Role
from app.schemas.admin import UserCreate, UserUpdate, UserOut
from app.core.security import hash_password, generate_temp_password
from app.schemas.common import list_response, single_response
import uuid

router = APIRouter(prefix="/users", tags=["admin-users"])

@router.get("")
async def list_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: str = Query(""),
    role_code: str = Query(""),
    db: AsyncSession = Depends(get_db),
    _=Depends(require_roles(["system_admin", "manager"]))
):
    # SELECT + 페이지네이션 + 검색 (employee_no, name LIKE)
    ...

@router.post("", status_code=201)
async def create_user(body: UserCreate, db=Depends(get_db), _=Depends(require_roles(["system_admin"]))):
    temp_pw = generate_temp_password()
    user = User(
        id=uuid.uuid4(),
        employee_no=body.employee_no,
        name=body.name,
        hashed_password=hash_password(temp_pw),
        role_id=body.role_id,
        department=body.department,
        email=body.email,
        is_force_change_password=True,
        status="active",
    )
    db.add(user)
    await db.commit()
    # temp_pw는 응답에 1회 반환 (이후 조회 불가)
    return single_response({"user": UserOut.model_validate(user), "temp_password": temp_pw})

@router.put("/{user_id}")
async def update_user(user_id: uuid.UUID, body: UserUpdate, db=Depends(get_db), _=Depends(require_roles(["system_admin"]))):
    ...

@router.delete("/{user_id}")
async def delete_user(user_id: uuid.UUID, db=Depends(get_db), _=Depends(require_roles(["system_admin"]))):
    # 소프트 삭제: status = "deleted"
    ...

@router.patch("/{user_id}/password")
async def reset_password(user_id: uuid.UUID, db=Depends(get_db), _=Depends(require_roles(["system_admin"]))):
    temp_pw = generate_temp_password()
    # hashed_password 업데이트, is_force_change_password=True
    ...

@router.patch("/{user_id}/lock")
async def toggle_lock(user_id: uuid.UUID, db=Depends(get_db), _=Depends(require_roles(["system_admin"]))):
    # status "active" ↔ "locked" 토글
    ...
```

### Step 5: Roles + Permissions

```python
# 별도 router prefix="/roles"
@router.get("")  # 전체 역할 목록
@router.get("/permissions")  # 전체 역할별 권한 매트릭스
@router.put("/{role_id}/permissions")  # 권한 매트릭스 수정 → Role.permissions JSON 갱신
    # Redis 캐시 무효화: await redis.delete(f"rbac:{user_id}") for all users with this role
```

### Step 6: Audit Logs (MongoDB)

```python
# prefix="/audit-logs"  — motor AsyncIOMotorClient 사용
@router.get("")
async def list_audit_logs(
    event_type: str = Query(""),   # 필터
    user_id: str = Query(""),
    start_date: str = Query(""),
    end_date: str = Query(""),
    page: int = Query(1),
    page_size: int = Query(50),
):
    # db["audit_logs"].find({...}).sort("timestamp", -1).skip().limit()
    # severity 매핑: LOGIN_FAIL → warning, PERMISSION_DENIED → error, 나머지 → info
```

### Step 7: Notification + System Settings

```python
# prefix="/notifications/settings"
@router.get("")    # notification_settings 전체 조회
@router.put("/{id}")  # 개별 설정 수정

# prefix="/system/settings"
@router.get("")    # system_settings 전체 조회 (key-value 목록)
@router.put("/{key}")  # 개별 설정 수정 → audit_logs에 SYSTEM_CHANGE 기록
```

---

## 6. Frontend 컴포넌트 설계

### Step 8: `RolePermissionMatrix.tsx`

```tsx
// components/mes/admin/RolePermissionMatrix.tsx
'use client'
// Props: roles: RoleOut[], onSave: (roleId, permissions) => void
//
// 레이아웃:
//   header row: [모듈 \ 역할] | system_admin | manager | quality_mgr | operator | executive
//   body rows:  M1~M10 × C/R/U/D 체크박스 (4개씩)
//
// 역할 컬럼 너비: min-w-[120px]
// 체크박스: <Checkbox> from @/components/ui/checkbox
// 저장 버튼: 역할별 개별 저장 (해당 열 우측 상단 "저장" 버튼)
// 로딩 상태: Skeleton 컴포넌트 활용
```

### Step 9: `UserActionMenu.tsx`

```tsx
// components/mes/admin/UserActionMenu.tsx
'use client'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { MoreHorizontal } from 'lucide-react'

// Props: userId, userName, status, onEdit, onResetPassword, onToggleLock, onDelete
// 
// 드롭다운 항목:
//   수정 (Pencil 아이콘)
//   비밀번호 초기화 (Key 아이콘) → MESModal 확인 다이얼로그
//   잠금/잠금해제 (Lock/Unlock 아이콘) → status 기반 라벨 토글
//   ─── 구분선 ───
//   삭제 (Trash2, 빨간색 텍스트) → MESModal 확인 다이얼로그
```

### Step 10: `SecurityEventBadge.tsx`

```tsx
// components/mes/admin/SecurityEventBadge.tsx
// Props: eventType: string
//
// 매핑:
//   PERMISSION_DENIED → bg-red-100 text-red-700 border-red-200 "권한거부"
//   LOGIN_FAIL        → bg-orange-100 text-orange-700 border-orange-200 "로그인실패"
//   LOGIN_SUCCESS     → bg-green-100 text-green-700 border-green-200 "로그인성공"
//   DATA_CHANGE       → bg-blue-100 text-blue-700 border-blue-200 "데이터변경"
//   SYSTEM_CHANGE     → bg-purple-100 text-purple-700 border-purple-200 "시스템변경"
//   default           → bg-gray-100 text-gray-600 "기타"
```

---

## 7. Frontend 페이지 설계

### Step 11: `/admin/page.tsx` — 보완

```tsx
'use client'
// 변경 사항:
// 1. 탭 추가: <SegmentControl options={['사용자 목록', '권한 매트릭스']} />
// 2. DataTable COLUMNS에 액션 열 추가:
//    { key: 'action', header: '', width: '40px',
//      render: (_, row) => <UserActionMenu userId={row.id} ... /> }
// 3. "사용자 추가" 버튼 → MESModal 열기 (UserCreate 폼)
// 4. 탭 === '권한 매트릭스' 일 때 <RolePermissionMatrix> 렌더링
```

### Step 12: `/admin/logs/page.tsx` — 보완

```tsx
'use client'
// 레이아웃:
//   <PageHeader title="감사 로그" subtitle="시스템 접근 및 변경 이력" />
//   <FilterBar> — 이벤트 타입 셀렉트 + 기간 DateRange + 사용자 검색
//   <DataTable>
//     columns: 시각 | 이벤트 | 사용자 | IP | 설명
//     render eventType: <SecurityEventBadge eventType={v} />
//     행 배경: severity==="error" → "bg-red-50"
//              severity==="warning" → "bg-orange-50"
```

### Step 13: `/admin/notifications/page.tsx` — 보완

```tsx
'use client'
// 레이아웃:
//   <PageHeader title="알림 설정" />
//   채널 토글 카드 3개 (화면팝업 / 이메일 / SMS) — 수평 배치
//   모듈별 임계값 설정 테이블:
//     columns: 모듈 | 알림 조건 | 임계값 | 수신자 | 저장
//   <AlertBanner> 저장 성공 시 표시
```

### Step 14: `/admin/settings/page.tsx` — 신규

```tsx
'use client'
// 레이아웃:
//   <PageHeader title="시스템 설정" subtitle="운영 환경 파라미터 관리" />
//   <form> 섹션별 카드:
//     [인증 설정]
//       - Access Token TTL (분): input[type=number]
//       - Refresh Token TTL (일): input[type=number]
//       - 로그인 실패 잠금 횟수: input[type=number]
//     [데이터 관리]  
//       - 감사 로그 보존 기간 (일): input[type=number]
//       - 자동 백업 주기: select (매일/매주/매월)
//     [UI 설정]
//       - 기본 언어: select (한국어/English)
//       - 날짜 형식: select (YYYY-MM-DD/DD/MM/YYYY)
//   저장 버튼 → PUT /api/v1/system/settings/{key} 순차 호출
```

---

## 8. Mock 데이터 설계

### Step 15: `mocks/data/admin.json` 확장

```json
{
  "users": [
    { "id": "usr-001", "employeeNo": "EMP001", "name": "김관리자", "role": "system_admin",
      "department": "IT팀", "status": "active", "loginFailures": 0, "lastLogin": "2026-06-07T09:00:00Z" },
    { "id": "usr-002", "employeeNo": "EMP002", "name": "이생산", "role": "manager",
      "department": "생산팀", "status": "active", "loginFailures": 0, "lastLogin": "2026-06-07T08:30:00Z" },
    { "id": "usr-003", "employeeNo": "EMP003", "name": "박작업자", "role": "operator",
      "department": "현장팀", "status": "locked", "loginFailures": 5, "lastLogin": "2026-06-06T14:00:00Z" }
  ],
  "roles": [
    { "id": "role-001", "code": "system_admin", "name": "시스템관리자",
      "permissions": { "m1":{"create":true,"read":true,"update":true,"delete":true}, "m6":{"create":true,"read":true,"update":true,"delete":true} } },
    { "id": "role-002", "code": "manager", "name": "생산관리자",
      "permissions": { "m1":{"create":false,"read":true,"update":true,"delete":false} } },
    { "id": "role-003", "code": "operator", "name": "현장작업자",
      "permissions": { "m1":{"create":false,"read":true,"update":false,"delete":false} } }
  ],
  "auditLogs": [
    { "id": "log-001", "eventType": "PERMISSION_DENIED", "userName": "박작업자",
      "ip": "192.168.1.101", "description": "/admin 접근 권한 없음", "severity": "error",
      "timestamp": "2026-06-07T08:55:00Z" },
    { "id": "log-002", "eventType": "LOGIN_FAIL", "userName": "박작업자",
      "ip": "192.168.1.101", "description": "비밀번호 5회 오류 → 계정 잠금", "severity": "warning",
      "timestamp": "2026-06-06T14:02:00Z" },
    { "id": "log-003", "eventType": "LOGIN_SUCCESS", "userName": "김관리자",
      "ip": "192.168.1.10", "description": "로그인 성공", "severity": "info",
      "timestamp": "2026-06-07T09:00:00Z" }
  ],
  "systemSettings": [
    { "key": "ACCESS_TOKEN_TTL_MINUTES", "value": "30", "description": "Access Token 만료 시간(분)" },
    { "key": "REFRESH_TOKEN_TTL_DAYS", "value": "7", "description": "Refresh Token 만료 시간(일)" },
    { "key": "LOGIN_FAIL_LOCK_COUNT", "value": "5", "description": "로그인 실패 잠금 횟수" },
    { "key": "AUDIT_LOG_RETENTION_DAYS", "value": "90", "description": "감사 로그 보존 기간(일)" }
  ]
}
```

### MSW 핸들러: `mocks/handlers/admin.ts`

```typescript
// GET  /api/v1/users            → users 목록
// POST /api/v1/users            → 201 + temp_password
// PUT  /api/v1/users/:id        → 200
// DELETE /api/v1/users/:id      → 200
// PATCH /api/v1/users/:id/password → 200 + temp_password
// PATCH /api/v1/users/:id/lock     → 200 + toggled status
// GET  /api/v1/roles               → roles 목록
// GET  /api/v1/roles/permissions   → roles 전체 권한
// PUT  /api/v1/roles/:id/permissions → 200
// GET  /api/v1/audit-logs          → auditLogs 목록
// GET  /api/v1/notifications/settings → 빈 배열
// PUT  /api/v1/notifications/settings/:id → 200
// GET  /api/v1/system/settings     → systemSettings
// PUT  /api/v1/system/settings/:key → 200
```

---

## 9. 구현 참고사항

- `Role.permissions` JSON 컬럼 이미 존재 (`backend/app/models/user.py` L15) — 별도 테이블 불필요
- `User.login_failures`, `locked_until` 이미 존재 — 마이그레이션 불필요
- `generate_temp_password()` 함수를 `app/core/security.py`에 추가 (8자 영숫자 랜덤)
- MongoDB audit_logs는 `app/core/database.py`의 motor 클라이언트 재사용
- `DropdownMenu` shadcn/ui 컴포넌트 확인 후 사용 (없으면 import 추가)
- `Checkbox` shadcn/ui 컴포넌트 확인 후 사용
