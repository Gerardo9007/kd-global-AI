"""
M6 Admin Router — 사용자/시스템관리
Covers: Users, Roles, Audit Logs, Notification Settings, System Settings
"""
from datetime import datetime, timezone
from typing import Optional
import uuid as _uuid

import motor.motor_asyncio
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel
from sqlalchemy import select, func, or_, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.security import hash_password, generate_temp_password, write_audit_log
from app.core.config import settings
from app.core.redis import get_redis
from app.models.user import User, Role
from app.schemas.common import single_response, list_response

router = APIRouter()

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _user_to_dict(user: User) -> dict:
    return {
        "user_id": str(user.id),
        "employee_no": user.employee_no,
        "name": user.name,
        "email": user.email,
        "department": user.department,
        "status": user.status,
        "role_id": str(user.role_id) if user.role_id else None,
        "role_code": user.role.code if user.role else None,
        "role_name": user.role.name if user.role else None,
        "is_force_change_password": user.is_force_change_password,
        "login_failures": user.login_failures,
        "last_login": user.last_login.isoformat() if user.last_login else None,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "updated_at": user.updated_at.isoformat() if user.updated_at else None,
    }


def _role_to_dict(role: Role) -> dict:
    return {
        "role_id": str(role.id),
        "code": role.code,
        "name": role.name,
        "permissions": role.permissions or {},
    }


async def _get_mongo_db():
    client = motor.motor_asyncio.AsyncIOMotorClient(settings.MONGODB_URL)
    db = client.get_default_database()
    return db, client


# ---------------------------------------------------------------------------
# Schemas (inline — no separate schemas file needed for admin)
# ---------------------------------------------------------------------------

class UserCreateBody(BaseModel):
    employee_no: str
    name: str
    role_id: Optional[str] = None
    department: Optional[str] = None
    email: Optional[str] = None


class UserUpdateBody(BaseModel):
    name: Optional[str] = None
    role_id: Optional[str] = None
    department: Optional[str] = None
    email: Optional[str] = None
    status: Optional[str] = None


class RolePermissionsBody(BaseModel):
    permissions: dict  # {m1: {create, read, update, delete}, ...}


class NotificationSettingUpdateBody(BaseModel):
    is_enabled: Optional[bool] = None
    channels: Optional[list[str]] = None
    threshold: Optional[dict] = None
    extra: Optional[dict] = None


class SystemSettingValueBody(BaseModel):
    value: str


# ---------------------------------------------------------------------------
# USERS — /admin/users
# ---------------------------------------------------------------------------

_read_roles  = require_roles(["system_admin", "manager"])
_admin_roles = require_roles(["system_admin"])


@router.get("/users", tags=["m6-admin-users"])
async def list_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=200),
    search: str = Query(""),
    role_code: str = Query(""),
    db: AsyncSession = Depends(get_db),
    _user: dict = Depends(_read_roles),
):
    q = (
        select(User)
        .options(selectinload(User.role))
        .where(User.status != "deleted")
    )

    if search:
        pattern = f"%{search}%"
        q = q.where(
            or_(
                User.name.ilike(pattern),
                User.employee_no.ilike(pattern),
                User.email.ilike(pattern),
            )
        )

    if role_code:
        q = q.join(User.role).where(Role.code == role_code)

    # total count
    count_q = select(func.count()).select_from(q.subquery())
    total = (await db.execute(count_q)).scalar_one()

    # paginate
    q = q.order_by(User.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    users = (await db.execute(q)).scalars().all()

    return list_response([_user_to_dict(u) for u in users], total, page, page_size)


@router.post("/users", status_code=201, tags=["m6-admin-users"])
async def create_user(
    body: UserCreateBody,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(_admin_roles),
):
    # check duplicate employee_no
    existing = (await db.execute(
        select(User).where(User.employee_no == body.employee_no)
    )).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=409,
            detail={"code": "CONFLICT", "message": "이미 존재하는 사번입니다."},
        )

    temp_pw = generate_temp_password()
    role_id = _uuid.UUID(body.role_id) if body.role_id else None

    new_user = User(
        employee_no=body.employee_no,
        name=body.name,
        hashed_password=hash_password(temp_pw),
        role_id=role_id,
        department=body.department,
        email=body.email,
        status="active",
        is_force_change_password=True,
    )
    db.add(new_user)
    await db.flush()
    await db.refresh(new_user, ["role"])

    await write_audit_log(
        event_type="USER_CREATED",
        description=f"사용자 생성: {new_user.employee_no} ({new_user.name})",
        user_id=current_user.get("sub"),
        user_name=current_user.get("name"),
    )

    result = _user_to_dict(new_user)
    result["temp_password"] = temp_pw  # returned once only
    return single_response(result)


