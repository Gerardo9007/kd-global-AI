import asyncio
import time
import uuid
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.core.database import get_db, AsyncSessionLocal
from app.core.redis import get_redis, close_redis
from app.routers import auth, dashboard, alarms, stub, quotation, kpi as kpi_router
from app.routers import dashboard_router as dashboard_router_v2
from app.routers import inventory as inventory_router
from app.routers import admin as admin_router
from app.routers import equipment as equipment_router
from app.routers.equipment import ws_router as equipment_ws_router
from app.routers import process_records as process_records_router
from app.routers import equipment_alarms as equipment_alarms_router
from app.routers import iot_internal as iot_internal_router
from app.routers import m4 as m4_router
from app.routers import m3 as m3_router
from app.routers import m5 as m5_router
from app.routers import master as master_router
from app.routers import data_mgmt as data_mgmt_router
from app.routers import ai_agent as ai_agent_router
from app.ws import alarms as ws_alarms

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("kd-mes")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 시작 시 Redis 연결 확인
    redis = await get_redis()
    await redis.ping()
    logger.info("Redis 연결 확인")

    # IoT 폴링 루프 시작 (asyncio.create_task)
    iot_task = None
    try:
        from app.services.iot.poller import iot_polling_loop
        from app.services.iot.ingest_service import IoTIngestService
        import motor.motor_asyncio

        # MongoDB 연결 (선택적)
        mongo_db = None
        try:
            mongo_client = motor.motor_asyncio.AsyncIOMotorClient(settings.MONGODB_URL)
            mongo_db = mongo_client.get_default_database()
        except Exception as e:
            logger.warning("MongoDB 연결 실패 (IoT ingest without MongoDB): %s", e)

        # IoT Ingest 서비스 생성 (별도 DB 세션)
        async def start_iot_loop():
            async with AsyncSessionLocal() as db_session:
                ingest_svc = IoTIngestService(db=db_session, redis=redis, mongo_db=mongo_db)
                await iot_polling_loop(ingest_svc)

        iot_task = asyncio.create_task(start_iot_loop())
        logger.info("IoT 폴링 루프 시작")
    except Exception as e:
        logger.error("IoT 폴링 루프 시작 실패: %s", e, exc_info=True)

    yield

    # 종료 시 IoT 태스크 취소
    if iot_task and not iot_task.done():
        iot_task.cancel()
        try:
            await iot_task
        except asyncio.CancelledError:
            pass
        logger.info("IoT 폴링 루프 종료")

    await close_redis()


app = FastAPI(
    title="KD Global Tec MES API",
    version="1.0.0",
    description="제조AI 특화 스마트공장 MES — FastAPI Backend",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def log_requests(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
    start = time.time()
    response = await call_next(request)
    duration_ms = round((time.time() - start) * 1000, 1)
    logger.info(f"[{request_id}] {request.method} {request.url.path} {response.status_code} {duration_ms}ms")
    response.headers["X-Request-ID"] = request_id
    return response


# 라우터 등록
app.include_router(auth.router,                    prefix="/api/v1/auth",      tags=["auth"])
app.include_router(dashboard.router,               prefix="/api/v1/dashboard", tags=["dashboard"])
app.include_router(alarms.router,                  prefix="/api/v1",           tags=["alarms"])
app.include_router(stub.router,                    prefix="/api/v1",           tags=["modules"])
app.include_router(quotation.router,               prefix="/api/v1",           tags=["m3-quotation"])

# M6 관리자
app.include_router(admin_router.router,            prefix="/api/v1/admin",     tags=["m6-admin"])

# M2 입고재고관리
app.include_router(inventory_router.router,        prefix="/api/v1/inventory", tags=["m2-inventory"])

# M3 수주견적AI관리
app.include_router(m3_router.router,               prefix="/api/v1/quotation", tags=["m3-quotation-v2"])

# M4 출하물류관리
app.include_router(m4_router.router,               prefix="/api/v1",           tags=["m4-shipment"])
app.include_router(m4_router.router,               prefix="/api/v1/shipment",  tags=["m4-shipment-v2"])

# M5 공정관리 (v2)
app.include_router(m5_router.router,               prefix="/api/v1/process",   tags=["m5-process"])

# M5 공정관리 / IoT
app.include_router(process_records_router.router,  prefix="/api/v1",           tags=["m5-process-records"])
app.include_router(equipment_router.router,        prefix="/api/v1",           tags=["m5-equipment"])
app.include_router(equipment_alarms_router.router, prefix="/api/v1",           tags=["m5-alarms"])
app.include_router(iot_internal_router.router,     prefix="/internal",         tags=["iot-internal"])

# M1 AI 대시보드 (v2 — 실데이터 라우터)
app.include_router(dashboard_router_v2.router)

# M10 KPI 관리
app.include_router(kpi_router.router)

# M7 기준정보관리
app.include_router(master_router.router,           prefix="/api/v1/master",    tags=["m7-master"])

# M8 데이터관리
app.include_router(data_mgmt_router.router)

# M9 AI Agent 통합관리
app.include_router(ai_agent_router.router)

# WebSocket
app.include_router(ws_alarms.router,               tags=["websocket"])
app.include_router(equipment_ws_router,            tags=["websocket-equipment"])


@app.get("/health")
async def health():
    return {"status": "ok", "service": "kd-mes-api"}
