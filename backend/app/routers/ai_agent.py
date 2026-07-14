from datetime import datetime, timezone
from uuid import UUID
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.redis import get_redis
from app.core.security import get_current_user
from app.models.ai_agent import AIQueryHistory, AIRecommendation
from app.models.user import User
from app.schemas.ai_agent_schema import (
    QueryRequest,
    QueryResponse,
    FeedbackRequest,
)
from app.services.ai_agent_service import ai_agent_service

router = APIRouter(prefix="/api/v1/ai-agent", tags=["m9-ai-agent"])

# ── Mock 데이터 (Phase 9에서 실 DB/ML 연동) ──────────────────────────────────

_NOW = lambda: datetime.now(timezone.utc).isoformat()

MOCK_ANALYSIS_RESULTS = [
    {
        "id": "analysis-001",
        "severity": "warning",
        "title": "용접 공정 불량률 상승 감지",
        "description": "최근 3일간 용접 공정 불량률이 2.1% → 2.6%로 증가했습니다. 전처리 조건 점검이 필요합니다.",
        "related_module": "m5",
        "chart_data": None,
        "created_at": "2026-06-08T08:00:00+00:00",
    },
    {
        "id": "analysis-002",
        "severity": "info",
        "title": "입고 재고 STS304 적정 수준 유지",
        "description": "현재 STS304 재고량 2,850kg. 다음 달 수주 대비 충분한 수준입니다.",
        "related_module": "m2",
        "chart_data": None,
        "created_at": "2026-06-08T07:00:00+00:00",
    },
    {
        "id": "analysis-003",
        "severity": "critical",
        "title": "프레스 #1 가동 중단 7일 초과",
        "description": "프레스 #1 설비가 7일 이상 가동되지 않았습니다. 즉각 점검이 필요합니다.",
        "related_module": "m5",
        "chart_data": None,
        "created_at": "2026-06-08T06:00:00+00:00",
    },
]

MOCK_DECISIONS = [
    {
        "id": "decision-001",
        "subject": "LOT-202606-WL-012 출하 가능 여부",
        "reasoning": "품질 검사 결과 용접부 기공 불량 3건 발견. 기준치(5건) 이하이나 주요 구조 부위에 집중.",
        "recommendation": "부분 재검사 실시 후 출하 결정 권장",
        "confidence_score": 0.78,
        "related_lot": "LOT-202606-WL-012",
        "created_at": "2026-06-08T09:00:00+00:00",
    },
    {
        "id": "decision-002",
        "subject": "ORD-2026042 납기 준수 가능 여부",
        "reasoning": "현재 용접 공정 진행률 70%, 남은 기간 2일. 잔여 공정(도장, 검사) 소요 시간 약 1.5일 예상.",
        "recommendation": "추가 인력 투입 시 납기 준수 가능. 야간 작업 승인 요청 권장.",
        "confidence_score": 0.65,
        "related_lot": None,
        "created_at": "2026-06-08T08:30:00+00:00",
    },
]


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/query", response_model=QueryResponse)
async def query_ai(
    request: QueryRequest,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
    current_user: User = Depends(get_current_user),
):
    """자연어 질의 → Mock RAG 응답 + Redis 세션 컨텍스트 + DB 히스토리 저장"""
    return await ai_agent_service.query(db, redis, str(current_user.id), request)


@router.get("/analysis")
async def get_analysis_results(
    _: User = Depends(get_current_user),
):
    """AI 분석 결과 목록 (심각도 기반)"""
    return {"items": MOCK_ANALYSIS_RESULTS, "total": len(MOCK_ANALYSIS_RESULTS)}


@router.get("/decisions")
async def get_decisions(
    _: User = Depends(get_current_user),
):
    """AI 판단 지원 목록 (신뢰도 포함)"""
    return {"items": MOCK_DECISIONS, "total": len(MOCK_DECISIONS)}


@router.get("/recommendations")
async def get_recommendations(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """AI 추천 목록 (dismissed 제외, DB 우선 / 없으면 Mock 반환)"""
    result = await db.scalars(
        select(AIRecommendation)
        .where(AIRecommendation.status != "dismissed")
        .order_by(AIRecommendation.created_at.desc())
    )
    items = result.all()

    # DB에 데이터가 없으면 Mock 반환
    if not items:
        mock_items = [
            {
                "id": "rec-001",
                "type": "maintenance",
                "priority": "high",
                "title": "프레스 #1 예방 정비 권장",
                "description": "최근 7일 가동률 0% — 즉각 점검이 필요합니다.",
                "related_module": "m5",
                "suggested_actions": [{"action": "정비팀 배정", "expected_impact": "2일 내 복구 가능"}],
                "status": "pending",
            },
            {
                "id": "rec-002",
                "type": "quality_improvement",
                "priority": "medium",
                "title": "용접 전처리 표준 강화",
                "description": "기공 불량 발생 빈도 증가. 전처리 세척 시간 연장 권장.",
                "related_module": "m5",
                "suggested_actions": [{"action": "세척 시간 10분 → 15분", "expected_impact": "불량률 0.3% 감소 예상"}],
                "status": "pending",
            },
        ]
        return {"items": mock_items, "total": len(mock_items)}

    return {
        "items": [
            {
                "id": str(item.id),
                "type": item.type,
                "priority": item.priority,
                "title": item.title,
                "description": item.description,
                "related_module": item.related_module,
                "suggested_actions": item.suggested_actions or [],
                "status": item.status,
            }
            for item in items
        ],
        "total": len(items),
    }


@router.get("/history")
async def get_history(
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """사용자별 질의 이력 (페이지네이션)"""
    offset = (page - 1) * size

    total_q = select(func.count(AIQueryHistory.id)).where(
        AIQueryHistory.user_id == current_user.id
    )
    total = (await db.execute(total_q)).scalar() or 0

    result = await db.scalars(
        select(AIQueryHistory)
        .where(AIQueryHistory.user_id == current_user.id)
        .order_by(AIQueryHistory.created_at.desc())
        .offset(offset)
        .limit(size)
    )
    items = result.all()

    return {
        "items": [
            {
                "id": str(item.id),
                "query_text": item.query_text,
                "response_text": item.response_text,
                "confidence_score": item.confidence_score,
                "feedback": item.feedback,
                "module_context": item.module_context or [],
                "sources": item.sources or [],
                "created_at": item.created_at.isoformat() if item.created_at else None,
            }
            for item in items
        ],
        "total": total,
        "page": page,
        "size": size,
    }


@router.post("/history/{query_id}/feedback")
async def submit_feedback(
    query_id: UUID,
    data: FeedbackRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """질의 피드백 (up / down)"""
    history = await db.get(AIQueryHistory, query_id)
    if not history or str(history.user_id) != str(current_user.id):
        raise HTTPException(status_code=403, detail="접근 권한이 없습니다.")
    history.feedback = data.feedback
    await db.commit()
    return {"status": "ok", "query_id": str(query_id), "feedback": data.feedback}