@router.get("/users/{user_id}", tags=["m6-admin-users"])
async def get_user(
    user_id: str,
    db: AsyncSession = Depends(get_db),
    _user: dict = Depends(_read_roles),
):
    try:
        uid = _uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "유효하지 않은 user_id 형식입니다."})

    user = (await db.execute(
        select(User).options(selectinload(User.role)).where(User.id == uid, User.status != "deleted")
    )).scalar_one_or_none()

    if not user:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "사용자를 찾을 수 없습니다."})

    return single_response(_user_to_dict(user))


@router.put("/users/{user_id}", tags=["m6-admin-users"])
async def update_user(
    user_id: str,
    body: UserUpdateBody,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(_admin_roles),
):
    try:
        uid = _uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "유효하지 않은 user_id 형식입니다."})

    user = (await db.execute(
        select(User).options(selectinload(User.role)).where(User.id == uid, User.status != "deleted")
    )).scalar_one_or_none()

    if not user:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "사용자를 찾을 수 없습니다."})

    if body.name is not None:
        user.name = body.name
    if body.role_id is not None:
        user.role_id = _uuid.UUID(body.role_id)
    if body.department is not None:
        user.department = body.department
    if body.email is not None:
        user.email = body.email
    if body.status is not None:
        allowed = {"active", "inactive", "locked"}
        if body.status not in allowed:
            raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": f"허용된 상태값: {allowed}"})
        user.status = body.status

    user.updated_at = datetime.now(timezone.utc)
    await db.flush()
    await db.refresh(user, ["role"])

    await write_audit_log(
        event_type="USER_UPDATED",
        description=f"사용자 정보 수정: {user.employee_no} ({user.name})",
        user_id=current_user.get("sub"),
        user_name=current_user.get("name"),
    )

    return single_response(_user_to_dict(user))


@router.delete("/users/{user_id}", status_code=204, tags=["m6-admin-users"])
async def delete_user(
    user_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(_admin_roles),
):
    try:
        uid = _uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "유효하지 않은 user_id 형식입니다."})

    user = (await db.execute(
        select(User).where(User.id == uid, User.status != "deleted")
    )).scalar_one_or_none()

    if not user:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "사용자를 찾을 수 없습니다."})

    # Prevent self-delete
    if str(user.id) == current_user.get("sub"):
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "자기 자신은 삭제할 수 없습니다."})

    user.status = "deleted"
    user.updated_at = datetime.now(timezone.utc)

    await write_audit_log(
        event_type="USER_DELETED",
        description=f"사용자 삭제(소프트): {user.employee_no} ({user.name})",
        user_id=current_user.get("sub"),
        user_name=current_user.get("name"),
    )
    return None


@router.patch("/users/{user_id}/password", tags=["m6-admin-users"])
async def reset_user_password(
    user_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(_admin_roles),
):
    try:
        uid = _uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "유효하지 않은 user_id 형식입니다."})

    user = (await db.execute(
        select(User).where(User.id == uid, User.status != "deleted")
    )).scalar_one_or_none()

    if not user:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "사용자를 찾을 수 없습니다."})

    temp_pw = generate_temp_password()
    user.hashed_password = hash_password(temp_pw)
    user.is_force_change_password = True
    user.login_failures = 0
    user.updated_at = datetime.now(timezone.utc)

    await write_audit_log(
        event_type="PASSWORD_RESET",
        description=f"비밀번호 초기화: {user.employee_no} ({user.name})",
        user_id=current_user.get("sub"),
        user_name=current_user.get("name"),
    )

    return single_response({"user_id": user_id, "temp_password": temp_pw})


@router.patch("/users/{user_id}/lock", tags=["m6-admin-users"])
async def toggle_user_lock(
    user_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(_admin_roles),
):
    try:
        uid = _uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "유효하지 않은 user_id 형식입니다."})

    user = (await db.execute(
        select(User).where(User.id == uid, User.status != "deleted")
    )).scalar_one_or_none()

    if not user:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "사용자를 찾을 수 없습니다."})

    if user.status == "locked":
        user.status = "active"
        user.login_failures = 0
        action = "잠금해제"
    else:
        user.status = "locked"
        action = "잠금"

    user.updated_at = datetime.now(timezone.utc)

    await write_audit_log(
        event_type="USER_LOCK_TOGGLED",
        description=f"계정 {action}: {user.employee_no} ({user.name})",
        user_id=current_user.get("sub"),
        user_name=current_user.get("name"),
    )

    return single_response({"user_id": user_id, "status": user.status})


