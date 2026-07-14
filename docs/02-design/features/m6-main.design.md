# Design: m6-main (사용자/시스템관리)
> KD Global Tec MES — M6 사용자/시스템관리 구현 설계
> 작성일: 2026-06-07 | Plan 기반 | FAIL 30점 → PASS 90점 목표

---

## 구현 체크리스트 (15 Steps)

- [ ] Step 1: DB 마이그레이션 — alembic/versions/009_m6_admin.py
- [ ] Step 2: ORM 모델 — backend/app/models/user.py(확장) + role.py + system_setting.py
- [ ] Step 3: Pydantic 스키마 — backend/app/schemas/user.py + role.py + admin.py
- [ ] Step 4: 백엔드 라우터 — routers/users.py + roles.py + audit_logs.py + notifications.py + system_settings.py (14 EP)
- [ ] Step 5: main.py에 users / roles / audit_logs / notifications / system_settings 라우터 등록
- [ ] Step 6: MSW Mock 데이터 — mocks/data/admin.json (확장)
- [ ] Step 7: MSW 핸들러 — mocks/handlers/admin.ts (14 핸들러)
- [ ] Step 8: 서비스 레이어 — lib/api/endpoints/admin.ts
- [ ] Step 9: RolePermissionMatrix 컴포넌트
- [ ] Step 10: UserActionMenu 컴포넌트
- [ ] Step 11: SecurityEventBadge 컴포넌트
- [ ] Step 12: NotificationChannelCard 컴포넌트
- [ ] Step 13: SystemSettingsForm 컴포넌트
- [ ] Step 14: 4개 페이지 구현 (/admin, /admin/logs, /admin/notifications, /admin/settings)
- [ ] Step 15: MSW browser.ts에 adminHandlers 등록

---

## 파일 구조

```
backend/
  alembic/versions/009_m6_admin.py              # Step 1
  app/
    models/
      user.py          (기존 확장)               # Step 2
      role.py                                    # Step 2
      system_setting.py                          # Step 2
    schemas/
      user.py                                    # Step 3
      role.py                                    # Step 3
      admin.py         (알림·설정)               # Step 3
    routers/
      users.py                                   # Step 4 (7 EP)
      roles.py                                   # Step 4 (4 EP)
      audit_logs.py                              # Step 4 (1 EP)
      notifications.py                           # Step 4 (2 EP)
      system_settings.py                         # Step 4 (2 EP)  
    main.py                                      # Step 5 (수정)

frontend/src/
  mocks/
    data/admin.json                              # Step 6 (확장)
    handlers/admin.ts                            # Step 7 (신규)
    browser.ts                                   # Step 15 (수정)
  lib/api/endpoints/admin.ts                    # Step 8
  components/mes/admin/
    RolePermissionMatrix.tsx                     # Step 9
    UserActionMenu.tsx                           # Step 10
    SecurityEventBadge.tsx                       # Step 11
    NotificationChannelCard.tsx                  # Step 12
    SystemSettingsForm.tsx                       # Step 13
  app/(dashboard)/admin/
    page.tsx             (보완)                  # Step 14
    logs/page.tsx        (보완)                  # Step 14
    notifications/page.tsx (보완)                # Step 14
    settings/page.tsx    (신규 라우트)            # Step 14
```

---

## Step 1: DB 마이그레이션 (009_m6_admin.py)

```python
# users 테이블 — 기존 컬럼에 추가
Column("department",         String(100), nullable=True)
Column("is_locked",          Boolean,     default=False)
Column("failed_login_count", Integer,     default=0)
Column("locked_at",          TIMESTAMP(timezone=True), nullable=True)
Column("must_change_password", Boolean,   default=False)   # 최초 로그인 강제 변경 (R-M6-3)

# roles 테이블
Column("id",          UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("role_key",    String(30), unique=True, nullable=False)
# system_admin / manager / quality_mgr / operator / executive
Column("name",        String(100), nullable=False)
Column("description", Text,    nullable=True)
Column("is_system",   Boolean,  default=False)   # 시스템 기본 역할 — 삭제 불가

# role_permissions 테이블
Column("id",          UUID,    primary_key=True, server_default="gen_random_uuid()")
Column("role_id",     UUID, ForeignKey("roles.id"), nullable=False)
Column("module_key",  String(30), nullable=False)
# m1_dashboard / m2_inventory / m3_quotation / m4_shipment / m5_process
# m6_admin / m7_master / m8_data / m9_ai_agent / m10_kpi
Column("can_read",    Boolean, default=False)
Column("can_write",   Boolean, default=False)
Column("can_approve", Boolean, default=False)
Column("can_delete",  Boolean, default=False)
# UNIQUE (role_id, module_key)

# notification_settings 테이블
Column("id",              UUID, primary_key=True, server_default="gen_random_uuid()")
Column("threshold_key",   String(100), unique=True, nullable=False)
# inventory_low / equipment_temp_high / defect_rate_high / shipment_delay 등
Column("threshold_value", Float,   nullable=True)
Column("channel_popup",   Boolean, default=True)
Column("channel_email",   Boolean, default=False)
Column("channel_sms",     Boolean, default=False)
Column("recipients_roles", JSONB,  default=[])    # 역할 key 배열
Column("recipients_users", JSONB,  default=[])    # user_id 배열
Column("is_enabled",      Boolean, default=True)
Column("updated_at",      TIMESTAMP(timezone=True), server_default="NOW()")

# system_settings 테이블 (key-value)
Column("key",         String(100), primary_key=True)
# JWT_ACCESS_TTL_MIN / BACKUP_CRON / UI_LANGUAGE / UI_TIMEZONE / UI_DATE_FORMAT
# LOG_RETENTION_DAYS / SESSION_TIMEOUT_MIN / MAX_LOGIN_ATTEMPTS
Column("value",       Text,    nullable=False)
Column("description", String(300), nullable=True)
Column("updated_by",  UUID, ForeignKey("users.id"), nullable=True)
Column("updated_at",  TIMESTAMP(timezone=True), server_default="NOW()")
```

**MongoDB 컬렉션: audit_logs**
```json
{
  "event_type": "LOGIN_FAIL",
  "user_id": "user-001",
  "username": "operator1",
  "ip": "192.168.1.100",
  "payload": { "reason": "잘못된 비밀번호" },
  "severity": "warning",
  "timestamp": "2026-06-07T08:30:00Z"
}
```

