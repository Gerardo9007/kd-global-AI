from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError
from app.core.security import decode_token, token_remaining_seconds
from app.core.redis import get_redis

bearer = HTTPBearer()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer),
) -> dict:
    token = credentials.credentials
    try:
        payload = decode_token(token)
    except JWTError:
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "유효하지 않은 토큰입니다."})

    if payload.get("type") != "access":
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "액세스 토큰이 필요합니다."})

    redis = await get_redis()
    if await redis.get(f"blacklist:{token}"):
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "로그아웃된 토큰입니다."})

    return payload


def require_roles(roles: list[str]):
    async def checker(user: dict = Depends(get_current_user)) -> dict:
        user_roles = user.get("roles", [])
        if not any(r in user_roles for r in roles):
            raise HTTPException(
                status_code=403,
                detail={"code": "FORBIDDEN", "message": "접근 권한이 없습니다."},
            )
        return user
    return checker
