# API 명세서 — 경동글로벌텍 MES

> 작성일: 2026-05-28 | Phase 4 | FastAPI (Python 3.12)

---

## 빠른 참조

| 모듈 그룹 | 파일 | 엔드포인트 수 |
|-----------|------|--------------|
| 공통 기반 + M1 AI대시보드 + M2 입고재고 | [foundation-m1-m2.md](api/foundation-m1-m2.md) | 17 REST + 3 WS |
| M3 수주견적AI + M4 출하물류 | [m3-m4.md](api/m3-m4.md) | 44 |
| M5 공정관리 + M6 사용자/시스템 | [m5-m6.md](api/m5-m6.md) | 33 |
| M7 기준정보 + M8 데이터관리 | [m7-m8.md](api/m7-m8.md) | 31 |
| M9 AI Agent + M10 KPI | [m9-m10.md](api/m9-m10.md) | 33 |
| **합계** | | **~158 REST + 3 WS** |

---

## 공통 규약

### Base URL
```
개발: http://localhost:8000/api/v1
운영: https://api.kd-mes.internal/api/v1
```

### 인증
```http
Authorization: Bearer {access_token}
Content-Type: application/json
X-Request-ID: {uuid}
```

### 공통 응답 포맷
```python
# 단일 항목
{ "data": {...}, "meta": {"timestamp": "...", "request_id": "..."} }

# 목록
{ "data": [...], "pagination": {"page":1,"limit":20,"total":100,"total_pages":5}, "meta": {...} }

# 에러
{ "error": {"code": "VALIDATION_ERROR", "message": "...", "details": [...]} }
```

### RBAC 역할
| 역할 | 코드 | 설명 |
|------|------|------|
| 시스템관리자 | `system_admin` | 전 기능 접근 |
| 생산관리자 | `production_manager` | 생산·공정·출하 관리 |
| 영업담당 | `sales` | 수주견적 관리 |
| 현장작업자 | `shop_floor` | 실적 입력 (자기 라인만) |

### WebSocket 채널
| 채널 | 용도 |
|------|------|
| `WS /ws/alarms` | 전역 위험 알람 실시간 스트림 |
| `WS /ws/equipment/{id}` | 설비별 IoT 데이터 |
| `WS /ws/analysis/{job_id}` | AI 분석 진행률 |

---

## 엔드포인트 요약

### M1 — AI 대시보드
```
GET  /dashboard/summary          집계 요약 (Redis TTL 30s)
GET  /dashboard/production-chart 공정별 생산량
GET  /dashboard/equipment-status 설비 현황 그리드
GET  /dashboard/quality-trend    불량 트렌드
GET  /dashboard/shipment-schedule 출하 일정
GET  /alarms                     활성 알람 목록
PATCH /alarms/{id}/ack           알람 확인 처리
```

### M2 — 입고재고관리
```
GET   /receipts                  입고 목록
POST  /receipts                  입고 등록 (LOT 자동 채번)
GET   /receipts/{id}             입고 상세
PATCH /receipts/{id}/inspect     검사 결과 업데이트
GET   /lots/{id}/history         LOT 3단계 이력
GET   /lots/{id}/impact          영향 범위 분석
GET   /inventory                 재고 현황
GET   /inventory/alerts          재고 경보 (danger/warning)
POST  /inventory/ai-query        AI 자연어 질의 (SSE)
```

### M3 — 수주견적AI관리
```
GET   /quotations                견적 목록
POST  /quotations                견적 생성
GET   /quotations/{id}           견적 상세
PATCH /quotations/{id}           견적 수정
POST  /drawings/upload-url       S3 presigned URL 발급
POST  /drawings/{id}/analyze     AI 분석 시작 (비동기)
GET   /analysis-jobs/{job_id}    분석 진행 상태
GET   /drawings/{id}/features    인식 형상 목록
PATCH /drawings/{id}/features/{fid} 형상 수동 보정
GET   /quotations/{id}/similar-cases 유사 사례
GET   /quotations/{id}/shap      SHAP 영향요인
GET   /quotations/{id}/bom       BOM 트리
POST  /quotations/{id}/bom/generate BOM 자동 생성 (GNN)
POST  /quotations/{id}/bom/approve  BOM 승인
POST  /quotations/{id}/submit    결재 제출
POST  /quotations/{id}/approve   승인 (경영진)
POST  /quotations/{id}/reject    반려
POST  /quotations/{id}/export    PDF 생성
```

### M4 — 출하물류관리
```
GET   /shipments                 출하 목록
POST  /shipments                 출하 등록
GET   /shipments/{id}            출하 상세
PATCH /shipments/{id}/dispatch   출하 지시
GET   /lots/{id}/trace           LOT 5단계 추적
POST  /shipments/{id}/inspections 검사 결과 등록
PATCH /lots/{id}/lock            출하 잠금/해제
GET   /claims                    클레임 목록
POST  /claims                    클레임 등록
GET   /claims/analytics          불량 분석 매트릭스
```

### M5 — 공정관리
```
POST  /process-records           실적 등록 (POP)
GET   /process-records           실적 목록
GET   /process-records/summary   공정별 집계
GET   /equipment                 설비 현황
GET   /equipment/{id}/metrics    IoT 시계열 (TimescaleDB)
GET   /work-conditions           작업 조건 (WPS/PQR)
POST  /work-conditions/{id}/measurements 실측값 입력
GET   /lots/{id}/process-history LOT 공정 이력
```

