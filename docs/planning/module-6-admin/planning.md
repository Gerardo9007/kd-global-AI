# 모듈 6. 사용자/시스템관리 — 기획서 (Planning)

> 작성: CTO Lead 팀 (PM-A 사용자스토리·화면플로우 / PM-B 데이터요구·API명세 / PM-C 비즈니스규칙·RBAC·예외)
> 기준: `docs/spec.md` 모듈 6 (6.1~6.4)
> 스택: Next.js + TypeScript / FastAPI / PostgreSQL / Redis / AWS
> 한 줄 요약: **누가(권한) · 무엇을(설정) · 어떻게 했는지(로그) · 무슨 일이 생기면 알린다(알림)** — 시스템의 보안·운영 기반.

---

## 0. 모듈 개요 & 범위

| 구분 | 내용 |
|------|------|
| 목적 | MES 전체를 안전하게 쓰도록 사용자 권한·시스템 설정·기록·알림을 한곳에서 관리 |
| 주 사용자 | 시스템 관리자(IT 담당), 보안 담당자, (일부) 경영진 |
| spec 범위 | 6.1 사용자 관리 / 6.2 로그 관리 / 6.3 알림 설정 / 6.4 시스템 설정 |
| 비범위 | 실제 알림 발송 화면(대시보드 알람 노출은 모듈 1), AI Agent 질의(모듈 9) |
| 개발 구분 | 수정 개발 (기존 인증/권한 골격 위에 보강) |

> 쉬운 설명: 이 모듈은 "공장 시스템의 관리실"입니다. 누가 어떤 화면을 볼 수 있는지 정하고(권한), 시스템이 어떻게 돌아갈지 설정하고(환경), 누가 무엇을 했는지 기록을 남기고(로그), 문제가 생기면 누구에게 어떻게 알릴지(알림)를 정하는 곳입니다.

---

## PART A. 사용자 스토리 & 화면 플로우 (PM-A)

### A-1. 페르소나

| 페르소나 | 역할 | 이 모듈에서 하는 일 |
|---------|------|---------------------|
| 시스템 관리자 (IT) | 계정·권한·시스템 운영 전반 | 계정 등록/권한 부여, 시스템 파라미터 관리 |
| 보안 담당자 | 보안·감사 | 로그 추적, 이상 접근 확인, 권한 적정성 검토 |
| 부서장(생산/품질관리자) | 부서 인원 관리 위임 | (제한적) 본인 부서원 권한 조회·요청 |
| 경영진 | 감사·승인 | 권한 현황·접속 통계 조회 |

### A-2. 핵심 사용자 스토리

| ID | As a (누가) | I want (무엇을) | So that (왜) | 우선순위 |
|----|-------------|----------------|-------------|:-------:|
| US-1 | 시스템 관리자 | 신규 입사 현장작업자 계정을 만들고 역할을 지정 | 입사 당일 바로 POP/스마트패드를 쓰게 | High |
| US-2 | 시스템 관리자 | 역할별로 볼 수 있는 메뉴/기능을 권한 매트릭스로 한눈에 설정 | 권한을 일관되게 부여하고 실수를 줄이게 | High |
| US-3 | 시스템 관리자 | 퇴사자 계정을 즉시 비활성화 | 퇴사자가 시스템에 못 들어오게 | High |
| US-4 | 보안 담당자 | "누가 언제 무엇을 했는지" 로그를 조건(사용자·기간·기능)으로 검색 | 문제 발생 시 원인을 빠르게 추적 | High |
| US-5 | 보안 담당자 | 로그인 실패·권한 거부 같은 보안 이벤트를 따로 모아보기 | 이상 접근을 조기에 감지 | Medium |
| US-6 | 시스템 관리자 | 공정 이상 임계값과 수신 대상자를 지정 | 문제 발생 시 정확한 담당자에게만 알림 | High |
| US-7 | 사용자(전 역할) | 내 알림 채널(팝업/이메일/SMS)을 켜고 끄기 | 불필요한 알림을 줄이게 | Medium |
| US-8 | 시스템 관리자 | 시스템 환경(언어/시간대/세션시간/데이터 보관기간)을 설정 | 회사 운영 정책에 맞추게 | Medium |
| US-9 | 경영진 | 현재 권한 현황과 최근 접속 통계를 조회 | 보안 감사·내부통제 근거 확보 | Low |