**시드 데이터**:
- roles 5개 (system_admin / manager / quality_mgr / operator / executive, is_system=true)
- role_permissions: 5역할 × 10모듈 = 50행 (역할별 권한 패턴 적용)
- users: system_admin 1명, manager 2명, operator 3명, executive 1명 (총 7명)
- system_settings 8개 키 (JWT_ACCESS_TTL_MIN=30 등 기본값)
- notification_settings 4개 (inventory_low / equipment_temp_high / defect_rate_high / shipment_delay)

---

## Step 2: ORM 모델

### models/user.py (기존 확장)

```python
class User(Base):
    __tablename__ = "users"
    # 기존 컬럼 유지
    id / username / email / hashed_password / role_id / is_active / created_at
    # 신규 추가
    department / is_locked / failed_login_count / locked_at / must_change_password
    role: Mapped["Role"] = relationship(back_populates="users")
```

### models/role.py

```python
class Role(Base):
    __tablename__ = "roles"
    id / role_key / name / description / is_system
    users:       Mapped[list["User"]]            = relationship(back_populates="role")
    permissions: Mapped[list["RolePermission"]]  = relationship(cascade="all, delete-orphan")

class RolePermission(Base):
    __tablename__ = "role_permissions"
    id / role_id / module_key
    can_read / can_write / can_approve / can_delete
    role: Mapped["Role"] = relationship(back_populates="permissions")
```

### models/system_setting.py

```python
class SystemSetting(Base):
    __tablename__ = "system_settings"
    key / value / description / updated_by / updated_at

class NotificationSetting(Base):
    __tablename__ = "notification_settings"
    id / threshold_key / threshold_value
    channel_popup / channel_email / channel_sms
    recipients_roles / recipients_users / is_enabled / updated_at
```

---

## Step 3: Pydantic 스키마

### schemas/user.py

```python
class UserCreate(BaseModel):
    username: str
    email: EmailStr
    role_id: str
    department: Optional[str] = None
    # 비밀번호는 서버에서 8자 랜덤 생성, must_change_password=True 자동 설정 (R-M6-3)

class UserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    role_id: Optional[str] = None
    department: Optional[str] = None
    is_active: Optional[bool] = None

class UserOut(BaseModel):
    id: str
    username: str
    email: str
    role_key: str
    role_name: str
    department: Optional[str]
    is_active: bool
    is_locked: bool
    failed_login_count: int
    must_change_password: bool
    created_at: str

class UserListOut(BaseModel):
    items: list[UserOut]
    total: int
    page: int
    page_size: int

class PasswordResetResponse(BaseModel):
    temp_password: str        # 임시 비밀번호 (1회 표시 후 폐기)
    must_change: bool = True
```

### schemas/role.py

```python
class PermissionMatrix(BaseModel):
    module_key: str
    can_read:   bool = False
    can_write:  bool = False
    can_approve: bool = False
    can_delete: bool = False

class RoleOut(BaseModel):
    id: str
    role_key: str
    name: str
    description: Optional[str]
    is_system: bool
    permissions: list[PermissionMatrix] = []

class PermissionMatrixUpdate(BaseModel):
    # 전체 매트릭스 PUT (5역할 × 10모듈 한번에 갱신)
    matrix: list[RolePermissionRow]

class RolePermissionRow(BaseModel):
    role_id: str
    module_key: str
    can_read:   bool
    can_write:  bool
    can_approve: bool
    can_delete: bool
```

### schemas/admin.py

```python
class AuditLogOut(BaseModel):
    id: str
    event_type: str     # LOGIN_SUCCESS / LOGIN_FAIL / PERMISSION_DENIED / DATA_CHANGE / SYSTEM_CHANGE
    username: Optional[str]
    ip: Optional[str]
    payload: dict
    severity: str       # info / warning / critical
    timestamp: str

class AuditLogListOut(BaseModel):
    items: list[AuditLogOut]
    total: int
    page: int
    page_size: int

class NotificationSettingOut(BaseModel):
    id: str
    threshold_key: str
    threshold_value: Optional[float]
    channel_popup: bool
    channel_email: bool
    channel_sms: bool
    recipients_roles: list[str]
    recipients_users: list[str]
    is_enabled: bool

class NotificationSettingUpdate(BaseModel):
    threshold_value: Optional[float] = None
    channel_popup: Optional[bool] = None
    channel_email: Optional[bool] = None
    channel_sms:   Optional[bool] = None
    recipients_roles: Optional[list[str]] = None
    recipients_users: Optional[list[str]] = None
    is_enabled: Optional[bool] = None

class SystemSettingOut(BaseModel):
    key: str
    value: str
    description: Optional[str]
    updated_at: str

class SystemSettingsUpdate(BaseModel):
    # 여러 설정 일괄 업데이트
    settings: list[SystemSettingKV]

class SystemSettingKV(BaseModel):
    key: str
    value: str
```

---

## Step 4: 백엔드 라우터

### routers/users.py (7 엔드포인트)

모든 엔드포인트: `require_role("system_admin")` 필수 (R-M6-17)

```
GET  /api/v1/users
  Query: page, page_size, search(username/email), role_key, is_active, is_locked
  Response: UserListOut
  Logic: stub.py의 GET /users 스텁 교체

POST /api/v1/users
  Body:  UserCreate
  Response: UserOut + temp_password (HTTP 201)
  Logic:
    1. username/email 중복 검증
    2. 임시 비밀번호 8자 랜덤 생성 (대소문자+숫자+특수문자)
    3. bcrypt 해시 저장
    4. must_change_password=True
    5. audit_log: DATA_CHANGE "사용자 생성"

GET  /api/v1/users/{id}
  Response: UserOut

PUT  /api/v1/users/{id}
  Body:  UserUpdate
  Response: UserOut
  Logic:
    - 역할 변경 시 Redis RBAC 캐시 즉시 무효화 (DEL "rbac:{id}") (R-M6-18)
    - audit_log: DATA_CHANGE "사용자 수정"

DELETE /api/v1/users/{id}
  Response: 204 No Content
  Logic: 소프트 삭제 (is_active=False)
         system_admin 마지막 1명 삭제 시 403 반환
         audit_log: DATA_CHANGE "사용자 비활성화"

PATCH /api/v1/users/{id}/password
  Response: PasswordResetResponse
  Logic:
    1. 8자 임시 비밀번호 생성 + bcrypt 해시
    2. must_change_password=True
    3. audit_log: SYSTEM_CHANGE "비밀번호 초기화"

PATCH /api/v1/users/{id}/lock
  Body:  { action: "lock" | "unlock" }
  Response: UserOut
  Logic:
    lock:   is_locked=True, locked_at=NOW()
    unlock: is_locked=False, locked_at=None, failed_login_count=0
    audit_log: SYSTEM_CHANGE "계정 잠금/해제"
```

