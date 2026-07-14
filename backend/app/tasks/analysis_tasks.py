"""M3 — Celery 비동기 AI 도면 분석 Task"""
from __future__ import annotations

import asyncio
import uuid
from datetime import datetime, timezone

from app.tasks import celery_app
from app.adapters.cad_analyzer import get_cad_analyzer


@celery_app.task(
    name="app.tasks.analysis_tasks.analyze_drawing",
    bind=True,
    max_retries=3,
    default_retry_delay=10,
)
def analyze_drawing(self, drawing_id: str, job_id: str):
    """
    CAD 도면 비동기 분석 Task.
    - MockCADAnalyzer 를 통해 3단계 시뮬레이션 실행
    - 진행 상태를 MongoDB analysis_steps 컬렉션에 기록
    - 결과 Feature 를 MongoDB features 컬렉션에 저장
    - PostgreSQL drawing.status, analysis_job.status 업데이트
    """
    asyncio.run(_run_analysis(self, drawing_id, job_id))


async def _run_analysis(task, drawing_id: str, job_id: str):
    """비동기 분석 실행 본체"""
    from app.core.config import settings

    # MongoDB 연결
    try:
        import motor.motor_asyncio
        mongo_client = motor.motor_asyncio.AsyncIOMotorClient(settings.MONGODB_URL)
        db_mongo = mongo_client.get_default_database()
    except Exception:
        mongo_client = None
        db_mongo = None

    # PostgreSQL 연결
    try:
        from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
        from sqlalchemy import text as sa_text
        engine = create_async_engine(settings.DATABASE_URL)
    except Exception:
        engine = None

    async def _update_mongo_step(step_name: str, status: str, progress: int):
        if db_mongo is None:
            return
        await db_mongo.analysis_steps.update_one(
            {"job_id": job_id, "steps.name": step_name},
            {"$set": {
                "steps.$.status": status,
                "steps.$.progress": progress,
            }},
        )

    async def progress_callback(step_name: str, progress: int):
        status = "running" if progress < 100 else "done"
        await _update_mongo_step(step_name, status, progress)

        # analysis_jobs 전체 진행률 계산 (단순 추정)
        _STEP_NAMES = ["autodesk_parse", "yolo_detect", "ocr_extract", "feature_refine"]
        try:
            step_idx = _STEP_NAMES.index(step_name)
        except ValueError:
            step_idx = 0
        overall = int(((step_idx * 100) + progress) / len(_STEP_NAMES))

        if db_mongo:
            await db_mongo.analysis_steps.update_one(
                {"job_id": job_id},
                {"$set": {"overall_progress": overall}},
            )
        if engine:
            try:
                async with AsyncSession(engine) as session:
                    await session.execute(
                        sa_text(
                            "UPDATE drawing_analysis_jobs "
                            "SET overall_progress = :p "
                            "WHERE id = :id"
                        ),
                        {"p": overall, "id": job_id},
                    )
                    await session.commit()
            except Exception:
                pass

    # 분석 상태 초기화
    if db_mongo:
        await db_mongo.analysis_steps.update_one(
            {"job_id": job_id},
            {"$set": {
                "status": "running",
                "overall_progress": 0,
                "started_at": datetime.now(tz=timezone.utc),
            }},
            upsert=True,
        )

    # DB에 started_at 기록
    if engine:
        try:
            async with AsyncSession(engine) as session:
                await session.execute(
                    sa_text(
                        "UPDATE drawing_analysis_jobs "
                        "SET status='running', started_at=NOW() "
                        "WHERE id = :id"
                    ),
                    {"id": job_id},
                )
                await session.commit()
        except Exception:
            pass

    try:
        # Adapter 실행
        analyzer = get_cad_analyzer()
        result = await analyzer.analyze(
            file_key=drawing_id,
            drawing_id=drawing_id,
            job_id=job_id,
            progress_callback=progress_callback,
        )

        # MongoDB features 저장
        if db_mongo and result.get("features"):
            await db_mongo.features.insert_many(result["features"])

        # PostgreSQL drawing.status = 'done', job.status = 'done'
        if engine:
            async with AsyncSession(engine) as session:
                await session.execute(
                    sa_text(
                        "UPDATE drawings SET status='done', updated_at=NOW() WHERE id=:id"
                    ),
                    {"id": drawing_id},
                )
                await session.execute(
                    sa_text(
                        "UPDATE drawing_analysis_jobs "
                        "SET status='done', overall_progress=100, completed_at=NOW() "
                        "WHERE id=:id"
                    ),
                    {"id": job_id},
                )
                await session.commit()

        # MongoDB 완료 상태
        if db_mongo:
            await db_mongo.analysis_steps.update_one(
                {"job_id": job_id},
                {"$set": {
                    "status": "done",
                    "overall_progress": 100,
                    "completed_at": datetime.now(tz=timezone.utc),
                }},
            )

    except Exception as exc:
        err_msg = str(exc)
        if db_mongo:
            await db_mongo.analysis_steps.update_one(
                {"job_id": job_id},
                {"$set": {"status": "failed", "error_message": err_msg}},
            )
        if engine:
            try:
                async with AsyncSession(engine) as session:
                    await session.execute(
                        sa_text(
                            "UPDATE drawing_analysis_jobs "
                            "SET status='failed', error_message=:msg "
                            "WHERE id=:id"
                        ),
                        {"msg": err_msg, "id": job_id},
                    )
                    await session.commit()
            except Exception:
                pass
        raise task.retry(exc=exc)

    finally:
        if mongo_client:
            mongo_client.close()
        if engine:
            await engine.dispose()


# ── Fallback: Celery 없이 직접 비동기 실행 ────────────────────────────────────

async def run_analysis_async(drawing_id: str, job_id: str):
    """
    Celery 워커가 없는 환경에서 직접 호출되는 비동기 분석 함수.
    FastAPI lifespan 내에서 asyncio.create_task() 로 실행된다.
    """
    try:
        await _run_analysis(None, drawing_id, job_id)
    except Exception:
        pass  # fallback 실행이므로 예외는 무시 (로깅만)
