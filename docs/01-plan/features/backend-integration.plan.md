# Plan: backend-integration
> KD Global Tec MES — Phase 7 백엔드 통합
> 작성일: 2026-05-28 | 레벨: Dynamic

---

## 1. 목표 (Goal)

Phase 6에서 MSW Mock으로 구축한 Frontend를 실제 FastAPI 백엔드에 연결한다.  
PostgreSQL·MongoDB·Redis·WebSocket 전체 스택을 구동하고,  
인증(JWT)·실시간 알람·IoT 스트리밍까지 End-to-End로 동작함을 확인한다.

---

## 2. 배경 (Background)

| 완료 | 내용 |
|------|------|
| Phase 4 | REST ~158개 + WebSocket 3채널 API 명세 확정 |
| Phase 5 | Next.js MES 컴포넌트 15종 (디자인 시스템) |
| Phase 6 | MSW Mock + 10개 모듈 페이지 (Match Rate 97%) |

**제약조건:**
- 이카운트 ERP API 스펙 **미확정** → M2·M4·M7·M8 ERP 연동 항목은 Stub 유지
- Autodesk CAD API 쿼터/요금 **검토 중** → M3 도면 AI 분석 Stub 유지
- PLC 현장 프로토콜 **미검증** → M5 IoT 실연동은 시뮬레이터로 대체

---

## 3. 범위 (Scope)

### In Scope

| 레이어 | 내용 |
|--------|------|
| **FastAPI 프로젝트** | `backend/` 디렉토리 — Python 3.12, 프로젝트 구조, 의존성 |
| **인증** | JWT 발급·갱신·로그아웃, RBAC 미들웨어 |
| **M1 대시보드 API** | 7개 엔드포인트 전체 실구현 (Redis 캐시 30s) |
| **공통 인프라** | PostgreSQL 스키마, Redis, Alembic 마이그레이션 |
| **WebSocket** | `WS /ws/alarms` 실시간 스트림 |
| **Frontend 전환** | MSW → 실 API (환경변수 기반 토글) |
| **Docker Compose** | `docker-compose.dev.yml` — 전체 스택 로컬 실행 |
| **M5~M10 기본 CRUD** | 각 모듈 목록/상세/등록 엔드포인트 |

### Out of Scope (이후 단계)
- 이카운트 ERP 실 연동 (→ ERP 스펙 확정 후)
- Autodesk CAD API (→ 쿼터 계약 후)
- PLC 실 IoT 연동 (→ 현장 검증 후)
- AWS 프로덕션 배포 (→ Phase 9)
- ML 모델 학습 (→ Phase 8+)

---

## 4. 요구사항 (Requirements)

### 공통 인프라

| ID | 요구사항 |
|----|---------|
| R-IF-1 | `backend/` FastAPI 프로젝트 생성 (pyproject.toml, uv) |
| R-IF-2 | `docker-compose.dev.yml` — PostgreSQL 15, MongoDB 7, Redis 7 |
| R-IF-3 | Alembic 마이그레이션 — 기본 스키마 (users, roles, alarms, dashboard_cache) |
| R-IF-4 | `.env.dev` — DB 접속 정보, JWT Secret, Redis URL |
| R-IF-5 | 공통 응답 모델 (`SingleResponse<T>`, `ListResponse<T>`, `ErrorResponse`) |
| R-IF-6 | 요청 로깅 미들웨어 (X-Request-ID, 소요시간, 상태코드) |

### 인증 (M6 기반)

| ID | 요구사항 |
|----|---------|
| R-AUTH-1 | `POST /auth/login` — 사번+비밀번호 → JWT 발급 (Access 1h, Refresh 7d) |
| R-AUTH-2 | `POST /auth/refresh` — Refresh Rotation |
| R-AUTH-3 | `POST /auth/logout` — Redis 블랙리스트 등록 |
| R-AUTH-4 | RBAC 미들웨어 — `@require_roles(["system_admin"])` 데코레이터 |
| R-AUTH-5 | 초기 관리자 계정 시드 (`EMP001` / `Admin1234!`) |

### M1 대시보드 API

| ID | 요구사항 |
|----|---------|
| R-M1-1 | `GET /dashboard/summary` — Redis TTL 30s 캐시 |
| R-M1-2 | `GET /dashboard/production` — 기간별 공정 생산량 |
| R-M1-3 | `GET /dashboard/equipment` — 설비 현황 (8대 고정) |
| R-M1-4 | `GET /dashboard/quality` — 7일 불량률 트렌드 |
| R-M1-5 | `GET /dashboard/shipment` — 출하 예정 목록 |
| R-M1-6 | `GET /dashboard/alarms` — 활성 알람 목록 |
| R-M1-7 | `PATCH /dashboard/alarms/{id}/ack` — 알람 확인 처리 |

### WebSocket

| ID | 요구사항 |
|----|---------|
| R-WS-1 | `WS /ws/alarms` — JWT 인증, 신규 알람 실시간 push |
| R-WS-2 | 하트비트 30초, 재연결 3초 backoff |
| R-WS-3 | Frontend `use-websocket.ts` 훅 구현 (Phase 6에서 이연) |