### routers/roles.py (4 엔드포인트)

```
GET  /api/v1/roles
  Response: list[RoleOut] (permissions 포함)
  Logic: stub.py의 GET /roles 스텁 교체

POST /api/v1/roles
  Body:  { role_key, name, description }
  Response: RoleOut (HTTP 201)
  Logic: is_system=False 로 생성, 10개 모듈 권한 행 기본값(all False) 자동 생성

PUT  /api/v1/roles/{id}
  Body:  { name, description }
  Response: RoleOut
  Logic: is_system=True 역할 수정 불가 → 403

GET  /api/v1/roles/permissions
  Response: 전체 매트릭스 { roles: list[RoleOut] }

PUT  /api/v1/roles/permissions
  Body:  PermissionMatrixUpdate
  Response: 200 OK
  Logic:
    1. role_permissions 테이블 일괄 upsert
    2. 영향받는 모든 사용자 Redis RBAC 캐시 일괄 무효화 (R-M6-18)
    3. audit_log: SYSTEM_CHANGE "권한 매트릭스 변경"
```

### routers/audit_logs.py (1 엔드포인트)

```
GET  /api/v1/audit-logs
  Query: page, page_size, event_type, username, severity, date_from, date_to
  Response: AuditLogListOut
  Logic: MongoDB audit_logs 컬렉션 조회
         기본 정렬: timestamp DESC
         stub.py의 GET /audit-logs 스텁 교체
```

### routers/notifications.py (2 엔드포인트)

```
GET  /api/v1/notifications/settings
  Response: list[NotificationSettingOut]

PUT  /api/v1/notifications/settings/{threshold_key}
  Body:  NotificationSettingUpdate
  Response: NotificationSettingOut
  Logic: upsert + audit_log: SYSTEM_CHANGE "알림 설정 변경"
```

### routers/system_settings.py (2 엔드포인트)

```
GET  /api/v1/system/settings
  Response: list[SystemSettingOut]

PUT  /api/v1/system/settings
  Body:  SystemSettingsUpdate
  Response: list[SystemSettingOut]
  Logic:
    1. 각 key 유효성 검증 (허용 key 목록: JWT_ACCESS_TTL_MIN 등)
    2. system_settings 일괄 upsert
    3. audit_log: SYSTEM_CHANGE "시스템 설정 변경 {keys}"
    4. JWT_ACCESS_TTL_MIN 변경 시 Redis "jwt_ttl" 캐시 갱신
```

---

## Step 5: main.py 라우터 등록

```python
# backend/app/main.py 에 추가 (통합 단계에서 실제 수정)
from app.routers import users, roles, audit_logs, notifications, system_settings

app.include_router(users.router,           prefix="/api/v1/users",                  tags=["users"])
app.include_router(roles.router,           prefix="/api/v1/roles",                  tags=["roles"])
app.include_router(audit_logs.router,      prefix="/api/v1/audit-logs",             tags=["audit-logs"])
app.include_router(notifications.router,   prefix="/api/v1/notifications",          tags=["notifications"])
app.include_router(system_settings.router, prefix="/api/v1/system",                 tags=["system"])

# stub.py에서 제거:
# - GET /users      (stub)
# - GET /roles      (stub)
# - GET /audit-logs (stub)
```

---

## Step 6: MSW Mock 데이터 (mocks/data/admin.json)

