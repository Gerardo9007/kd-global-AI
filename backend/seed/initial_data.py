"""초기 역할·사용자 시드 데이터 — `python -m seed.initial_data` 로 실행"""
import asyncio
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from app.core.config import settings
from app.core.security import hash_password
from app.models.user import Role, User

ROLES = [
    {"code": "system_admin",        "name": "시스템관리자"},
    {"code": "production_manager",  "name": "생산관리자"},
    {"code": "sales",               "name": "영업담당"},
    {"code": "shop_floor",          "name": "현장작업자"},
]

USERS = [
    {"employee_no": "EMP001", "name": "관리자",  "password": "Admin1234!", "role": "system_admin"},
    {"employee_no": "EMP002", "name": "김생산",  "password": "Admin1234!", "role": "production_manager"},
    {"employee_no": "EMP003", "name": "이영업",  "password": "Admin1234!", "role": "sales"},
    {"employee_no": "EMP004", "name": "박작업자", "password": "Admin1234!", "role": "shop_floor"},
]


async def seed():
    engine = create_async_engine(settings.DATABASE_URL)
    SessionLocal = async_sessionmaker(engine, expire_on_commit=False)

    async with SessionLocal() as session:
        # 역할 생성
        role_map: dict[str, Role] = {}
        for r in ROLES:
            role = Role(code=r["code"], name=r["name"])
            session.add(role)
            role_map[r["code"]] = role
        await session.flush()

        # 사용자 생성
        for u in USERS:
            user = User(
                employee_no=u["employee_no"],
                name=u["name"],
                hashed_password=hash_password(u["password"]),
                role_id=role_map[u["role"]].id,
            )
            session.add(user)

        await session.commit()
        print(f"✅ 시드 완료: {len(ROLES)}개 역할, {len(USERS)}개 사용자")

    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(seed())
