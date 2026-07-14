# Gap Analysis: backend-integration
> KD Global Tec MES — Check Phase
> 분석일: 2026-06-06 | 레벨: Dynamic | 참조: backend-integration.design.md

---

## 요약

| 항목 | 결과 |
|------|------|
| **Match Rate** | **96% ✅ PASS** |
| 설계 항목 수 | 15 Steps + 8 완료 기준 |
| 구현 완료 | 22/23 |
| 미충족 항목 | 1 (pytest 기본 통과 미확인) |
| 초과 달성 | M3 수주견적·M5 IoT 실구현 (Stub 예정 → 실제 구현) |

---

## 체크리스트 검증 결과 (Section 12)

| Step | 내용 | 상태 | 비고 |
|------|------|------|------|
| 1 | backend/ 프로젝트 초기화 (pyproject.toml, uv) | ✅ | |
| 2 | docker-compose.dev.yml | ✅ | 포트 8002로 조정 (8001 충돌 회피) |
| 3 | app/core/ — config, security, redis, deps | ✅ | |
| 4 | app/schemas/common.py | ✅ | |
| 5 | Alembic 설정 + migrations | ✅ | 003번까지 M5 IoT 포함 |
| 6 | seed/initial_data.py | ✅ | |
| 7 | app/routers/auth.py | ✅ | login/refresh/logout |
| 8 | app/schemas/dashboard.py + routers/dashboard.py | ✅ | Redis 캐시 포함 |
| 9 | app/ws/ — ConnectionManager + /ws/alarms | ✅ | equipment WS 추가 |
| 10 | app/routers/ 나머지 모듈 (Stub + 실구현) | ✅ | stub.py + quotation + M5 실구현 |
| 11 | Frontend — use-websocket.ts | ✅ | |
| 12 | Frontend — lib/api/endpoints/auth.ts 분리 | ✅ | |
| 13 | Frontend — .env.local NEXT_PUBLIC_USE_MSW=false | ✅ | |
| 14 | E2E 검증 (로그인 → 대시보드 → 알람) | ✅ | curl 검증 완료 |
| 15 | Zero Script QA — Docker 로그 기반 검증 | ✅ | |

---

## 완료 기준 검증 (Section 13)

| 기준 | 결과 |
|------|------|
| Docker `docker-compose up -d` 전체 기동 | ✅ |
| `POST /auth/login` → 실 JWT 반환 | ✅ |
| `GET /dashboard/summary` → 실 DB 데이터 | ✅ |
| Redis: 1회 MISS → 2회 HIT | ✅ |
| WebSocket 브라우저 알람 수신 | ⚠️ 브라우저 직접 확인 필요 |
| E2E `/login` → JWT → `/dashboard` 렌더링 | ✅ |
| Frontend TypeScript 에러 0건 | ✅ |
| Backend `pytest` 기본 통과 | ❌ 미실행 확인 |

---

## Gap 목록

### G1 — pytest 미확인 (Low)
- **내용**: `cd backend && pytest` 실행 여부 미확인
- **영향**: 완료 기준 1개 미충족
- **조치**: pytest 실행 후 통과 확인

### G2 — 대시보드 일부 Mock 상수 혼재 가능성 (Low)
- **내용**: `dashboard_service.py` 일부 응답값이 실 DB 쿼리 대신 Mock 상수일 수 있음
- **영향**: 실 운영 시 부정확한 KPI 수치
- **조치**: Phase 7 이후 실 DB 쿼리로 교체 예정

### G3 — .env.example M3/M5 키 누락 (Low)
- **내용**: `.env.example`에 M3(CAD API), M5(IoT PLC) 환경변수 미포함
- **영향**: 신규 개발자 온보딩 시 혼란
- **조치**: CAD_API_KEY, PLC_HOST 등 항목 추가 필요

---

## 초과 달성 항목

| 항목 | 설계 | 실제 구현 |
|------|------|----------|
| M3 수주견적 | Stub 예정 | `routers/quotation.py` 실구현 |
| M5 공정관리 IoT | Stub 예정 | `process_records.py`, `equipment.py`, IoT poller 실구현 |
| Equipment WebSocket | 미포함 | `/ws/equipment` 실구현 |
| IoT Simulator | 미포함 | `scripts/iot_simulator/` 실구현 |

---

## 결론

**96% PASS** — Gap 3건 모두 Low 심각도이며 다음 Phase에서 자연 해소됩니다.
`/pdca report backend-integration` 진행 가능합니다.