```json
{
  "users": [
    { "id": "user-001", "username": "admin",     "email": "admin@kdglobal.com",    "role_key": "system_admin", "role_name": "시스템관리자", "department": "IT",   "is_active": true,  "is_locked": false, "failed_login_count": 0, "must_change_password": false, "created_at": "2026-01-01T00:00:00Z" },
    { "id": "user-002", "username": "manager1",  "email": "mgr1@kdglobal.com",     "role_key": "manager",      "role_name": "생산관리자",   "department": "생산", "is_active": true,  "is_locked": false, "failed_login_count": 0, "must_change_password": false, "created_at": "2026-01-15T00:00:00Z" },
    { "id": "user-003", "username": "manager2",  "email": "mgr2@kdglobal.com",     "role_key": "manager",      "role_name": "생산관리자",   "department": "품질", "is_active": true,  "is_locked": false, "failed_login_count": 1, "must_change_password": false, "created_at": "2026-02-01T00:00:00Z" },
    { "id": "user-004", "username": "operator1", "email": "op1@kdglobal.com",      "role_key": "operator",     "role_name": "현장작업자",   "department": "LINE-A","is_active": true, "is_locked": false, "failed_login_count": 0, "must_change_password": false, "created_at": "2026-03-01T00:00:00Z" },
    { "id": "user-005", "username": "operator2", "email": "op2@kdglobal.com",      "role_key": "operator",     "role_name": "현장작업자",   "department": "LINE-B","is_active": true, "is_locked": true,  "failed_login_count": 5, "must_change_password": false, "created_at": "2026-03-15T00:00:00Z" },
    { "id": "user-006", "username": "quality1",  "email": "qm1@kdglobal.com",      "role_key": "quality_mgr",  "role_name": "품질관리자",   "department": "품질", "is_active": true,  "is_locked": false, "failed_login_count": 0, "must_change_password": false, "created_at": "2026-04-01T00:00:00Z" },
    { "id": "user-007", "username": "exec1",     "email": "exec1@kdglobal.com",    "role_key": "executive",    "role_name": "경영진",       "department": "경영", "is_active": true,  "is_locked": false, "failed_login_count": 0, "must_change_password": false, "created_at": "2026-01-01T00:00:00Z" }
  ],
  "roles": [
    {
      "id": "role-001", "role_key": "system_admin", "name": "시스템관리자", "description": "전체 시스템 관리", "is_system": true,
      "permissions": [
        { "module_key": "m1_dashboard",  "can_read": true, "can_write": true,  "can_approve": true,  "can_delete": true  },
        { "module_key": "m2_inventory",  "can_read": true, "can_write": true,  "can_approve": true,  "can_delete": true  },
        { "module_key": "m3_quotation",  "can_read": true, "can_write": true,  "can_approve": true,  "can_delete": true  },
        { "module_key": "m4_shipment",   "can_read": true, "can_write": true,  "can_approve": true,  "can_delete": true  },
        { "module_key": "m5_process",    "can_read": true, "can_write": true,  "can_approve": true,  "can_delete": true  },
        { "module_key": "m6_admin",      "can_read": true, "can_write": true,  "can_approve": true,  "can_delete": true  },
        { "module_key": "m7_master",     "can_read": true, "can_write": true,  "can_approve": true,  "can_delete": true  },
        { "module_key": "m8_data",       "can_read": true, "can_write": true,  "can_approve": true,  "can_delete": true  },
        { "module_key": "m9_ai_agent",   "can_read": true, "can_write": true,  "can_approve": true,  "can_delete": true  },
        { "module_key": "m10_kpi",       "can_read": true, "can_write": true,  "can_approve": true,  "can_delete": true  }
      ]
    },
    {
      "id": "role-002", "role_key": "manager", "name": "생산관리자", "description": "생산 조회+승인", "is_system": true,
      "permissions": [
        { "module_key": "m1_dashboard",  "can_read": true, "can_write": false, "can_approve": true,  "can_delete": false },
        { "module_key": "m2_inventory",  "can_read": true, "can_write": true,  "can_approve": true,  "can_delete": false },
        { "module_key": "m3_quotation",  "can_read": true, "can_write": true,  "can_approve": true,  "can_delete": false },
        { "module_key": "m4_shipment",   "can_read": true, "can_write": true,  "can_approve": true,  "can_delete": false },
        { "module_key": "m5_process",    "can_read": true, "can_write": true,  "can_approve": true,  "can_delete": false },
        { "module_key": "m6_admin",      "can_read": false,"can_write": false, "can_approve": false, "can_delete": false },
        { "module_key": "m7_master",     "can_read": true, "can_write": true,  "can_approve": false, "can_delete": false },
        { "module_key": "m8_data",       "can_read": true, "can_write": false, "can_approve": false, "can_delete": false },
        { "module_key": "m9_ai_agent",   "can_read": true, "can_write": true,  "can_approve": false, "can_delete": false },
        { "module_key": "m10_kpi",       "can_read": true, "can_write": false, "can_approve": false, "can_delete": false }
      ]
    },
    {
      "id": "role-003", "role_key": "operator", "name": "현장작업자", "description": "POP 입력·조회", "is_system": true,
      "permissions": [
        { "module_key": "m1_dashboard",  "can_read": true, "can_write": false, "can_approve": false, "can_delete": false },
        { "module_key": "m2_inventory",  "can_read": true, "can_write": true,  "can_approve": false, "can_delete": false },
        { "module_key": "m3_quotation",  "can_read": true, "can_write": false, "can_approve": false, "can_delete": false },
        { "module_key": "m4_shipment",   "can_read": true, "can_write": false, "can_approve": false, "can_delete": false },
        { "module_key": "m5_process",    "can_read": true, "can_write": true,  "can_approve": false, "can_delete": false },
        { "module_key": "m6_admin",      "can_read": false,"can_write": false, "can_approve": false, "can_delete": false },
        { "module_key": "m7_master",     "can_read": true, "can_write": false, "can_approve": false, "can_delete": false },
        { "module_key": "m8_data",       "can_read": false,"can_write": false, "can_approve": false, "can_delete": false },
        { "module_key": "m9_ai_agent",   "can_read": true, "can_write": true,  "can_approve": false, "can_delete": false },
        { "module_key": "m10_kpi",       "can_read": true, "can_write": false, "can_approve": false, "can_delete": false }
      ]
    }
  ],
  "auditLogs": [
    { "id": "log-001", "event_type": "LOGIN_FAIL",        "username": "operator2",  "ip": "192.168.1.105", "payload": { "reason": "잘못된 비밀번호" },             "severity": "warning",  "timestamp": "2026-06-07T08:29:00Z" },
    { "id": "log-002", "event_type": "LOGIN_FAIL",        "username": "operator2",  "ip": "192.168.1.105", "payload": { "reason": "잘못된 비밀번호" },             "severity": "warning",  "timestamp": "2026-06-07T08:30:00Z" },
    { "id": "log-003", "event_type": "PERMISSION_DENIED", "username": "operator1",  "ip": "192.168.1.101", "payload": { "path": "/admin", "method": "GET" },        "severity": "critical", "timestamp": "2026-06-07T09:00:00Z" },
    { "id": "log-004", "event_type": "LOGIN_SUCCESS",     "username": "admin",      "ip": "192.168.1.1",   "payload": {},                                           "severity": "info",     "timestamp": "2026-06-07T09:30:00Z" },
    { "id": "log-005", "event_type": "DATA_CHANGE",       "username": "manager1",   "ip": "192.168.1.102", "payload": { "model": "quotations", "id": "quot-002" }, "severity": "info",     "timestamp": "2026-06-07T10:00:00Z" },
    { "id": "log-006", "event_type": "SYSTEM_CHANGE",     "username": "admin",      "ip": "192.168.1.1",   "payload": { "keys": ["JWT_ACCESS_TTL_MIN"] },           "severity": "warning",  "timestamp": "2026-06-07T10:15:00Z" }
  ],
  "notificationSettings": [
    { "id": "ns-001", "threshold_key": "inventory_low",       "threshold_value": 10,  "channel_popup": true, "channel_email": true,  "channel_sms": false, "recipients_roles": ["manager","quality_mgr"], "recipients_users": [], "is_enabled": true  },
    { "id": "ns-002", "threshold_key": "equipment_temp_high", "threshold_value": 130, "channel_popup": true, "channel_email": false, "channel_sms": true,  "recipients_roles": ["manager","operator"],    "recipients_users": ["user-002"], "is_enabled": true  },
    { "id": "ns-003", "threshold_key": "defect_rate_high",    "threshold_value": 5,   "channel_popup": true, "channel_email": true,  "channel_sms": false, "recipients_roles": ["manager","quality_mgr"], "recipients_users": [], "is_enabled": true  },
    { "id": "ns-004", "threshold_key": "shipment_delay",      "threshold_value": 1,   "channel_popup": true, "channel_email": true,  "channel_sms": false, "recipients_roles": ["manager"],              "recipients_users": [], "is_enabled": false }
  ],
  "systemSettings": [
    { "key": "JWT_ACCESS_TTL_MIN",    "value": "30",                  "description": "JWT Access Token 만료 시간 (분)", "updated_at": "2026-06-07T10:15:00Z" },
    { "key": "SESSION_TIMEOUT_MIN",   "value": "120",                 "description": "세션 비활동 타임아웃 (분)",       "updated_at": "2026-01-01T00:00:00Z" },
    { "key": "MAX_LOGIN_ATTEMPTS",    "value": "5",                   "description": "최대 로그인 실패 횟수",           "updated_at": "2026-01-01T00:00:00Z" },
    { "key": "BACKUP_CRON",           "value": "0 2 * * *",           "description": "자동 백업 주기 (cron)",           "updated_at": "2026-01-01T00:00:00Z" },
    { "key": "LOG_RETENTION_DAYS",    "value": "90",                  "description": "감사 로그 보존 기간 (일)",        "updated_at": "2026-01-01T00:00:00Z" },
    { "key": "UI_LANGUAGE",           "value": "ko",                  "description": "기본 언어 (ko/en)",               "updated_at": "2026-01-01T00:00:00Z" },
    { "key": "UI_TIMEZONE",           "value": "Asia/Seoul",          "description": "시스템 시간대",                   "updated_at": "2026-01-01T00:00:00Z" },
    { "key": "UI_DATE_FORMAT",        "value": "YYYY-MM-DD",          "description": "날짜 표시 형식",                  "updated_at": "2026-01-01T00:00:00Z" }
  ]
}
```

