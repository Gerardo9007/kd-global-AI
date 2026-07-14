# Plan: m6-user-management
> KD Global Tec MES — M6 사용자/시스템관리 완전 구현
> 작성일: 2026-06-07 | 레벨: Dynamic

---

## 1. 목표 (Goal)

현재 FAIL(30점) 상태인 M6 사용자/시스템관리를 완전 구현한다.  
RBAC 권한 매트릭스, 계정 CRUD, 감사 로그 UI, 알림 설정, 시스템 환경 설정 4개 서브모듈을  
Frontend(Next.js) + Backend(FastAPI) 전 레이어에서 실 동작하도록 완성한다.

---

## 2. 배경 (Background)

### 현재 상태 (GAP 분석 결과)
| 항목 | 현황 | 문제 |
|------|------|------|
| `/admin/page.tsx` | 사용자 목록 테이블 (DataTable) | 행 액션 메뉴(수정/잠금/비밀번호초기화) 없음 |
| `/admin/logs/page.tsx` | 존재하나 placeholder | 보안 이벤트 색상 강조 없음 |
| `/admin/notifications/page.tsx` | 존재하나 placeholder | 알림 채널·임계값 설정 UI 없음 |
| `/admin/settings/page.tsx` | **라우트 자체 없음** | 시스템 환경 설정 전무 |
| `RolePermissionMatrix` | **미구현** | 역할별 권한 매트릭스 컴포넌트 없음 |
| 백엔드 `/users` | GET stub만 존재 | POST/PUT/DELETE/PATCH 없음 |
| 백엔드 `/roles` | GET stub만 존재 | 권한 할당·역할 정의 API 없음 |
| 백엔드 `/audit-logs` | GET stub만 존재 | 필터·페이지네이션·이벤트 분류 없음 |

### 역할 체계 (spec.md 6.1)
- **system_admin**: 전체 시스템 관리
- **manager**: 생산관리자 (조회+승인)
- **quality_mgr**: 품질관리자 (품질 모듈)
- **operator**: 현장작업자 (POP 입력)
- **executive**: 경영진 (조회 전용)

---

## 3. 범위 (Scope)

### In Scope

#### 3.1 Frontend — 4개 서브페이지

| 라우트 | 구현 내용 | 상태 |
|--------|----------|------|
| `/admin` | 사용자 목록 + 행 액션 메뉴 + RolePermissionMatrix 탭 | 보완 |
| `/admin/logs` | 감사 로그 테이블 + 보안 이벤트 색상 강조 + 필터 | 보완 |
| `/admin/notifications` | 알림 임계값 설정 폼 + 채널 토글 + 수신자 지정 | 보완 |
| `/admin/settings` | 시스템 파라미터 폼 (JWT TTL, 백업 주기, UI 설정) | **신규** |

#### 3.2 Frontend — 신규 컴포넌트

| 컴포넌트 | 경로 | 기능 |
|----------|------|------|
| `RolePermissionMatrix` | `components/mes/admin/RolePermissionMatrix.tsx` | 역할 × 모듈 권한 체크박스 매트릭스 |
| `UserActionMenu` | `components/mes/admin/UserActionMenu.tsx` | 드롭다운: 수정/비밀번호초기화/잠금해제/삭제 |
| `SecurityEventBadge` | `components/mes/admin/SecurityEventBadge.tsx` | 권한거부(red)·로그인실패(orange)·정상(gray) |
| `NotificationChannelCard` | `components/mes/admin/NotificationChannelCard.tsx` | 이메일·SMS·팝업 채널 ON/OFF 카드 |
| `SystemSettingsForm` | `components/mes/admin/SystemSettingsForm.tsx` | 환경 파라미터 입력 폼 (react-hook-form) |

#### 3.3 Backend — 실 API 구현

| 엔드포인트 | 메서드 | 기능 |
|------------|--------|------|
| `/api/v1/users` | GET | 목록 (페이지네이션·검색·역할필터) |
| `/api/v1/users` | POST | 신규 계정 생성 + 비밀번호 해시 |
| `/api/v1/users/{id}` | GET | 단건 조회 |
| `/api/v1/users/{id}` | PUT | 정보 수정 (역할·부서·상태) |
| `/api/v1/users/{id}` | DELETE | 소프트 삭제 (is_active=false) |
| `/api/v1/users/{id}/password` | PATCH | 비밀번호 초기화 |
| `/api/v1/users/{id}/lock` | PATCH | 계정 잠금/해제 토글 |
| `/api/v1/roles` | GET/POST/PUT | 역할 CRUD |
| `/api/v1/roles/permissions` | GET/PUT | 역할별 모듈 권한 매트릭스 조회·수정 |
| `/api/v1/audit-logs` | GET | 감사 로그 (이벤트타입·사용자·기간 필터) |
| `/api/v1/notifications/settings` | GET/PUT | 알림 임계값·채널·수신자 설정 |
| `/api/v1/system/settings` | GET/PUT | 시스템 환경 파라미터 |

#### 3.4 DB 스키마

| 테이블/컬렉션 | 타입 | 내용 |
|---------------|------|------|
| `users` (기존 확장) | PostgreSQL | department, is_locked, failed_login_count, locked_at 컬럼 추가 |
| `roles` | PostgreSQL | role_id, name, description |
| `role_permissions` | PostgreSQL | role_id × module_key × action_mask (CRUD 비트마스크) |
| `audit_logs` | MongoDB | event_type, user_id, ip, payload, severity, timestamp |
| `notification_settings` | PostgreSQL | channel, threshold_key, threshold_value, recipients JSON |
| `system_settings` | PostgreSQL | key-value 테이블 (JWT_TTL, BACKUP_INTERVAL 등) |

