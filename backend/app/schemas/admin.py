from __future__ import annotations
from pydantic import BaseModel, Field, EmailStr
from uuid import UUID
from datetime import datetime
from typing import Optional, Dict, List

# ── Users ────────────────────────────────────────────────────────────────────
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
    role_id: Optional[UUID] = None
    department: Optional[str] = None
    email: Optional[str] = None
    status: str
    login_failures: int
    locked_until: Optional[datetime] = None
    last_login: Optional[datetime] = None
    is_force_change_password: bool = True
    model_config = {"from_attributes": True}

# ── Roles / Permissions ───────────────────────────────────────────────────────
MODULE_KEYS = ["m1","m2","m3","m4","m5","m6","m7","m8","m9","m10"]

class ModulePermission(BaseModel):
    create: bool = False
    read: bool = True
    update: bool = False
    delete: bool = False

class RolePermissionsUpdate(BaseModel):
    permissions: Dict[str, ModulePermission]

class RoleOut(BaseModel):
    id: UUID
    code: str
    name: str
    permissions: Dict[str, ModulePermission] = {}
    model_config = {"from_attributes": True}

# ── Audit Logs ────────────────────────────────────────────────────────────────
class AuditLogOut(BaseModel):
    id: str
    event_type: str
    user_id: Optional[str] = None
    user_name: Optional[str] = None
    ip: Optional[str] = None
    description: str
    severity: str  # info | warning | error
    timestamp: datetime

# ── System Settings ───────────────────────────────────────────────────────────
class SystemSettingOut(BaseModel):
    key: str
    value: str
    description: Optional[str] = None

class SystemSettingUpdate(BaseModel):
    value: str

# ── Notification Settings ─────────────────────────────────────────────────────
class NotificationSettingOut(BaseModel):
    id: str
    module_key: str
    threshold_key: str
    threshold_value: Optional[float] = None
    email_enabled: bool
    sms_enabled: bool
    popup_enabled: bool
    recipients: List[str] = []

class NotificationSettingUpdate(BaseModel):
    threshold_value: Optional[float] = None
    email_enabled: bool = True
    sms_enabled: bool = False
    popup_enabled: bool = True
    recipients: List[str] = []