---

## Step 7: MSW 핸들러 (mocks/handlers/admin.ts)

```typescript
import { http, HttpResponse } from 'msw'
import data from '../data/admin.json'

const BASE = 'http://localhost:8000/api/v1'

export const adminHandlers = [

  // GET /users
  http.get(`${BASE}/users`, ({ request }) => {
    const url = new URL(request.url)
    const search   = url.searchParams.get('search')
    const roleKey  = url.searchParams.get('role_key')
    const isLocked = url.searchParams.get('is_locked')
    let items = [...data.users]
    if (search)            items = items.filter(u => u.username.includes(search) || u.email.includes(search))
    if (roleKey)           items = items.filter(u => u.role_key === roleKey)
    if (isLocked !== null) items = items.filter(u => u.is_locked === (isLocked === 'true'))
    const page     = parseInt(url.searchParams.get('page') ?? '1')
    const pageSize = parseInt(url.searchParams.get('page_size') ?? '20')
    const paged    = items.slice((page - 1) * pageSize, page * pageSize)
    return HttpResponse.json({ items: paged, total: items.length, page, page_size: pageSize })
  }),

  // POST /users
  http.post(`${BASE}/users`, async ({ request }) => {
    const body = await request.json() as any
    const tempPassword = 'Temp@' + Math.random().toString(36).slice(2, 8)
    const role = data.roles.find(r => r.id === body.role_id)
    const newUser = {
      id: `user-${Date.now()}`,
      ...body,
      role_key: role?.role_key ?? 'operator',
      role_name: role?.name ?? '현장작업자',
      is_active: true,
      is_locked: false,
      failed_login_count: 0,
      must_change_password: true,
      created_at: new Date().toISOString(),
    }
    return HttpResponse.json({ ...newUser, temp_password: tempPassword, must_change: true }, { status: 201 })
  }),

  // GET /users/:id
  http.get(`${BASE}/users/:id`, ({ params }) => {
    const u = data.users.find(u => u.id === params.id)
    return u ? HttpResponse.json(u) : new HttpResponse(null, { status: 404 })
  }),

  // PUT /users/:id
  http.put(`${BASE}/users/:id`, async ({ params, request }) => {
    const u = data.users.find(u => u.id === params.id)
    if (!u) return new HttpResponse(null, { status: 404 })
    const body = await request.json() as any
    return HttpResponse.json({ ...u, ...body })
  }),

  // DELETE /users/:id
  http.delete(`${BASE}/users/:id`, ({ params }) => {
    const u = data.users.find(u => u.id === params.id)
    if (!u) return new HttpResponse(null, { status: 404 })
    // system_admin 마지막 1명 보호 Mock
    const admins = data.users.filter(u => u.role_key === 'system_admin' && u.is_active)
    if (u.role_key === 'system_admin' && admins.length <= 1) {
      return HttpResponse.json({ detail: '시스템 관리자 최소 1명 유지 필수' }, { status: 403 })
    }
    return new HttpResponse(null, { status: 204 })
  }),

  // PATCH /users/:id/password
  http.patch(`${BASE}/users/:id/password`, ({ params }) => {
    const tempPassword = 'Reset@' + Math.random().toString(36).slice(2, 8)
    return HttpResponse.json({ temp_password: tempPassword, must_change: true })
  }),

  // PATCH /users/:id/lock
  http.patch(`${BASE}/users/:id/lock`, async ({ params, request }) => {
    const u = data.users.find(u => u.id === params.id)
    if (!u) return new HttpResponse(null, { status: 404 })
    const body = await request.json() as any
    const isLock = body.action === 'lock'
    return HttpResponse.json({
      ...u,
      is_locked: isLock,
      locked_at: isLock ? new Date().toISOString() : null,
      failed_login_count: isLock ? u.failed_login_count : 0,
    })
  }),

  // GET /roles
  http.get(`${BASE}/roles`, () => {
    return HttpResponse.json(data.roles)
  }),

  // GET /roles/permissions
  http.get(`${BASE}/roles/permissions`, () => {
    return HttpResponse.json({ roles: data.roles })
  }),

  // PUT /roles/permissions
  http.put(`${BASE}/roles/permissions`, async ({ request }) => {
    return HttpResponse.json({ message: '권한 매트릭스 저장 완료' })
  }),

  // GET /audit-logs
  http.get(`${BASE}/audit-logs`, ({ request }) => {
    const url = new URL(request.url)
    const eventType = url.searchParams.get('event_type')
    const username  = url.searchParams.get('username')
    const severity  = url.searchParams.get('severity')
    let items = [...data.auditLogs]
    if (eventType) items = items.filter(l => l.event_type === eventType)
    if (username)  items = items.filter(l => l.username?.includes(username))
    if (severity)  items = items.filter(l => l.severity === severity)
    const page     = parseInt(url.searchParams.get('page') ?? '1')
    const pageSize = parseInt(url.searchParams.get('page_size') ?? '20')
    const paged    = items.slice((page - 1) * pageSize, page * pageSize)
    return HttpResponse.json({ items: paged, total: items.length, page, page_size: pageSize })
  }),

  // GET /notifications/settings
  http.get(`${BASE}/notifications/settings`, () => {
    return HttpResponse.json(data.notificationSettings)
  }),

  // PUT /notifications/settings/:key
  http.put(`${BASE}/notifications/settings/:key`, async ({ params, request }) => {
    const ns = data.notificationSettings.find(n => n.threshold_key === params.key)
    if (!ns) return new HttpResponse(null, { status: 404 })
    const body = await request.json() as any
    return HttpResponse.json({ ...ns, ...body })
  }),

  // GET /system/settings
  http.get(`${BASE}/system/settings`, () => {
    return HttpResponse.json(data.systemSettings)
  }),

  // PUT /system/settings
  http.put(`${BASE}/system/settings`, async ({ request }) => {
    const body = await request.json() as any
    const updated = (body.settings ?? []).map((kv: any) => {
      const existing = data.systemSettings.find(s => s.key === kv.key)
      return { ...(existing ?? { key: kv.key, description: null }), value: kv.value, updated_at: new Date().toISOString() }
    })
    return HttpResponse.json(updated)
  }),
]
```