### Out of Scope
- SSO/OAuth 외부 인증 연동
- LDAP/ActiveDirectory 연동
- SMS 실제 발송 (임계값 설정 UI만 구현, 실발송은 Phase 9)
- 이메일 발송 서버 설정

---

## 4. 요구사항 (Requirements)

### 4.1 사용자 관리

| ID | 요구사항 |
|----|---------|
| R-M6-1 | 사용자 목록에서 행 클릭 시 수정/비밀번호초기화/잠금/삭제 액션 메뉴 표시 |
| R-M6-2 | RolePermissionMatrix: 5개 역할 × 10개 모듈 × 4개 액션(CRUD) 체크박스 그리드 |
| R-M6-3 | 계정 생성 시 임시 비밀번호 자동 생성, 초기 로그인 시 변경 강제 |
| R-M6-4 | 로그인 5회 실패 시 계정 자동 잠금, 관리자만 해제 가능 |
| R-M6-5 | 부서별 권한 그룹 설정 (부서 → 기본 역할 자동 매핑) |

### 4.2 감사 로그

| ID | 요구사항 |
|----|---------|
| R-M6-6 | 로그 이벤트 분류: LOGIN_SUCCESS, LOGIN_FAIL, PERMISSION_DENIED, DATA_CHANGE, SYSTEM_CHANGE |
| R-M6-7 | 보안 이벤트(LOGIN_FAIL, PERMISSION_DENIED) 빨간색 강조, 주의 이벤트 주황색 |
| R-M6-8 | 기간·이벤트타입·사용자 복합 필터 + CSV 내보내기 |
| R-M6-9 | 로그 보존 기간 설정 (기본 90일, 최대 365일) |

### 4.3 알림 설정

| ID | 요구사항 |
|----|---------|
| R-M6-10 | 알림 채널(화면팝업·이메일·SMS) ON/OFF 개별 토글 |
| R-M6-11 | 모듈별 알림 임계값 설정 (예: 재고 < 10kg, 설비 온도 > 80°C) |
| R-M6-12 | 수신 대상자: 역할 기반 선택 + 개인 선택 중복 허용 |

### 4.4 시스템 설정

| ID | 요구사항 |
|----|---------|
| R-M6-13 | JWT Access Token TTL 설정 (기본 30분) |
| R-M6-14 | 자동 백업 주기 설정 (cron 표현식) |
| R-M6-15 | UI 기본 언어·시간대·날짜 형식 설정 |
| R-M6-16 | 변경 이력 저장 (audit_logs SYSTEM_CHANGE 이벤트 자동 기록) |

### 4.5 보안

| ID | 요구사항 |
|----|---------|
| R-M6-17 | 모든 M6 API는 `system_admin` 역할 필수 (단, 자기 자신 조회는 authenticated만) |
| R-M6-18 | 권한 변경 즉시 반영 (Redis 기반 RBAC 캐시 무효화) |

---

## 5. 기술 결정 (Technical Decisions)

| 결정 | 내용 | 이유 |
|------|------|------|
| 권한 저장 방식 | role_permissions 테이블 + 비트마스크 | 모듈×액션 조합 효율적 표현 |
| 감사 로그 저장소 | MongoDB (기존 연결) | 비정형 payload, 대량 append-only |
| 권한 캐시 | Redis SET `rbac:{user_id}` TTL 300s | API 매 요청마다 DB 조회 방지 |
| 비밀번호 초기화 | 8자 랜덤 + 초기변경강제 flag | 보안 정책 준수 |
| 설정 저장 | system_settings key-value table | 동적 설정 추가 용이 |

---

## 6. 구현 순서 (Implementation Order)

```
1. DB 마이그레이션 (role_permissions, audit_logs schema, system_settings)
2. Backend: /roles + /roles/permissions API
3. Backend: /users CRUD (POST/PUT/DELETE/PATCH)
4. Backend: /audit-logs API (MongoDB)
5. Backend: /notifications/settings + /system/settings
6. Frontend: RolePermissionMatrix 컴포넌트
7. Frontend: /admin 페이지 — UserActionMenu + 탭(사용자목록/권한매트릭스)
8. Frontend: /admin/logs — SecurityEventBadge + 필터
9. Frontend: /admin/notifications — NotificationChannelCard + 임계값 폼
10. Frontend: /admin/settings — SystemSettingsForm (신규 라우트)
11. MSW Mock 데이터 업데이트 (admin.json 확장)
12. E2E 연결 확인
```

---

## 7. 완료 기준 (Done Criteria)

| 항목 | 기준 |
|------|------|
| RolePermissionMatrix | 5역할 × 10모듈 × 4액션 체크박스 렌더링, 저장 시 DB 반영 |
| 사용자 행 액션 | 수정/비밀번호초기화/잠금 3개 동작 |
| /admin/settings | 페이지 접근 가능, 설정 저장 시 system_settings 테이블 갱신 |
| 감사 로그 | 보안 이벤트 색상 강조 + 이벤트타입 필터 동작 |
| 알림 설정 | 채널 ON/OFF 토글 저장, 임계값 입력 저장 |
| Gap Analysis | Match Rate ≥ 90% (FAIL → PASS) |

---

## 8. 추정 공수

| 영역 | 작업 | 추정 |
|------|------|------|
| Backend | DB 마이그레이션 + 6개 라우터 | 3h |
| Frontend | 5개 컴포넌트 신규 개발 | 4h |
| Frontend | 4개 페이지 보완 | 2h |
| 테스트 | E2E 연결 + Gap 분석 | 1h |
| **합계** | | **10h** |
