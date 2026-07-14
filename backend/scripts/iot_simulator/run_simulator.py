"""IoT Simulator 독립 실행 스크립트

FastAPI 서버와 별도로 IoT 폴링 루프를 실행할 때 사용.
내부적으로 FastAPI lifespan에서 실행되므로 일반적으로 별도 실행은 불필요.

사용법:
    python -m scripts.iot_simulator.run_simulator
"""
import asyncio
import logging
import sys
import os

# 프로젝트 루트를 sys.path에 추가
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("iot-simulator")


async def main():
    from app.core.config import settings
    from app.core.database import AsyncSessionLocal
    from app.core.redis import get_redis
    from app.services.iot.poller import iot_polling_loop
    from app.services.iot.ingest_service import IoTIngestService

    redis = await get_redis()
    await redis.ping()
    logger.info("Redis 연결 확인")

    # MongoDB 연결 (선택적)
    mongo_db = None
    try:
        import motor.motor_asyncio
        mongo_client = motor.motor_asyncio.AsyncIOMotorClient(settings.MONGODB_URL)
        mongo_db = mongo_client.get_default_database()
        logger.info("MongoDB 연결 확인")
    except Exception as e:
        logger.warning("MongoDB 연결 실패 (MongoDB 없이 실행): %s", e)

    async with AsyncSessionLocal() as db_session:
        ingest_svc = IoTIngestService(db=db_session, redis=redis, mongo_db=mongo_db)
        logger.info("IoT Simulator 시작 — Ctrl+C로 종료")
        await iot_polling_loop(ingest_svc)


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        logger.info("IoT Simulator 종료")