---

## Step 8: 서비스 레이어 (lib/api/endpoints/admin.ts)

```typescript
import { apiClient } from '../client'

export const adminApi = {
  // 사용자
  listUsers: (params?: {
    page?: number; page_size?: number;
    search?: string; role_key?: string; is_active?: boolean; is_locked?: boolean
  }) => apiClient.get('/users', { params }),

  createUser:    (body: { username: string; email: string; role_id: string; department?: string }) =>
    apiClient.post('/users', body),
  getUser:       (id: string) => apiClient.get(`/users/${id}`),
  updateUser:    (id: string, body: object) => apiClient.put(`/users/${id}`, body),
  deleteUser:    (id: string) => apiClient.delete(`/users/${id}`),
  resetPassword: (id: string) => apiClient.patch(`/users/${id}/password`),
  lockUser:      (id: string, action: 'lock' | 'unlock') =>
    apiClient.patch(`/users/${id}/lock`, { action }),

  // 역할 / 권한
  listRoles:          ()             => apiClient.get('/roles'),
  getPermissions:     ()             => apiClient.get('/roles/permissions'),
  updatePermissions:  (body: object) => apiClient.put('/roles/permissions', body),

  // 감사 로그
  listAuditLogs: (params?: {
    page?: number; page_size?: number;
    event_type?: string; username?: string; severity?: string;
    date_from?: string; date_to?: string
  }) => apiClient.get('/audit-logs', { params }),

  // 알림 설정
  getNotificationSettings: () => apiClient.get('/notifications/settings'),
  updateNotificationSetting: (key: string, body: object) =>
    apiClient.put(`/notifications/settings/${key}`, body),

  // 시스템 설정
  getSystemSettings: () => apiClient.get('/system/settings'),
  updateSystemSettings: (settings: { key: string; value: string }[]) =>
    apiClient.put('/system/settings', { settings }),
}
```

---

## Step 9: RolePermissionMatrix 컴포넌트

```tsx
// 경로: components/mes/admin/RolePermissionMatrix.tsx

interface RolePermissionMatrixProps {
  roles: RoleOut[]
  readOnly?: boolean        // executive 역할 등 조회 전용 모드
  onSave?: (matrix: RolePermissionRow[]) => void
}

// 10개 모듈 레이블:
const MODULE_LABELS: Record<string, string> = {
  m1_dashboard: 'AI 대시보드',
  m2_inventory: '입고재고관리',
  m3_quotation: '수주견적AI',
  m4_shipment:  '출하물류',
  m5_process:   '공정관리',
  m6_admin:     '사용자/시스템',
  m7_master:    '기준정보',
  m8_data:      '데이터관리',
  m9_ai_agent:  'AI Agent',
  m10_kpi:      'KPI관리',
}

// 렌더링:
// <div>
//   <table>
//     <thead>
//       <tr>
//         [모듈] | [system_admin] × 4액션 | [manager] × 4액션 | [operator] × 4액션 | ...
//         각 역할 헤더: colspan=4, 역할명
//         서브 헤더: R | W | A | D (Read/Write/Approve/Delete)
//
//     <tbody>
//       각 모듈 행 (10행):
//         [모듈명] | 각 역할 × 4개 체크박스
//
//         체크박스 규칙:
//           is_system=true 역할 + readOnly=true → disabled
//           system_admin 역할 → 모든 체크박스 항상 true + disabled (변경 불가)
//
//   [저장] 버튼 (readOnly=false):
//     변경된 항목만 PUT /roles/permissions
//     저장 완료 → AlertBanner(success) + Redis 캐시 무효화 표시
```

---

## Step 10: UserActionMenu 컴포넌트

```tsx
// 경로: components/mes/admin/UserActionMenu.tsx

interface UserActionMenuProps {
  user: UserOut
  onEdit:          (user: UserOut) => void
  onResetPassword: (userId: string) => void
  onToggleLock:    (userId: string, action: 'lock' | 'unlock') => void
  onDelete:        (userId: string) => void
}

// 드롭다운 메뉴 (기존 DropdownMenu 또는 Popover 컴포넌트 활용)
// 메뉴 항목:
//   [수정]           → onEdit(user)
//   [비밀번호 초기화] → MESModal 확인 → onResetPassword(user.id)
//                      성공 시 임시 비밀번호 Modal 표시 (1회만 표시)
//   [잠금]           → user.is_locked=false인 경우: MESModal 확인 → onToggleLock(id, 'lock')
//   [잠금 해제]      → user.is_locked=true인 경우: onToggleLock(id, 'unlock')
//   [삭제]           → MESModal 확인(빨간 위험 버튼) → onDelete(user.id)
//                      system_admin 마지막 1명 → 삭제 비활성화 + tooltip
//
// 트리거: 각 DataTable 행 우측 "⋮" 버튼
```

---

## Step 11: SecurityEventBadge 컴포넌트