# ---------------------------------------------------------------------------
# ROLES — /admin/roles
# ---------------------------------------------------------------------------

@router.get("/roles", tags=["m6-admin-roles"])
async def list_roles(
    db: AsyncSession = Depends(get_db),
    _user: dict = Depends(_admin_roles),
):
    roles = (await db.execute(select(Role).order_by(Role.code))).scalars().all()
    return list_response([_role_to_dict(r) for r in roles], len(roles), page=1, limit=len(roles) or 1)


@router.get("/roles/permissions", tags=["m6-admin-roles"])
async def list_roles_with_permissions(
    db: AsyncSession = Depends(get_db),
    _user: dict = Depends(_admin_roles),
):
    roles = (await db.execute(select(Role).order_by(Role.code))).scalars().all()
    data = [
        {
            "role_id": str(r.id),
            "code": r.code,
            "name": r.name,
            "permissions": r.permissions or {},
        }
        for r in roles
    ]
    return list_response(data, len(data), page=1, limit=len(data) or 1)


@router.put("/roles/{role_id}/permissions", tags=["m6-admin-roles"])
async def update_role_permissions(
    role_id: str,
    body: RolePermissionsBody,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(_admin_roles),
):
    try:
        rid = _uuid.UUID(role_id)
    except ValueError:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "유효하지 않은 role_id 형식입니다."})

    role = (await db.execute(select(Role).where(Role.id == rid))).scalar_one_or_none()
    if not role:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "역할을 찾을 수 없습니다."})

    role.permissions = body.permissions
    await db.flush()

    # Invalidate RBAC cache for all users with this role (R-M6-18)
    try:
        redis = await get_redis()
        affected = (await db.execute(
            select(User.id).where(User.role_id == rid, User.status != "deleted")
        )).scalars().all()
        if affected:
            keys = [f"rbac:{uid}" for uid in affected]
            await redis.delete(*keys)
    except Exception:
        pass  # Cache miss is safe — next request will rebuild

    await write_audit_log(
        event_type="ROLE_PERMISSIONS_UPDATED",
        description=f"역할 권한 수정: {role.code} ({role.name})",
        user_id=current_user.get("sub"),
        user_name=current_user.get("name"),
    )

    return single_response(_role_to_dict(role))


# ---------------------------------------------------------------------------
# AUDIT LOGS — /admin/audit-logs
# ---------------------------------------------------------------------------

_audit_read_roles = require_roles(["system_admin", "manager"])

SEVERITY_MAP = {
    "PERMISSION_DENIED": "error",
    "LOGIN_FAIL": "warning",
}


@router.get("/audit-logs", tags=["m6-admin-audit"])
async def list_audit_logs(
    event_type: str = Query(""),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    _user: dict = Depends(_audit_read_roles),
):
    mongo_db, client = await _get_mongo_db()
    try:
        collection = mongo_db["audit_logs"]

        query_filter: dict = {}
        if event_type:
            query_filter["event_type"] = event_type

        total = await collection.count_documents(query_filter)
        cursor = (
            collection.find(query_filter)
            .sort("timestamp", -1)
            .skip((page - 1) * page_size)
            .limit(page_size)
        )
        raw_docs = await cursor.to_list(length=page_size)

        logs = []
        for doc in raw_docs:
            ev = doc.get("event_type", "")
            severity = SEVERITY_MAP.get(ev, "info")
            ts = doc.get("timestamp")
            logs.append({
                "id": str(doc.get("_id", "")),
                "event_type": ev,
                "severity": severity,
                "user_id": doc.get("user_id"),
                "user_name": doc.get("user_name"),
                "ip": doc.get("ip"),
                "description": doc.get("description"),
                "timestamp": ts.isoformat() if isinstance(ts, datetime) else str(ts) if ts else None,
            })

        return list_response(logs, total, page, page_size)
    finally:
        client.close()


# ---------------------------------------------------------------------------
# NOTIFICATION SETTINGS — /admin/notifications
# (Stored in PostgreSQL notification_settings table via raw SQL / ORM)
# Note: model will be created by migration; using text() fallback if table absent
# ---------------------------------------------------------------------------

@router.get("/notifications/settings", tags=["m6-admin-notifications"])
async def list_notification_settings(
    db: AsyncSession = Depends(get_db),
    _user: dict = Depends(_read_roles),
):
    from sqlalchemy import text
    try:
        result = await db.execute(text("SELECT * FROM notification_settings ORDER BY id"))
        rows = result.mappings().all()
        data = [dict(r) for r in rows]
        # Serialize UUID/datetime fields
        for item in data:
            for k, v in item.items():
                if hasattr(v, "isoformat"):
                    item[k] = v.isoformat()
                elif hasattr(v, "__str__") and not isinstance(v, (str, int, float, bool, type(None))):
                    item[k] = str(v)
        return list_response(data, len(data), page=1, limit=len(data) or 1)
    except Exception as e:
        # Table may not exist yet in dev
        raise HTTPException(
            status_code=503,
            detail={"code": "SERVICE_UNAVAILABLE", "message": f"notification_settings 테이블 조회 실패: {str(e)}"},
        )