### A-3. 화면 플로우 (메뉴 → 화면)

```
사용자/시스템관리 (LNB)
├─ 사용자 관리
│   ├─ 사용자 목록(검색·필터·상태)  ──[행 클릭]──> 사용자 상세/수정
│   ├─ [신규 등록] ─────────────────> 사용자 등록 폼 ─[저장]─> 목록 복귀(토스트)
│   └─ 권한 설정(역할×기능 매트릭스) ─[저장]─> 확인 모달 ─> 적용(로그 기록)
├─ 로그 관리
│   ├─ 로그 뷰어(필터 바 + 타임라인/테이블)
│   └─ [행 클릭] ──> 로그 상세(요청/이전값·이후값/IP)
├─ 알림 설정
│   ├─ 알림 규칙 목록 ──[행 클릭]──> 규칙 편집(임계값·대상·채널)
│   ├─ [신규 규칙] ──> 규칙 생성
│   └─ 내 알림 설정(개인 채널 On/Off)
└─ 시스템 설정
    ├─ 일반(언어/시간대/세션) ─[저장]─> 적용
    ├─ UI/표시(테마/대시보드 기본)
    └─ 운영 파라미터(보관기간/캐시TTL/임계 기본값)
```

### A-4. 대표 시나리오 (해피패스 + 예외)

**시나리오 1 — 신규 작업자 온보딩(US-1)**
1. 관리자가 사용자 목록 → [신규 등록]
2. 사번/이름/부서/이메일/휴대폰 입력, 역할="현장작업자" 선택
3. 라인/공정 범위 지정(행 수준 권한 — 본인 라인만)
4. 저장 → 초기 비밀번호 발급(최초 로그인 시 변경 강제)
5. 로그에 "계정 생성" 자동 기록
   - 예외: 사번 중복 → 인라인 오류, 저장 차단
   - 예외: 필수 필드 누락 → 필드별 메시지

**시나리오 2 — 보안 사고 추적(US-4)**
1. 보안 담당자가 로그 뷰어 진입
2. 필터: 기간=어제 18:00~24:00, 기능=출하승인, 결과=거부
3. 타임라인에서 반복된 권한 거부 발견 → 행 클릭 상세
4. 해당 사용자/IP 확인 → 사용자 관리에서 계정 잠금
   - 예외: 로그 대량(수십만 건) → 서버 페이징·기간 강제 제한 안내

---

## PART B. 데이터 요구사항 & API 명세 (PM-B)

### B-1. 데이터 모델 (PostgreSQL 중심, 로그는 대용량 고려)

**users (사용자)**
| 필드 | 타입 | 설명 |
|------|------|------|
| id | UUID PK | 내부 식별자 |
| emp_no | varchar UNIQUE | 사번(로그인 ID) |
| name | varchar | 이름 |
| email | varchar | 이메일(알림용) |
| phone | varchar | 휴대폰(SMS용) |
| dept_id | FK departments | 부서 |
| role | enum | admin/site_worker/prod_manager/qa_manager/exec |
| status | enum | active/inactive/locked |
| scope_lines | jsonb | 접근 가능 라인/공정(행 수준 권한) |
| password_hash | varchar | 해시(평문 저장 금지) |
| must_change_pw | bool | 최초 변경 강제 |
| last_login_at | timestamptz | 최근 로그인 |
| created_at/updated_at | timestamptz | 감사용 |

**roles / permissions / role_permissions (RBAC)**
| 테이블 | 핵심 필드 | 설명 |
|--------|----------|------|
| roles | code, name, description | 역할 정의(5종 + 확장 가능) |
| permissions | code(module.action), description | 권한 원자단위 (예: `shipment.approve`) |
| role_permissions | role_code, permission_code, allow | 역할×권한 매핑 |

> 설계 원칙: 권한은 코드로 하드코딩하지 않고 DB 매트릭스로 관리(확장성). 화면의 권한 매트릭스 UI가 이 테이블을 직접 편집.

**audit_logs (로그)**
| 필드 | 타입 | 설명 |
|------|------|------|
| id | bigserial PK | |
| occurred_at | timestamptz(idx) | 발생 시각 |
| user_id | FK | 행위자(시스템 이벤트는 null) |
| event_type | enum | login/logout/create/update/delete/read/permission_denied/config_change |
| module | varchar | 대상 모듈(예: users, shipment) |
| target_id | varchar | 대상 레코드 |
| before / after | jsonb | 변경 전/후 값(수정 추적) |
| ip | inet | 접속 IP |
| result | enum | success/fail/denied |