```tsx
// 경로: components/mes/admin/SecurityEventBadge.tsx

interface SecurityEventBadgeProps {
  eventType: string
  severity: string
  showLabel?: boolean      // 기본 true
}

// 이벤트 타입별 색상 + 아이콘:
const EVENT_CONFIG: Record<string, { bg: string; text: string; icon: LucideIcon; label: string }> = {
  LOGIN_SUCCESS:     { bg: 'bg-gray-100',   text: 'text-gray-600',  icon: CheckIcon,       label: '로그인 성공'   },
  LOGIN_FAIL:        { bg: 'bg-orange-50',  text: 'text-orange-700',icon: AlertCircleIcon, label: '로그인 실패'   },
  PERMISSION_DENIED: { bg: 'bg-red-50',     text: 'text-red-700',   icon: ShieldOffIcon,   label: '권한 거부'     },
  DATA_CHANGE:       { bg: 'bg-blue-50',    text: 'text-blue-700',  icon: EditIcon,        label: '데이터 변경'   },
  SYSTEM_CHANGE:     { bg: 'bg-yellow-50',  text: 'text-yellow-700',icon: SettingsIcon,    label: '시스템 변경'   },
}

// 렌더링: [아이콘] {label} 인라인 배지
// 감사 로그 DataTable의 event_type 컬럼 및 행 배경 색상 결정에 사용
// 행 배경:
//   severity=critical → 행 전체 bg-red-50
//   severity=warning  → 행 전체 bg-orange-50
//   severity=info     → bg-white (기본)
```

---

## Step 12: NotificationChannelCard 컴포넌트

```tsx
// 경로: components/mes/admin/NotificationChannelCard.tsx

interface NotificationChannelCardProps {
  setting: NotificationSettingOut
  onUpdate: (key: string, data: Partial<NotificationSettingUpdate>) => void
}

// 임계값 레이블 매핑:
const THRESHOLD_LABELS: Record<string, { label: string; unit: string; description: string }> = {
  inventory_low:       { label: '재고 부족 알림',     unit: 'kg',  description: '안전재고 이하 시 알림' },
  equipment_temp_high: { label: '설비 온도 초과',     unit: '°C',  description: '온도 임계값 초과 시 알림' },
  defect_rate_high:    { label: '불량률 초과',         unit: '%',   description: '불량률 기준 초과 시 알림' },
  shipment_delay:      { label: '납기 지연 예상',      unit: '일',  description: '계획 출하일 초과 예상 시 알림' },
}

// 렌더링:
// <Card>
//   <Header>
//     [임계값 레이블] [is_enabled 토글 스위치] (전체 ON/OFF)
//     임계값 설명 텍스트
//
//   <Body>
//     임계값 설정:
//       "{label} < / > {threshold_value} {unit}" 형태
//       threshold_value Input (NumberInput, 인라인 편집)
//
//     채널 토글:
//       [화면 팝업]  ON/OFF 토글 → channel_popup
//       [이메일]     ON/OFF 토글 → channel_email
//       [SMS]        ON/OFF 토글 → channel_sms
//
//     수신 대상자:
//       역할 기반 MultiSelect (recipients_roles)
//       개인 추가 UserSelect (recipients_users)
//
//   저장: 변경 즉시 onUpdate 콜백 (디바운스 500ms)
```

---

## Step 13: SystemSettingsForm 컴포넌트

```tsx
// 경로: components/mes/admin/SystemSettingsForm.tsx

interface SystemSettingsFormProps {
  settings: SystemSettingOut[]
  onSave: (updates: { key: string; value: string }[]) => void
  loading?: boolean
}

// react-hook-form 기반
// 설정 그룹별 렌더링:

// 그룹 1 — 보안 설정:
//   JWT_ACCESS_TTL_MIN    → NumberInput (분, 5~480 범위 검증)
//   SESSION_TIMEOUT_MIN   → NumberInput (분)
//   MAX_LOGIN_ATTEMPTS    → NumberInput (회, 3~10)

// 그룹 2 — 시스템 운영:
//   BACKUP_CRON           → Input (cron 표현식 + cron 도움말 링크)
//   LOG_RETENTION_DAYS    → NumberInput (일, 30~365)

// 그룹 3 — UI 설정:
//   UI_LANGUAGE   → Select (ko / en)
//   UI_TIMEZONE   → Select (Asia/Seoul / UTC / America/New_York)
//   UI_DATE_FORMAT → Select (YYYY-MM-DD / MM/DD/YYYY / DD.MM.YYYY)

// 저장 버튼:
//   변경된 항목만 dirty 추적 (react-hook-form isDirty)
//   [저장] 클릭 → onSave(changedKVs) → audit_log SYSTEM_CHANGE 자동 기록
//   성공 → AlertBanner(success: "설정이 저장되었습니다")

// JWT_ACCESS_TTL_MIN 변경 경고:
//   값 변경 감지 시 → AlertBanner(warning: "JWT TTL 변경은 현재 로그인 세션에 즉시 적용됩니다")
```

---

## Step 14: 페이지 구현 상세

### `/admin` (사용자 관리 + 권한 매트릭스)

```
PageHeader (title: 사용자/시스템 관리, actions: [+ 사용자 등록] 버튼)

<Tabs>
  Tab 1: 사용자 목록
    SummaryCard × 4:
      전체 사용자 | 활성 | 잠금 계정 (빨간색) | 오늘 가입

    FilterBar:
      - 역할 Select (전체 / system_admin / manager / quality_mgr / operator / executive)
      - 검색 Input (username / email)
      - 잠금 여부 Toggle

    DataTable:
      columns: | 사용자명 | 이메일 | 역할(StatusBadge) | 부서 | 상태 | 잠금 | 로그인실패 | 가입일 | 액션(⋮) |
      잠금 계정 행 → bg-red-50
      must_change_password=true → 황색 배지 "비밀번호 변경 필요"
      액션 컬럼: <UserActionMenu>
        onEdit          → UserEditModal open
        onResetPassword → adminApi.resetPassword(id) → 임시비번 Modal
        onToggleLock    → adminApi.lockUser(id, action) → 목록 재조회
        onDelete        → adminApi.deleteUser(id) → 목록 재조회
      pagination: page, page_size

    UserEditModal (MESModal 기반):
      필드: 이메일 / 역할 Select / 부서 / 활성상태
      저장 → adminApi.updateUser(id, body) → 목록 재조회

  Tab 2: 권한 매트릭스
    RolePermissionMatrix
      roles: adminApi.getPermissions() 결과
      readOnly: currentUser.role_key !== 'system_admin'
      onSave → adminApi.updatePermissions(matrix)

상태: users(UserListOut), filters, selectedUser(UserOut|null), editModalOpen(boolean), activeTab(number)
```

### `/admin/logs` (감사 로그)

