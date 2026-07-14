from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from jose import JWTError

from app.core.database import get_db
from app.core.security import (
    verify_password, create_access_token, create_refresh_token,
    decode_token, token_remaining_seconds,
)
from app.core.redis import get_redis
from app.core.deps import get_current_user
from app.core.config import settings
from app.models.user import User
from app.schemas.auth import LoginRequest, RefreshRequest, TokenResponse, UserBrief
from app.schemas.common import single_response

router = APIRouter()
MAX_FAILURES = 5
_bearer = HTTPBearer()


@router.post("/login", response_model=None)
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(User).options(selectinload(User.role)).where(User.employee_no == body.employee_no)
    )
    user = result.scalar_one_or_none()

    if not user or not verify_password(body.password, user.hashed_password):
        if user:
            user.login_failures += 1
            if user.login_failures >= MAX_FAILURES:
                user.status = "locked"
            await db.commit()
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "사번 또는 비밀번호가 올바르지 않습니다."})

    if user.status == "locked":
        raise HTTPException(status_code=423, detail={"code": "LOCKED", "message": "계정이 잠금되었습니다. 관리자에게 문의하세요."})

    if user.status == "inactive":
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "비활성 계정입니다."})

    # 로그인 성공
    user.login_failures = 0
    user.last_login = datetime.now(timezone.utc)
    await db.commit()

    role_code = user.role.code if user.role else "unknown"
    access_token  = create_access_token(str(user.id), [role_code])
    refresh_token = create_refresh_token(str(user.id))

    return single_response({
        "access_token":  access_token,
        "refresh_token": refresh_token,
        "token_type":    "Bearer",
        "expires_in":    settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "user": {
            "user_id":     str(user.id),
            "employee_no": user.employee_no,
            "name":        user.name,
            "roles":       [role_code],
        },
    })


@router.post("/refresh", response_model=None)
async def refresh_token(body: RefreshRequest, db: AsyncSession = Depends(get_db)):
    try:
        payload = decode_token(body.refresh_token)
    except JWTError:
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "유효하지 않은 리프레시 토큰입니다."})

    if payload.get("type") != "refresh":
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "리프레시 토큰이 아닙니다."})

    result = await db.execute(
        select(User).options(selectinload(User.role)).where(User.id == payload["sub"])
    )
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "사용자를 찾을 수 없습니다."})

    role_code = user.role.code if user.role else "unknown"
    new_access  = create_access_token(str(user.id), [role_code])
    new_refresh = create_refresh_token(str(user.id))

    return single_response({
        "access_token":  new_access,
        "refresh_token": new_refresh,
        "token_type":    "Bearer",
        "expires_in":    settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "user": {"user_id": str(user.id), "employee_no": user.employee_no, "name": user.name, "roles": [role_code]},
    })


@router.post("/logout", status_code=204)
async def logout(
    creds: HTTPAuthorizationCredentials = Depends(_bearer),
    redis=Depends(get_redis),
):
    token = creds.credentials
    ttl = token_remaining_seconds(token)
    if ttl > 0:
        await redis.setex(f"blacklist:{token}", ttl, "1")
    return None