> 보관·성능: `occurred_at` 월별 파티셔닝, 보관기간(시스템 설정값) 경과 시 콜드 스토리지(S3) 이관. 로그는 **append-only**(수정/삭제는 운영자 권한+사유 기록).

**notification_rules / user_notification_prefs (알림)**
| 테이블 | 핵심 필드 | 설명 |
|--------|----------|------|
| notification_rules | metric, threshold_op, threshold_value, severity, target_roles[], target_users[], channels[](popup/email/sms), enabled | 이상 임계 규칙 |
| user_notification_prefs | user_id, channel, enabled, quiet_hours | 사용자별 수신 On/Off |

**system_settings (시스템 설정)**
| 필드 | 설명 |
|------|------|
| key, value(jsonb), category(general/ui/operation), updated_by, updated_at | Key-Value 환경설정(언어/시간대/세션시간/보관기간/캐시TTL/임계 기본값/기본테마) |

### B-2. API 명세 (FastAPI, 모두 인증·권한 검사 필수)

**6.1 사용자 관리 API**
| Method | Path | 설명 | 권한 |
|--------|------|------|------|
| GET | `/api/users` | 목록(검색·부서·역할·상태 필터, 페이징) | `users.read` |
| POST | `/api/users` | 등록 | `users.create` |
| GET | `/api/users/{id}` | 상세 | `users.read` |
| PUT | `/api/users/{id}` | 수정 | `users.update` |
| DELETE | `/api/users/{id}` | 삭제(soft=비활성) | `users.delete` |
| POST | `/api/users/{id}/lock` | 잠금/해제 | `users.update` |
| POST | `/api/users/{id}/reset-password` | 비밀번호 초기화 | `users.update` |
| GET | `/api/roles` / `/api/permissions` | 역할·권한 메타 | `roles.read` |
| PUT | `/api/roles/{code}/permissions` | 권한 매트릭스 저장 | `roles.update` |

**6.2 로그 관리 API**
| Method | Path | 설명 | 권한 |
|--------|------|------|------|
| GET | `/api/logs` | 로그 검색(사용자·기간·event_type·module·result, **서버 페이징/keyset**) | `logs.read` |
| GET | `/api/logs/{id}` | 로그 상세(before/after) | `logs.read` |
| POST | `/api/logs/export` | 조건부 내보내기(CSV/Excel, 비동기 작업) | `logs.export` |

> 로그 "등록"은 사용자가 직접 입력하는 게 아니라 **시스템이 모든 행위에서 자동 기록**(미들웨어). 화면의 등록/수정/삭제 오퍼레이션은 운영자가 메모/태그를 다는 수준으로 한정.

**6.3 알림 설정 API**
| Method | Path | 설명 | 권한 |
|--------|------|------|------|
| GET/POST | `/api/notification-rules` | 규칙 조회/생성 | `notify.read`/`notify.create` |
| PUT | `/api/notification-rules/{id}` | 규칙 수정 | `notify.update` |
| GET/PUT | `/api/me/notification-prefs` | 내 채널 설정 | (본인) |
| POST | `/api/notification-rules/{id}/test` | 테스트 발송 | `notify.update` |

**6.4 시스템 설정 API**
| Method | Path | 설명 | 권한 |
|--------|------|------|------|
| GET | `/api/system-settings?category=` | 설정 조회 | `system.read` |
| PUT | `/api/system-settings` | 설정 저장(변경 시 audit_log + 캐시 invalidate) | `system.update` |

### B-3. 외부/내부 연동
- 인증: JWT(Access 짧게 + Refresh), 세션시간은 system_settings로 제어
- SMS: 외부 SMS 게이트웨이(국내), Email: SES, 발송 자체는 알림 워커가 처리(본 모듈은 규칙·대상만 정의)
- Redis: 권한·세션·시스템설정 캐시(변경 시 즉시 invalidate)

---

## PART C. 비즈니스 규칙 · RBAC 권한 매트릭스 · 보안 · 예외 (PM-C)

### C-1. RBAC 권한 매트릭스 (역할 × 모듈/기능) — 핵심 산출물

> 범례: ● 전체(CRUD) · ◐ 조회/일부 · ○ 본인/담당 범위 · — 없음