```
PageHeader (title: 감사 로그, actions: [CSV 내보내기] 버튼)

FilterBar:
  - 이벤트 타입 Select (전체 / LOGIN_SUCCESS / LOGIN_FAIL / PERMISSION_DENIED / DATA_CHANGE / SYSTEM_CHANGE)
  - 심각도 Select (전체 / info / warning / critical)
  - 사용자 Input
  - 날짜 범위 DateRangePicker

SummaryCard × 3:
  오늘 보안 이벤트 수 | 로그인 실패 수 | 권한 거부 수

DataTable:
  columns: | 일시 | 이벤트타입(SecurityEventBadge) | 사용자명 | IP | 상세내용 | 심각도 |
  행 배경: severity 기반 색상 (SecurityEventBadge 로직 동일)
  상세내용: payload JSON 주요 필드 요약 텍스트
  data: adminApi.listAuditLogs(filters)
  pagination: page, page_size

[CSV 내보내기] 버튼:
  현재 필터 조건 그대로 전체 조회 → CSV blob 다운로드

상태: logs(AuditLogListOut), filters, page(number)
```

### `/admin/notifications` (알림 설정)

```
PageHeader (title: 알림 설정)

<Grid cols-2>
  NotificationChannelCard × 4:
    각 threshold_key별 카드 (inventory_low / equipment_temp_high / defect_rate_high / shipment_delay)
    onUpdate → adminApi.updateNotificationSetting(key, body)
    저장 완료 → 카드 우측 "저장됨 ✓" 표시 (3초 후 사라짐)

AlertBanner (info):
  "SMS·이메일 실제 발송은 Phase 9에서 연결됩니다. 현재는 화면 팝업만 동작합니다."

상태: settings(NotificationSettingOut[]), savingKey(string|null)
데이터 흐름:
  마운트 → adminApi.getNotificationSettings()
  카드 변경 → adminApi.updateNotificationSetting(key, delta)
```

### `/admin/settings` (시스템 설정 — 신규 라우트)

```
PageHeader (title: 시스템 환경 설정)

AlertBanner (warning):
  "시스템 설정 변경은 즉시 적용됩니다. 신중하게 변경하세요."

SystemSettingsForm
  settings: adminApi.getSystemSettings() 결과
  onSave → adminApi.updateSystemSettings(updates)
    성공 → AlertBanner(success: "설정이 저장되었습니다")
    audit_log SYSTEM_CHANGE 자동 기록 (백엔드에서 처리)

<Card title="최근 설정 변경 이력">
  DataTable (간소화)
    data: adminApi.listAuditLogs({event_type: 'SYSTEM_CHANGE', page_size: 5})
    columns: | 일시 | 변경자 | 변경 항목 |

상태: settings(SystemSettingOut[]), saving(boolean)
데이터 흐름:
  마운트 → Promise.all([getSystemSettings(), listAuditLogs({event_type:'SYSTEM_CHANGE', page_size:5})])
```

---

## Step 15: browser.ts 핸들러 등록

```typescript
// frontend/src/mocks/browser.ts — 기존 핸들러 배열에 추가 (실제 수정은 통합 단계)
import { adminHandlers } from './handlers/admin'

export const worker = setupWorker(
  ...existingHandlers,
  ...adminHandlers,    // 14개 핸들러 등록
)
```

---

## 주요 설계 결정 (Key Notes)

1. **역할별 권한 비트마스크 → 4컬럼 Boolean**: Plan에서 `action_mask` 비트마스크를 제안했으나, PostgreSQL JSONB 대신 `can_read / can_write / can_approve / can_delete` 4개 Boolean 컬럼으로 구현. 이유: SQL 쿼리 가독성과 ORM 연동 단순성 우선, 향후 컬럼 추가도 ALTER TABLE로 가능. 비트마스크 대비 행 수는 동일 (5역할 × 10모듈 = 50행).

2. **Redis RBAC 캐시 즉시 무효화**: 역할 변경(`PUT /users/{id}`) 또는 권한 매트릭스 변경(`PUT /roles/permissions`) 시 영향받는 사용자의 `Redis DEL "rbac:{user_id}"` 호출 — 다음 API 요청에서 DB 재조회 후 캐시 재생성. `PUT /roles/permissions`는 해당 역할의 전체 사용자 ID를 조회하여 일괄 삭제 (R-M6-18). TTL 300s 만료 전에도 즉시 반영 보장.

3. **system_admin 마지막 1명 보호**: `DELETE /users/{id}` 처리 시 `is_active=True AND role_key='system_admin'` 카운트가 1 이하이면 `HTTP 403` 반환. 소프트 삭제(`is_active=False`)이므로 실제 데이터 삭제가 아닌 비활성화 처리 — 복구 가능성 유지. UserActionMenu에서도 마지막 system_admin의 [삭제] 메뉴를 `disabled` + tooltip으로 표시.

4. **임시 비밀번호 1회 표시 정책**: `POST /users` 와 `PATCH /users/{id}/password` 응답에 `temp_password` 필드를 1회 포함. 백엔드 DB에는 bcrypt 해시만 저장 — 평문 비밀번호 저장 없음. 프론트엔드에서 Modal로 1회 표시 후 컴포넌트 언마운트 시 메모리에서 제거 (R-M6-3).

5. **감사 로그 MongoDB Append-only**: `audit_logs` 컬렉션에 INSERT만 허용, UPDATE/DELETE 없음. 로그 보존 기간(`LOG_RETENTION_DAYS` 설정)에 따라 백그라운드 스케줄러가 만료 문서를 삭제 (`triggered_at < now - retention_days`). 관리자가 UI에서 삭제 불가 — 감사 로그 무결성 보장 (R-M6-9).

6. **시스템 설정 변경 감사 자동화**: `PUT /system/settings` 라우터에서 변경된 `key` 목록을 `payload`에 담아 `audit_log(SYSTEM_CHANGE)` 자동 기록. 프론트엔드 요청 없이 백엔드에서 일관되게 처리 — 설정 변경 이력이 누락 없이 추적됨 (R-M6-16). `/admin/settings` 페이지 하단에 최근 5건 변경 이력 표시.

7. **권한 매트릭스 저장 범위**: `PUT /roles/permissions` 는 5역할 × 10모듈 = 50개 행 전체를 한번에 upsert (PostgreSQL `INSERT ... ON CONFLICT DO UPDATE`). 프론트엔드 `RolePermissionMatrix`에서 `system_admin` 역할 행은 항상 전체 체크 + disabled 처리 — DB 저장 시에도 `system_admin` 행은 변경 무시 로직 적용.