@router.put("/notifications/settings/{setting_id}", tags=["m6-admin-notifications"])
async def update_notification_setting(
    setting_id: int,
    body: NotificationSettingUpdateBody,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(_admin_roles),
):
    from sqlalchemy import text
    import json as _json
    # Allowlist prevents SQL injection via column name interpolation
    _ALLOWED_NOTIF_FIELDS = frozenset(NotificationSettingUpdateBody.model_fields.keys())

    fields = body.model_dump(exclude_none=True)
    if not fields:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "변경할 필드가 없습니다."})

    set_parts = []
    params: dict = {"setting_id": setting_id}
    for key, val in fields.items():
        if key not in _ALLOWED_NOTIF_FIELDS:
            raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": f"허용되지 않은 필드: {key}"})
        params[key] = _json.dumps(val, ensure_ascii=False) if isinstance(val, (dict, list)) else val
        set_parts.append(f"{key} = :{key}")

    set_clause = ", ".join(set_parts)
    try:
        result = await db.execute(
            text(f"UPDATE notification_settings SET {set_clause} WHERE id = :setting_id RETURNING *"),
            params,
        )
        row = result.mappings().one_or_none()
        if not row:
            raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "알림 설정을 찾을 수 없습니다."})
        item = dict(row)
        for k, v in item.items():
            if hasattr(v, "isoformat"):
                item[k] = v.isoformat()
            elif hasattr(v, "__str__") and not isinstance(v, (str, int, float, bool, type(None))):
                item[k] = str(v)

        await write_audit_log(
            event_type="DATA_CHANGE",
            description=f"알림 설정 변경: id={setting_id}, fields={list(fields.keys())}",
            user_id=current_user.get("sub"),
            user_name=current_user.get("name"),
        )
        return single_response(item)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail={"code": "SERVICE_UNAVAILABLE", "message": f"notification_settings 업데이트 실패: {str(e)}"},
        )


# ---------------------------------------------------------------------------
# SYSTEM SETTINGS — /admin/system
# ---------------------------------------------------------------------------

@router.get("/system/settings", tags=["m6-admin-system"])
async def list_system_settings(
    db: AsyncSession = Depends(get_db),
    _user: dict = Depends(_read_roles),
):
    from sqlalchemy import text
    try:
        result = await db.execute(text("SELECT * FROM system_settings ORDER BY key"))
        rows = result.mappings().all()
        data = [dict(r) for r in rows]
        for item in data:
            for k, v in item.items():
                if hasattr(v, "isoformat"):
                    item[k] = v.isoformat()
                elif hasattr(v, "__str__") and not isinstance(v, (str, int, float, bool, type(None))):
                    item[k] = str(v)
        return list_response(data, len(data), page=1, limit=len(data) or 1)
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail={"code": "SERVICE_UNAVAILABLE", "message": f"system_settings 테이블 조회 실패: {str(e)}"},
        )


@router.put("/system/settings/{key}", tags=["m6-admin-system"])
async def update_system_setting(
    key: str,
    body: SystemSettingValueBody,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(_admin_roles),
):
    from sqlalchemy import text
    try:
        result = await db.execute(
            text(
                "UPDATE system_settings SET value = :value, updated_at = NOW() "
                "WHERE key = :key RETURNING *"
            ),
            {"key": key, "value": body.value},
        )
        row = result.mappings().one_or_none()
        if not row:
            raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "시스템 설정 키를 찾을 수 없습니다."})

        item = dict(row)
        for k, v in item.items():
            if hasattr(v, "isoformat"):
                item[k] = v.isoformat()
            elif hasattr(v, "__str__") and not isinstance(v, (str, int, float, bool, type(None))):
                item[k] = str(v)

        client_ip = request.client.host if request.client else None
        await write_audit_log(
            event_type="SYSTEM_CHANGE",
            description=f"시스템 설정 변경: {key} = {body.value}",
            user_id=current_user.get("sub"),
            user_name=current_user.get("name"),
            ip=client_ip,
        )

        return single_response(item)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail={"code": "SERVICE_UNAVAILABLE", "message": f"system_settings 업데이트 실패: {str(e)}"},
        )