| 모듈/기능 | 관리자 | 생산관리자 | 품질관리자 | 현장작업자 | 경영진 |
|-----------|:------:|:---------:|:---------:|:---------:|:------:|
| 1 AI 대시보드(조회) | ● | ● | ● | ○(본인 라인) | ◐ |
| 2 입고재고관리 | ● | ● | ◐ | ○(입력) | — |
| 3 수주견적AI | ● | ◐ | — | — | ◐ |
| 4 출하물류(출하승인) | ● | ● | ◐ | ○(입력) | — |
| 5 공정관리(실적입력) | ● | ● | ◐ | ○(본인 공정) | — |
| 6 사용자/시스템관리 | ● | — | — | — | ◐(현황 조회) |
| 6.1 권한 매트릭스 편집 | ● | — | — | — | — |
| 6.2 로그 조회 | ● | — | — | — | ◐ |
| 7 기준정보관리 | ● | ◐ | ◐ | — | — |
| 8 데이터관리 | ● | ◐ | ◐ | — | ◐ |
| 9 AI Agent | ● | ● | ● | ○ | ◐ |
| 10 KPI관리 | ● | ◐ | ◐ | — | ● |

> 현장작업자는 본인 라인/공정 데이터만(행 수준 권한, `scope_lines`). LNB에서 권한 없는 모듈은 **숨김 처리**(모듈 1 와이어프레임 A-3 규칙과 일치).

### C-2. 비즈니스 규칙

| ID | 규칙 | 사유 |
|----|------|------|
| BR-1 | 관리자 역할은 최소 1명 이상 항상 유지(마지막 관리자 비활성화/강등 차단) | 시스템 잠김 방지 |
| BR-2 | 권한 변경·계정 생성/삭제·시스템 설정 변경은 모두 audit_log 자동 기록 | 감사 추적성 |
| BR-3 | 로그는 append-only — 일반 수정/삭제 불가, 운영자 정정 시 사유 필수 + 별도 기록 | 무결성 |
| BR-4 | 비밀번호 정책(길이/복잡도/만료)·로그인 실패 N회 시 자동 잠금 | 보안 |
| BR-5 | 임계값·세션시간·보관기간 등은 하드코딩 금지, system_settings로만 관리 | 운영 유연성(모듈 1 D-5와 일치) |
| BR-6 | 본인이 본인 권한을 상향 조정 불가(권한 상승 방지) | 권한 분리 |
| BR-7 | critical 알림은 사용자 개인 Off 설정과 무관하게 화면 팝업 강제 노출 | 안전(모듈 1 A-4 알람 배너 연계) |
| BR-8 | 퇴사/비활성 계정은 삭제가 아닌 비활성(soft delete) + 로그 보존 | 추적성 |

### C-3. 보안 규칙
- 모든 API: 인증(JWT) + 권한(permission code) 이중 검사, 권한 거부는 `denied`로 로그
- 비밀번호 해시(bcrypt/argon2), 평문·로그에 비밀번호/토큰 기록 금지
- 민감 작업(권한 변경, 비번 초기화) 재인증 또는 2차 확인 모달
- IP/디바이스 기록, 비정상 다중 실패 시 알림(보안 담당자에게 즉시)
- 로그 내보내기는 별도 권한 + 다운로드 행위 자체도 로그

### C-4. 예외 처리

| 상황 | 처리 |
|------|------|
| 사번/이메일 중복 | 인라인 오류, 저장 차단 |
| 마지막 관리자 강등/삭제 시도 | BR-1로 차단 + 안내 메시지 |
| 권한 없는 화면/기능 접근 | 403 처리, LNB 숨김 + 직접 URL 접근 시 차단 페이지 + denied 로그 |
| 로그 대량 조회 | 기간/페이지 강제 제한, keyset 페이징, 대량은 비동기 내보내기 유도 |
| SMS/이메일 발송 실패 | 재시도 큐 + 실패 시 화면 팝업으로 폴백, 발송 결과 로그 |
| 세션 만료 | 자동 로그아웃 + 작업 중 데이터 보호 안내 |
| 시스템 설정 잘못된 값 | 서버 검증(범위/타입) + 적용 전 미리보기 |

---

## 다음 단계
- 디자인: `wireframe.md` (UX 3관점 + 아키텍트)
- 검증: `qa-checklist.md` (QA 3관점)
