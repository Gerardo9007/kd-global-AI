# Design: m9-ai-agent
> KD Global Tec MES — M9 AI Agent 통합관리 구현 설계
> 작성일: 2026-06-08 | Plan 기반

---

## 구현 체크리스트 (17 Steps)

- [ ] Step 1: DB 마이그레이션 — 012_m9_ai_agent.py
- [ ] Step 2: ORM 모델 — backend/app/models/ai_agent.py
- [ ] Step 3: Pydantic 스키마 — backend/app/schemas/ai_agent_schema.py
- [ ] Step 4: Mock RAG 서비스 — backend/app/services/ai_agent_service.py
- [ ] Step 5: 라우터 — backend/app/routers/ai_agent.py (6 EP)
- [ ] Step 6: main.py에 ai_agent 라우터 등록
- [ ] Step 7: MSW Mock 데이터 — mocks/data/ai-agent.json
- [ ] Step 8: MSW 핸들러 — mocks/handlers/ai-agent.ts
- [ ] Step 9: 서비스 레이어 — lib/api/endpoints/ai-agent.ts
- [ ] Step 10: UnifiedChat 컴포넌트 (채팅 UI)
- [ ] Step 11: AnalysisResultCard 컴포넌트
- [ ] Step 12: DecisionCard 컴포넌트
- [ ] Step 13: RecommendationList 컴포넌트
- [ ] Step 14: QueryHistoryTable 컴포넌트
- [ ] Step 15: /ai-agent/unified-query 페이지
- [ ] Step 16: /ai-agent/analysis, /decision-support, /recommendations 페이지
- [ ] Step 17: /ai-agent/query-history 페이지

---

## 파일 구조

```
backend/
  alembic/versions/012_m9_ai_agent.py
  app/
    models/ai_agent.py
    schemas/ai_agent_schema.py
    services/ai_agent_service.py      (Mock RAG)
    routers/ai_agent.py               (신규)
    main.py                           (수정)

frontend/src/
  mocks/
    data/ai-agent.json
    handlers/ai-agent.ts
    browser.ts                        (수정)
  lib/api/endpoints/ai-agent.ts
  components/mes/ai-agent/
    UnifiedChat.tsx
    AnalysisResultCard.tsx
    DecisionCard.tsx
    RecommendationList.tsx
    QueryHistoryTable.tsx
  app/(dashboard)/ai-agent/
    unified-query/page.tsx
    analysis/page.tsx
    decision-support/page.tsx
    recommendations/page.tsx
    query-history/page.tsx
```

---

## Step 1: DB 마이그레이션 (012_m9_ai_agent.py)

```python
# ai_query_history 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("user_id", UUID, ForeignKey("users.id"), nullable=False)
Column("query_text", Text, nullable=False)
Column("response_text", Text)
Column("module_context", JSONB)         # ["m2", "m5"] — 참조된 모듈
Column("sources", JSONB)                # RAG 참조 소스 목록
Column("confidence_score", Float)
Column("feedback", String(10))          # up / down / null
Column("created_at", TIMESTAMP(timezone=True), server_default="NOW()")

# ai_recommendations 테이블
Column("id", UUID, primary_key=True, server_default="gen_random_uuid()")
Column("type", String(50))              # process_optimization / quality_improvement / maintenance
Column("priority", String(20))          # high / medium / low
Column("title", String(300), nullable=False)
Column("description", Text)
Column("related_module", String(20))
Column("suggested_actions", JSONB)      # [{action, expected_impact}]
Column("status", String(20), default="pending")  # pending / applied / dismissed
Column("created_at", TIMESTAMP(timezone=True), server_default="NOW()")
Column("updated_at", TIMESTAMP(timezone=True), onupdate="NOW()")

# Redis 대화 컨텍스트: key = ai_session:{user_id}, TTL 30분
```

---

## Step 2: ORM 모델 (ai_agent.py)

