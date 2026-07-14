FROM python:3.12-slim

WORKDIR /app

COPY pyproject.toml .
RUN pip install --no-cache-dir --trusted-host pypi.org --trusted-host files.pythonhosted.org \
    fastapi "uvicorn[standard]" "sqlalchemy[asyncio]" asyncpg alembic \
    "python-jose[cryptography]" "bcrypt>=4.0.0" pydantic-settings "redis[hiredis]" \
    motor httpx python-multipart

COPY . .

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
