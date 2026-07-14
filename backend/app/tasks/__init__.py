"""Celery 앱 인스턴스 — M3 비동기 AI 분석 작업"""
from celery import Celery
from app.core.config import settings

celery_app = Celery(
    "kd-mes-tasks",
    broker=getattr(settings, "CELERY_BROKER_URL", "redis://localhost:6381/0"),
    backend=getattr(settings, "CELERY_RESULT_BACKEND", "redis://localhost:6381/1"),
    include=["app.tasks.analysis_tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    task_routes={
        "app.tasks.analysis_tasks.analyze_drawing": {"queue": "analysis"},
    },
)