```python
class AIQueryHistory(Base):
    __tablename__ = "ai_query_history"
    id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    query_text = Column(Text, nullable=False)
    response_text = Column(Text)
    module_context = Column(JSONB)
    sources = Column(JSONB)
    confidence_score = Column(Float)
    feedback = Column(String(10))
    created_at = Column(TIMESTAMP(timezone=True), server_default=text("NOW()"))

class AIRecommendation(Base):
    __tablename__ = "ai_recommendations"
    id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    type = Column(String(50))
    priority = Column(String(20))
    title = Column(String(300), nullable=False)
    description = Column(Text)
    related_module = Column(String(20))
    suggested_actions = Column(JSONB)
    status = Column(String(20), default="pending")
    created_at = Column(TIMESTAMP(timezone=True), server_default=text("NOW()"))
    updated_at = Column(TIMESTAMP(timezone=True), onupdate=text("NOW()"))
```

---

## Step 3: Pydantic 스키마 (ai_agent_schema.py)

```python
class QueryRequest(BaseModel):
    query: str
    module_filter: Optional[List[str]] = None   # 질의 범위 제한
    lot_filter: Optional[str] = None
    session_id: Optional[str] = None

class QueryResponse(BaseModel):
    query_id: str
    answer: str
    sources: List[Dict[str, Any]]               # [{module, record_id, excerpt}]
    confidence_score: float                     # 0.0 ~ 1.0
    suggested_actions: List[str]
    module_context: List[str]
    created_at: datetime

class AnalysisResult(BaseModel):
    id: str
    severity: str                               # critical / warning / info
    title: str
    description: str
    related_module: str
    chart_data: Optional[Dict[str, Any]]
    created_at: datetime

class DecisionItem(BaseModel):
    id: str
    subject: str                                # 판단 대상 (예: LOT-2026045 출하 가능 여부)
    reasoning: str                              # AI 판단 근거
    recommendation: str                         # 권고 액션
    confidence_score: float
    related_lot: Optional[str]
    created_at: datetime

class RecommendationItem(BaseModel):
    id: str
    type: str
    priority: str
    title: str
    description: str
    related_module: str
    suggested_actions: List[Dict[str, str]]
    status: str

class FeedbackRequest(BaseModel):
    feedback: Literal["up", "down"]
```

---

## Step 4: Mock RAG 서비스 (ai_agent_service.py)

```python
class AIAgentService:
    """
    Phase 6: Mock RAG 응답 구조 설계
    Phase 9에서 실제 LangChain + LLM(GPT-4o 또는 Claude) 연동
    """

    # 키워드 기반 Mock 응답 매핑
    MOCK_RESPONSES = {
        "납기": {
            "answer": "현재 납기 지연 위험 주문이 2건 있습니다. ORD-2026042(현대중공업, D-2)과 ORD-2026039(포스코, D-1)입니다. ORD-2026042는 용접 공정이 목표 대비 70% 진행 중으로 추가 인력 배치가 필요합니다.",
            "sources": [{"module": "m4", "record_id": "ORD-2026042", "excerpt": "납기일: 2026-06-10, 진행률: 70%"}],
            "confidence_score": 0.92,
            "suggested_actions": ["ORD-2026042 용접팀 추가 투입", "납기 협의 검토"]
        },
        "불량": {
            "answer": "최근 7일 불량률은 2.1%로 기준치(3.0%) 이하입니다. 단, 용접 공정에서 기공 결함이 지난주 대비 0.5% 증가했습니다. LOT-202606-WL-012의 불량 원인을 파악하는 것을 권장합니다.",
            "sources": [{"module": "m5", "record_id": "LOT-202606-WL-012", "excerpt": "용접부 기공 불량 3건"}],
            "confidence_score": 0.88,
            "suggested_actions": ["LOT-202606-WL-012 불량 원인 분석", "용접 전처리 표준 재확인"]
        },
        "lot": {
            "answer": "LOT 이력을 조회합니다. 입고 → 공정 → 품질검사 → 출하 순서로 이력을 확인할 수 있습니다.",
            "sources": [],
            "confidence_score": 0.95,
            "suggested_actions": []
        },
        "default": {
            "answer": "질의를 분석 중입니다. 더 구체적인 정보를 제공하면 더 정확한 답변을 드릴 수 있습니다. (예: 특정 LOT번호, 날짜 범위, 공정명)",
            "sources": [],
            "confidence_score": 0.5,
            "suggested_actions": ["질의 범위를 좁혀 재시도"]
        }
    }

    async def query(self, db: AsyncSession, redis: Redis,
                    user_id: str, request: QueryRequest) -> QueryResponse:
        # Redis 대화 컨텍스트 조회
        session_key = f"ai_session:{user_id}"
        context = await redis.get(session_key)
        context_data = json.loads(context) if context else {"history": []}

        # Mock RAG: 키워드 매칭
        query_lower = request.query.lower()
        response_data = self.MOCK_RESPONSES["default"]
        for keyword, data in self.MOCK_RESPONSES.items():
            if keyword != "default" and keyword in query_lower:
                response_data = data
                break

        # LOT 번호 추출 (정규식)
        lot_match = re.search(r'LOT-\d{6}-[A-Z]+-\d{3}', request.query)
        if lot_match:
            response_data = {**self.MOCK_RESPONSES["lot"],
                             "answer": f"LOT {lot_match.group()} 이력을 조회합니다: 입고(2026-06-01) → 레이저커팅(2026-06-02) → 용접(2026-06-03, 품질: 합격) → 출하 예정(2026-06-10)"}

        # 히스토리 저장
        history = AIQueryHistory(
            user_id=user_id, query_text=request.query,
            response_text=response_data["answer"],
            module_context=response_data.get("module_context", []),
            sources=response_data["sources"],
            confidence_score=response_data["confidence_score"]
        )
        db.add(history)
        await db.commit()
        await db.refresh(history)

        # Redis 컨텍스트 갱신 (TTL 30분)
        context_data["history"].append({
            "query": request.query,
            "answer": response_data["answer"]
        })
        await redis.setex(session_key, 1800, json.dumps(context_data))

        return QueryResponse(
            query_id=str(history.id),
            answer=response_data["answer"],
            sources=response_data["sources"],
            confidence_score=response_data["confidence_score"],
            suggested_actions=response_data["suggested_actions"],
            module_context=[],
            created_at=history.created_at
        )
```

