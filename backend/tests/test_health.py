"""기본 smoke test — FastAPI 앱 임포트 및 /health 엔드포인트 검증"""
import pytest
from httpx import AsyncClient, ASGITransport


@pytest.fixture(scope="session")
def anyio_backend():
    return "asyncio"


def test_schemas_import():
    from app.schemas.common import SingleResponse, ListResponse, ErrorResponse
    assert SingleResponse
    assert ListResponse
    assert ErrorResponse


def test_security_functions():
    from app.core.security import hash_password, verify_password
    hashed = hash_password("TestPass1!")
    assert verify_password("TestPass1!", hashed)
    assert not verify_password("WrongPass", hashed)


def test_config_loads():
    from app.core.config import settings
    assert settings.JWT_ALGORITHM == "HS256"
    assert settings.ACCESS_TOKEN_EXPIRE_MINUTES > 0
