from datetime import datetime, timedelta, timezone
import secrets
import string
import bcrypt
from jose import JWTError, jwt
from app.core.config import settings


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode(), hashed.encode())


def create_access_token(sub: str, roles: list[str]) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {"sub": sub, "roles": roles, "exp": expire, "type": "access"}
    return jwt.encode(payload, settings.JWT_SECRET, settings.JWT_ALGORITHM)


def create_refresh_token(sub: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    payload = {"sub": sub, "exp": expire, "type": "refresh"}
    return jwt.encode(payload, settings.JWT_SECRET, settings.JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    return jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])


def token_remaining_seconds(token: str) -> int:
    try:
        payload = decode_token(token)
        exp = payload.get("exp", 0)
        remaining = exp - int(datetime.now(timezone.utc).timestamp())
        return max(remaining, 0)
    except JWTError:
        return 0


def generate_temp_password() -> str:
    alphabet = string.ascii_uppercase + string.ascii_lowercase + string.digits
    while True:
        password = "".join(secrets.choice(alphabet) for _ in range(8))
        has_upper = any(c in string.ascii_uppercase for c in password)
        has_lower = any(c in string.ascii_lowercase for c in password)
        has_digit = any(c in string.digits for c in password)
        if has_upper and has_lower and has_digit:
            return password


async def write_audit_log(
    event_type: str,
    description: str,
    user_id: str = None,
    user_name: str = None,
    ip: str = None,
) -> None:
    severity_map = {
        "PERMISSION_DENIED": "error",
        "LOGIN_FAIL": "warning",
    }
    severity = severity_map.get(event_type, "info")
    document = {
        "event_type": event_type,
        "user_id": user_id,
        "user_name": user_name,
        "ip": ip,
        "description": description,
        "severity": severity,
        "timestamp": datetime.now(timezone.utc),
    }
    try:
        import motor.motor_asyncio
        from app.core.config import settings
        client = motor.motor_asyncio.AsyncIOMotorClient(
            settings.MONGODB_URL,
            maxPoolSize=1,
            serverSelectionTimeoutMS=3000,
        )
        try:
            db = client.get_default_database()
            await db["audit_logs"].insert_one(document)
        finally:
            client.close()
    except Exception:
        pass