---

## Step 5: 라우터 (ai_agent.py) — 6 엔드포인트

```python
router = APIRouter(prefix="/api/v1/ai-agent", tags=["ai-agent"])

@router.post("/query", response_model=QueryResponse)
async def query(request: QueryRequest, current_user=Depends(get_current_user), ...):
    return await ai_agent_service.query(db, redis, str(current_user.id), request)

@router.get("/analysis")
async def get_analysis_results(db=Depends(get_db)):
    # Mock 분석 결과 반환 (실제 DB 또는 하드코딩)
    return {"items": MOCK_ANALYSIS_RESULTS, "total": len(MOCK_ANALYSIS_RESULTS)}

@router.get("/decisions")
async def get_decisions(db=Depends(get_db)):
    return {"items": MOCK_DECISIONS, "total": len(MOCK_DECISIONS)}

@router.get("/recommendations")
async def get_recommendations(db=Depends(get_db)):
    result = await db.scalars(
        select(AIRecommendation).where(AIRecommendation.status != "dismissed")
        .order_by(AIRecommendation.priority, AIRecommendation.created_at.desc())
    )
    return {"items": result.all()}

@router.get("/history")
async def get_history(current_user=Depends(get_current_user), page: int=1, size: int=20, ...):
    result = await db.scalars(
        select(AIQueryHistory).where(AIQueryHistory.user_id == current_user.id)
        .order_by(AIQueryHistory.created_at.desc())
        .offset((page-1)*size).limit(size)
    )
    return {"items": result.all()}

@router.post("/history/{query_id}/feedback")
async def submit_feedback(query_id: UUID, data: FeedbackRequest,
                          current_user=Depends(get_current_user), ...):
    history = await db.get(AIQueryHistory, query_id)
    if not history or str(history.user_id) != str(current_user.id):
        raise HTTPException(403)
    history.feedback = data.feedback
    await db.commit()
    return {"status": "ok"}
```

---

## Step 10: UnifiedChat 컴포넌트