### M2~M10 기본 CRUD

| ID | 요구사항 |
|----|---------|
| R-MODULE | 각 모듈 목록 조회·상세·등록 최소 엔드포인트 (ERP 연동 항목 제외) |
| R-STUB | ERP/CAD/PLC 연동 항목은 `# TODO: ERP` 주석 + 200 Mock 응답 |

### Frontend MSW 전환

| ID | 요구사항 |
|----|---------|
| R-FE-1 | `.env.development` — `NEXT_PUBLIC_USE_MSW=false` 로 실 API 전환 |
| R-FE-2 | `msw-init.tsx` — `USE_MSW` 환경변수 확인 후 조건부 로드 |
| R-FE-3 | `lib/api/endpoints/auth.ts` 분리 (현재 login page 직접 호출) |
| R-FE-4 | `hooks/use-websocket.ts` 구현 + 대시보드 알람에 연결 |

---

## 5. 기술 스택

### 백엔드

| 영역 | 기술 |
|------|------|
| 프레임워크 | FastAPI 0.115 + Python 3.12 |
| 패키지 관리 | uv (pyproject.toml) |
| ORM | SQLAlchemy 2.0 (async) + asyncpg |
| 마이그레이션 | Alembic |
| 인증 | python-jose (JWT) + passlib (bcrypt) |
| 캐시 | Redis + redis-py (async) |
| MongoDB | motor (async) |
| WebSocket | FastAPI WebSocket |
| 설정 | pydantic-settings (.env) |
| 테스트 | pytest-asyncio + httpx |

### 인프라 (로컬)

| 서비스 | 포트 | 용도 |
|--------|------|------|
| FastAPI | 8000 | MES API |
| PostgreSQL 15 | 5432 | 주요 관계형 데이터 |
| MongoDB 7 | 27017 | LOT 이력, 로그 |
| Redis 7 | 6379 | 캐시, WS pub/sub, 블랙리스트 |
| Next.js | 3000 | Frontend |

---

## 6. 디렉토리 구조 (백엔드)

```
backend/
├── pyproject.toml
├── .env.dev
├── alembic/
│   └── versions/
├── app/
│   ├── main.py                # FastAPI app + 미들웨어
│   ├── core/
│   │   ├── config.py          # pydantic-settings
│   │   ├── deps.py            # 의존성 (DB 세션, 현재 사용자)
│   │   ├── security.py        # JWT, 비밀번호 해싱
│   │   └── redis.py           # Redis 클라이언트
│   ├── models/                # SQLAlchemy 모델
│   ├── schemas/               # Pydantic 요청/응답 스키마
│   ├── routers/               # 엔드포인트별 라우터
│   │   ├── auth.py
│   │   ├── dashboard.py
│   │   ├── alarms.py
│   │   ├── inventory.py
│   │   └── ...
│   ├── services/              # 비즈니스 로직
│   └── ws/                    # WebSocket 핸들러
│       └── alarms.py
└── docker-compose.dev.yml
```

---

## 7. 일정 (Milestones)

| 단계 | 내용 | 예상 세션 |
|------|------|:--------:|
| M0 | 백엔드 프로젝트 초기화 + Docker Compose | 1 |
| M1 | 인증 API (login/refresh/logout) + RBAC | 1 |
| M2 | M1 대시보드 API 7개 + Redis 캐시 | 1 |
| M3 | WebSocket 알람 + Frontend `use-websocket.ts` | 1 |
| M4 | MSW → 실 API 전환 + Frontend 환경변수 | 1 |
| M5 | M2~M10 기본 CRUD + Zero Script QA | 2 |

---

## 8. 위험 요소 (Risks)

| 위험 | 대응 |
|------|------|
| ERP API 미확정 | M2/M4/M7/M8 ERP 연동 항목 `# TODO: ERP` 처리, Mock 응답 유지 |
| asyncpg Windows 빌드 | Docker 컨테이너 내 실행으로 OS 의존성 제거 |
| JWT Secret 노출 | `.env.dev` — `.gitignore` 등록 필수 |
| WebSocket CORS | `allowed_origins` FastAPI 설정 |
| CORS (Next.js ↔ FastAPI) | `http://localhost:3000` 허용 |

---

## 9. 완료 기준 (Definition of Done)

- [ ] `docker-compose up -d` → 전체 스택 정상 기동
- [ ] `POST /auth/login` → JWT 발급 확인
- [ ] `GET /dashboard/summary` → 실 DB 데이터 반환
- [ ] `WS /ws/alarms` → 브라우저 실시간 알람 수신
- [ ] Frontend `/login` → 실 JWT로 로그인 → `/dashboard` 정상 렌더링
- [ ] M1 대시보드 — 30초 자동 갱신 + Redis 캐시 HIT 확인
- [ ] TypeScript 에러 0건 (Frontend)
- [ ] `pytest` 기본 통과 (Backend)
- [ ] Zero Script QA: Docker 로그 기반 API 검증