### M6 — 사용자/시스템관리
```
POST  /auth/login                로그인 → JWT
POST  /auth/refresh              토큰 갱신
POST  /auth/logout               로그아웃
GET   /users                     사용자 목록
POST  /users                     사용자 생성
PATCH /users/{id}                사용자 수정
PATCH /users/{id}/status         활성/잠금
GET   /roles                     역할 + 권한 매트릭스
PATCH /roles/{id}/permissions    권한 수정
GET   /audit-logs                감사 로그 조회
GET   /system-settings           시스템 설정
PATCH /system-settings           설정 변경
```

### M7 — 기준정보관리
```
GET   /items                     품목 목록
POST  /items                     품목 등록
PATCH /items/{id}                품목 수정
DELETE /items/{id}               품목 삭제
POST  /items/bulk-import         엑셀 일괄 등록
GET   /items/export              엑셀 다운로드
GET   /vendors                   거래처 목록
GET   /equipment-master          설비 마스터
GET   /processes                 공정 마스터
GET   /code-groups               코드 그룹 트리
GET   /code-groups/{code}/codes  그룹별 코드
```

### M8 — 데이터관리
```
GET   /data-stats                DB 현황 요약
GET   /backups                   백업 이력
POST  /backups                   수동 백업
POST  /backups/{id}/restore      복원 (관리자 전용)
GET   /erp/sync-status           ERP 연동 상태
POST  /erp/sync                  수동 동기화
GET   /erp/sync-logs             동기화 로그
GET   /erp/conflicts             데이터 불일치 목록
POST  /erp/conflicts/{id}/resolve 충돌 해결
GET   /data-quality/issues       품질 이슈 목록
```

### M9 — AI Agent 통합관리
```
GET   /ai-agents                 Agent 목록
POST  /ai-agents/{id}/run        Agent 수동 실행
PATCH /ai-agents/{id}/status     활성/정지
GET   /ai-agent-logs             실행 이력
GET   /rag/documents             RAG 문서 목록
POST  /rag/documents             문서 추가 + 벡터화
POST  /rag/query                 RAG 자연어 질의
POST  /ai/query                  통합 자연어 질의
GET   /ai/query/stream           SSE 스트리밍 응답
GET   /ml-models                 ML 모델 목록
POST  /ml-models/{name}/retrain  재학습
```

### M10 — KPI 관리
```
GET   /kpis/summary              KPI 전체 요약 (Redis TTL 5m)
GET   /kpis/{id}/detail          KPI 드릴다운
GET   /kpis/trend                월별 추이
GET   /kpi-definitions           KPI 지표 정의
POST  /kpi-definitions           KPI 등록
PATCH /kpi-definitions/{id}      KPI 수정 (사유 필수)
POST  /kpi-records               실적 등록
GET   /kpis/ai-insights          AI 인사이트
POST  /reports/generate          보고서 생성 (비동기)
GET   /reports/{id}/download     보고서 다운로드
```

---

## 아키텍처 주요 패턴

### 비동기 작업 (job_id 패턴)
```
POST /resource/action → { "job_id": "uuid", "status": "queued" }
  ↓
GET /jobs/{job_id}    → { "status": "running|done|failed", "progress": 68 }
  ↓ (완료 시)
WebSocket 푸시 또는 폴링으로 결과 확인
```
적용 대상: 도면 AI 분석, BOM 생성, LOT 영향 분석, RAG 인덱싱, ML 재학습, 보고서 생성, 백업/복원

### SSE 스트리밍 (AI 응답)
```
GET /ai/query/stream?q=...
→ event: start
→ event: thinking
→ event: token  (토큰 단위 스트리밍)
→ event: sources
→ event: done
```

### Redis 캐시 전략
| 대상 | TTL | 키 패턴 |
|------|-----|---------|
| 대시보드 요약 | 30초 | `dashboard:summary:{period}:{process}:{line}` |
| 설비 최신 IoT | 5초 | `equipment:latest:{id}` |
| KPI 요약 | 5분 | `kpi:summary:{period}:{dept}` |
| 기준정보 코드 | 1시간 | `codes:{group_code}` |

---

## ⚠️ 미확정 항목 (착수 전 확인 필요)

| 항목 | 현황 | 영향 모듈 |
|------|------|----------|
| **이카운트 ERP API 스펙** | 미확정 — 최우선 확인 | M2, M4, M7, M8 |
| Autodesk API 쿼터/요금 | 검토 중 | M3 |
| PLC → Data Gateway 프로토콜 | 현장 검증 필요 | M5 |
| pgvector vs Chroma 선택 | PoC 예정 | M9 |
| TimescaleDB vs PostgreSQL | PoC 예정 | M5 |

---

## Zero Script QA 계획

각 모듈 구현 후 Docker 로그로 검증:

```
[API] POST /api/v1/auth/login
[INPUT]  { "employee_id": "EMP001", "password": "***" }
[PROCESS] DB 조회 → bcrypt 검증 → JWT 발급
[OUTPUT] { "access_token": "...", "user": {...} }
[RESULT] ✅ 200 OK

[API] POST /api/v1/receipts
[INPUT]  { "item_id": "MAT-001", "qty": 100, ... }
[PROCESS] LOT 채번 → 재고 업데이트 → ERP 동기화 큐
[OUTPUT] { "data": { "receipt_id": "RCP-001", "lot_id": "LOT-..." } }
[RESULT] ✅ 201 Created
```

QA 결과: `docs/03-analysis/api-qa.md`