```typescript
// components/mes/ai-agent/UnifiedChat.tsx
'use client'
interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  sources?: Source[]
  confidence?: number
  suggestedActions?: string[]
  timestamp: Date
}

export function UnifiedChat() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  const send = async () => {
    if (!input.trim() || isLoading) return
    const userMsg: Message = { id: Date.now().toString(), role: 'user',
      content: input, timestamp: new Date() }
    setMessages(prev => [...prev, userMsg])
    setInput('')
    setIsLoading(true)

    try {
      const res = await aiAgentApi.query({ query: userMsg.content })
      const assistantMsg: Message = {
        id: res.query_id, role: 'assistant', content: res.answer,
        sources: res.sources, confidence: res.confidence_score,
        suggestedActions: res.suggested_actions, timestamp: new Date()
      }
      setMessages(prev => [...prev, assistantMsg])
    } finally {
      setIsLoading(false)
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }

  return (
    <div className="flex flex-col h-full">
      {/* 메시지 목록 */}
      <div className="flex-1 overflow-y-auto space-y-4 p-4">
        {messages.length === 0 && (
          <div className="text-center text-gray-400 py-12">
            <p className="text-lg">공장 현황을 자연어로 질문하세요</p>
            <div className="mt-4 space-y-2 text-sm">
              {EXAMPLE_QUERIES.map((q, i) => (
                <button key={i} onClick={() => setInput(q)}
                  className="block mx-auto text-blue-600 hover:underline">{q}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map(msg => (
          <ChatBubble key={msg.id} message={msg} />
        ))}
        {isLoading && <TypingIndicator />}
        <div ref={bottomRef} />
      </div>
      {/* 입력 영역 */}
      <div className="border-t p-4 flex gap-3">
        <Input value={input} onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
          placeholder="질문을 입력하세요 (예: 이번 주 납기 지연 위험 주문은?)"
          className="flex-1" disabled={isLoading} />
        <Button onClick={send} disabled={isLoading || !input.trim()}>
          전송
        </Button>
      </div>
    </div>
  )
}

const EXAMPLE_QUERIES = [
  "오늘 납기 위험 주문 있어?",
  "이번 달 불량률 어때?",
  "설비 중에 점검 필요한 거 있어?",
]
```

---

## Step 11: AnalysisResultCard 컴포넌트

```typescript
// components/mes/ai-agent/AnalysisResultCard.tsx
export function AnalysisResultCard({ item }: { item: AnalysisResult }) {
  const severityConfig = {
    critical: { bg: 'bg-red-50', border: 'border-red-200', badge: 'destructive' },
    warning:  { bg: 'bg-yellow-50', border: 'border-yellow-200', badge: 'warning' },
    info:     { bg: 'bg-blue-50', border: 'border-blue-200', badge: 'info' },
  } as const
  const cfg = severityConfig[item.severity as keyof typeof severityConfig]

  return (
    <div className={cn('rounded-lg border p-4', cfg.bg, cfg.border)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <StatusBadge status={item.severity} />
            <span className="text-xs text-gray-500">모듈: {item.related_module.toUpperCase()}</span>
          </div>
          <h3 className="font-semibold text-gray-900">{item.title}</h3>
          <p className="text-sm text-gray-600 mt-1">{item.description}</p>
        </div>
        {item.chart_data && <MiniChart data={item.chart_data} />}
      </div>
      <div className="mt-3 text-xs text-gray-400">{formatRelativeTime(item.created_at)}</div>
    </div>
  )
}
```

---

## Step 12: DecisionCard 컴포넌트

```typescript
// components/mes/ai-agent/DecisionCard.tsx
export function DecisionCard({ item }: { item: DecisionItem }) {
  const confidenceColor = item.confidence_score >= 0.8 ? 'text-green-600' :
                          item.confidence_score >= 0.6 ? 'text-yellow-600' : 'text-red-600'
  return (
    <div className="bg-white rounded-lg border p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{item.subject}</h3>
        <span className={cn("text-sm font-bold", confidenceColor)}>
          신뢰도 {Math.round(item.confidence_score * 100)}%
        </span>
      </div>
      <div>
        <p className="text-xs text-gray-500 mb-1">판단 근거</p>
        <p className="text-sm text-gray-700">{item.reasoning}</p>
      </div>
      <div>
        <p className="text-xs text-gray-500 mb-1">권고 액션</p>
        <p className="text-sm font-medium text-blue-700">{item.recommendation}</p>
      </div>
      {item.related_lot && (
        <Link href={`/inventory?lot=${item.related_lot}`}
          className="text-xs text-blue-500 hover:underline">
          LOT {item.related_lot} 상세 보기 →
        </Link>
      )}
    </div>
  )
}
```

---

## Step 13: RecommendationList 컴포넌트

