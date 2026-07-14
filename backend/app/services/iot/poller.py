"""IoT 폴링 루프 — FastAPI lifespan에서 asyncio.create_task()로 실행

설비 8대를 1초 주기로 폴링하고 ingest_service를 통해
Redis Pub/Sub 발행 + PostgreSQL 적재를 수행한다.
"""
import asyncio
import logging

from app.services.iot.mock_adapter import MockPLCAdapter, EQUIPMENT_REGISTER_MAP
from app.services.iot.ingest_service import IoTIngestService

logger = logging.getLogger(__name__)
POLL_INTERVAL = 1.0  # 초


async def iot_polling_loop(ingest_service: IoTIngestService) -> None:
    """FastAPI lifespan에서 create_task()로 실행되는 무한 루프"""
    adapter = MockPLCAdapter()
    await adapter.connect()
    logger.info("IoT MockPLCAdapter connected — polling %d equipment", len(EQUIPMENT_REGISTER_MAP))

    while True:
        try:
            readings = []
            for equip_id in EQUIPMENT_REGISTER_MAP:
                try:
                    reading = await adapter.read_registers(equip_id)
                    readings.append(reading)
                except Exception as e:
                    logger.warning("read_registers failed for %s: %s", equip_id, e)

            if readings:
                await ingest_service.process_batch(readings)

        except asyncio.CancelledError:
            logger.info("IoT polling loop cancelled — shutting down")
            await adapter.disconnect()
            break
        except Exception as e:
            logger.error("IoT polling loop error: %s", e, exc_info=True)

        await asyncio.sleep(POLL_INTERVAL)
