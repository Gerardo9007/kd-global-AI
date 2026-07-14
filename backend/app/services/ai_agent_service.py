import json
import re
from sqlalchemy.ext.asyncio import AsyncSession
from redis.asyncio import Redis

from app.models.ai_agent import AIQueryHistory
from app.schemas.ai_agent_schema import QueryRequest, QueryResponse


class AIAgentService:
    """
    Phase 6: Mock RAG 응답 구조 설계
    Phase 9에서 실제 LangChain + LLM(GPT-4o 또는 Claude) 연동
    """

    MOCK_RESPONSES: dict = {
        "납기": {
            "answer": "현재 납기 지연 위험 주문이 2건 있습니다. ORD-2026042(현대중공업, D-2)과 ORD-2026039(포스코, D-1)입니다. ORD-2026042는 용접 공정이 목표 대비 70% 진행 중으로 추가 인력 배치가 필요합니다.",
            "sources": [{"module": "m4", "record_id": "ORD-2026042", "excerpt": "납기일: 2026-06-10, 진행률: 70%"}],
            "confidence_score": 0.92,
            "suggested_actions": ["ORD-2026042 용접팀 추가 투입", "납기 협의 검토"],
            "module_context": ["m4"],
        },
        "불량": {
            "answer": "최근 7일 불량률은 2.1%로 기준치(3.0%) 이하입니다. 단, 용접 공정에서 기공 결함이 지난주 대비 0.5% 증가했습니다. LOT-202606-WL-012의 불량 원인을 파악하는 것을 권장합니다.",
            "sources": [{"module": "m5", "record_id": "LOT-202606-WL-012", "excerpt": "용접부 기공 불량 3건"}],
            "confidence_score": 0.88,
            "suggested_actions": ["LOT-202606-WL-012 불량 원인 분석", "용접 전처리 표준 재확인"],
            "module_context": ["m5"],
        },
        "lot": {
            "answer": "LOT 이력을 조회합니다. 입고 → 공정 → 품질검사 → 출하 순서로 이력을 확인할 수 있습니다.",
            "sources": [],
            "confidence_score": 0.95,
            "suggested_actions": [],
            "module_context": [],
        },
        "재고": {
            "answer": "현재 주요 자재 재고 현황입니다. STS304: 2,850kg (적정), SUS316L: 320kg (안전재고 미달 주의), SS400: 1,200kg (적정).",
            "sources": [{"module": "m2", "record_id": "INV-SUS316L", "excerpt": "안전재고 500kg 대비 320kg 보유"}],
            "confidence_score": 0.90,
            "suggested_actions": ["SUS316L 긴급 발주 검토"],
            "module_context": ["m2"],
        },
        "설비": {
            "answer": "현재 가동 중인 설비는 12대 중 10대입니다. 프레스 #1(7일 미가동), 레이저커팅 #3(정기점검 중) 2대가 비가동 상태입니다.",
            "sources": [{"module": "m5", "record_id": "EQ-PRESS-01", "excerpt": "가동률 0% — 점검 필요"}],
            "confidence_score": 0.87,
            "suggested_actions": ["프레스 #1 정비팀 배정"],
            "module_context": ["m5"],
        },
        "default": {
            "answer": "질의를 분석 중입니다. 더 구체적인 정보를 제공하면 더 정확한 답변을 드릴 수 있습니다. (예: 특정 LOT번호, 날짜 범위, 공정명)",
            "sources": [],
            "confidence_score": 0.5,
            "suggested_actions": ["질의 범위를 좁혀 재시도"],
            "module_context": [],
        },
    }

    async def query(
        self,
        db: AsyncSession,
        redis: Redis,
        user_id: str,
        request: QueryRequest,
    ) -> QueryResponse:
        # Redis 대화 컨텍스트 조회
        session_key = f"ai_session:{user_id}"
        context_raw = await redis.get(session_key)
        context_data: dict = json.loads(context_raw) if context_raw else {"history": []}

        # Mock RAG: 키워드 매칭
        query_lower = request.query.lower()
        response_data = dict(self.MOCK_RESPONSES["default"])
        for keyword, data in self.MOCK_RESPONSES.items():
            if keyword != "default" and keyword in query_lower:
                response_data = dict(data)
                break

        # LOT 번호 추출 (정규식)
        lot_match = re.search(r"LOT-\d{6}-[A-Z]+-\d{3}", request.query)
        if lot_match:
            response_data = {
                **dict(self.MOCK_RESPONSES["lot"]),
                "answer": (
                    f"LOT {lot_match.group()} 이력을 조회합니다: "
                    "입고(2026-06-01) → 레이저커팅(2026-06-02) → "
                    "용접(2026-06-03, 품질: 합격) → 출하 예정(2026-06-10)"
                ),
            }

        # 히스토리 저장
        history = AIQueryHistory(
            user_id=user_id,
            query_text=request.query,
            response_text=response_data["answer"],
            module_context=response_data.get("module_context", []),
            sources=response_data["sources"],
            confidence_score=response_data["confidence_score"],
        )
        db.add(history)
        await db.commit()
        await db.refresh(history)

        # Redis 컨텍스트 갱신 (TTL 30분)
        context_data["history"].append(
            {"query": request.query, "answer": response_data["answer"]}
        )
        await redis.setex(session_key, 1800, json.dumps(context_data))

        return QueryResponse(
            query_id=str(history.id),
            answer=response_data["answer"],
            sources=response_data["sources"],
            confidence_score=response_data["confidence_score"],
            suggested_actions=response_data["suggested_actions"],
            module_context=response_data.get("module_context", []),
            created_at=history.created_at,
        )


ai_agent_service = AIAgentService()
