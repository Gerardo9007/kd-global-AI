from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env.dev",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    DATABASE_URL: str = "postgresql+asyncpg://mes_user:mes_pass_dev@localhost:5432/kd_mes_dev"
    MONGODB_URL: str = "mongodb://localhost:27017/kd_mes_dev"
    REDIS_URL: str = "redis://localhost:6379/0"

    JWT_SECRET: str = "dev-secret-kd-mes-2026-min-32-chars-ok"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    CORS_ORIGINS: list[str] = ["http://localhost:3000"]

    # ── M3 MinIO / S3 ────────────────────────────────────────────────────────
    MINIO_ENDPOINT: str = "http://localhost:9000"
    MINIO_ACCESS_KEY: str = "minioadmin"
    MINIO_SECRET_KEY: str = "minioadmin"
    MINIO_BUCKET_DRAWINGS: str = "drawings"
    MINIO_BUCKET_QUOTATIONS: str = "quotations"

    # ── M3 Celery ─────────────────────────────────────────────────────────────
    CELERY_BROKER_URL: str = "redis://localhost:6381/0"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6381/1"

    # ── M3 AI Adapter ─────────────────────────────────────────────────────────
    AI_ADAPTER_MODE: str = "mock"   # mock | real

    # ── M5 IoT ────────────────────────────────────────────────────────────────
    PLC_ADAPTER_MODE: str = "mock"                          # mock | real
    IOT_GATEWAY_TOKEN: str = "dev-gateway-token-kd-mes"    # X-Gateway-Token 검증용


settings = Settings()