```typescript
// components/mes/ai-agent/RecommendationList.tsx
const priorityConfig = {
  high:   { label: '높음', className: 'bg-red-100 text-red-700' },
  medium: { label: '중간', className: 'bg-yellow-100 text-yellow-700' },
  low:    { label: '낮음', className: 'bg-gray-100 text-gray-600' },
}

export function RecommendationList({ items, onStatusChange }:
  { items: RecommendationItem[], onStatusChange: (id: string, status: string) => void }) {
  return (
    <div className="space-y-3">
      {items.map(item => (
        <div key={item.id} className="bg-white rounded-lg border p-4">
          <div className="flex items-center gap-2 mb-2">
            <span className={cn("text-xs px-2 py-1 rounded-full font-medium",
              priorityConfig[item.priority as keyof typeof priorityConfig]?.className)}>
              {priorityConfig[item.priority as keyof typeof priorityConfig]?.label}
            </span>
            <span className="text-xs text-gray-400">{item.related_module.toUpperCase()}</span>
          </div>
          <h3 className="font-medium">{item.title}</h3>
          <p className="text-sm text-gray-600 mt-1">{item.description}</p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant="outline"
              onClick={() => onStatusChange(item.id, 'applied')}>적용</Button>
            <Button size="sm" variant="ghost"
              onClick={() => onStatusChange(item.id, 'dismissed')}>무시</Button>
          </div>
        </div>
      ))}
    </div>
  )
}
```

---

## Step 15: /ai-agent/unified-query 페이지

```typescript
// app/(dashboard)/ai-agent/unified-query/page.tsx
export default function UnifiedQueryPage() {
  return (
    <div className="h-[calc(100vh-120px)] flex flex-col">
      <PageHeader title="AI 통합 질의" description="자연어로 공장 전체 현황을 질문하세요" />
      <div className="flex-1 overflow-hidden rounded-lg border bg-white">
        <UnifiedChat />
      </div>
    </div>
  )
}
```

---

## Step 7: MSW Mock 데이터 (ai-agent.json)

```json
{
  "analysis": [
    {
      "id": "analysis-001",
      "severity": "warning",
      "title": "용접 공정 불량률 상승 감지",
      "description": "최근 3일간 용접 공정 불량률이 2.1% → 2.6%로 증가했습니다. 전처리 조건 점검이 필요합니다.",
      "related_module": "m5",
      "created_at": "2026-06-08T08:00:00Z"
    },
    {
      "id": "analysis-002",
      "severity": "info",
      "title": "입고 재고 STS304 적정 수준 유지",
      "description": "현재 STS304 재고량 2,850kg. 다음 달 수주 대비 충분한 수준입니다.",
      "related_module": "m2",
      "created_at": "2026-06-08T07:00:00Z"
    }
  ],
  "decisions": [
    {
      "id": "decision-001",
      "subject": "LOT-202606-WL-012 출하 가능 여부",
      "reasoning": "품질 검사 결과 용접부 기공 불량 3건 발견. 기준치(5건) 이하이나 주요 구조 부위에 집중.",
      "recommendation": "부분 재검사 실시 후 출하 결정 권장",
      "confidence_score": 0.78,
      "related_lot": "LOT-202606-WL-012",
      "created_at": "2026-06-08T09:00:00Z"
    }
  ],
  "recommendations": [
    {
      "id": "rec-001",
      "type": "maintenance",
      "priority": "high",
      "title": "프레스 #1 예방 정비 권장",
      "description": "최근 7일 가동률 0% — 즉각 점검이 필요합니다.",
      "related_module": "m5",
      "suggested_actions": [{"action": "정비팀 배정", "expected_impact": "2일 내 복구 가능"}],
      "status": "pending"
    }
  ]
}
```

---

## 완료 기준 (Gap Analysis 전 자체 점검)

| 항목 | 체크 |
|------|------|
| UnifiedChat 질의→응답 흐름 완성 | ☐ |
| 질의 이력 PostgreSQL 저장 + 사용자별 조회 | ☐ |
| Redis 세션 컨텍스트 TTL 30분 적용 | ☐ |
| AnalysisResultCard 심각도 배지 표시 | ☐ |
| DecisionCard 신뢰도 점수 표시 | ☐ |
| RecommendationList 상태 변경 (적용/무시) | ☐ |
| 모든 컴포넌트 태블릿(768px) 반응형 | ☐ |
| TypeScript strict 오류 없음 | ☐ |
