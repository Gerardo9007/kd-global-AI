# DB 스키마 설계 — KD Global Tec MES

> Phase 2 산출물 | PostgreSQL 16 + TimescaleDB 2.x

---

## 1. 전체 ERD 개요

```
[M7 기준정보]
 code_groups ──< code_items (계층)
 quality_standards ──< quality_standard_versions
 work_standards ──< work_standard_versions

[M6 사용자관리]
 departments ──< users
 roles >──< permissions (via role_permissions)
 users ──< audit_logs (append-only, 월별 파티션)

[M2 입고재고]
 suppliers ──< inbounds ──< lots ──< lot_traces
                        └──< erp_sync_logs
                        └──< inbound_validations

[M3 수주견적]
 customers ──< orders ──< quotations ──< quotation_lines
 drawings ──> quotations
 quotations ──< boms (트리)
 boms ──< routings
 quotations ──< approval_logs

[M4 출하물류]
 orders ──< shipments
 lots ──< shipments
 lots ──< inspections (재검사: inspections ──> inspections)
 customers ──< claims
 lots ──< claims

[M5 공정관리]
 lots ──< process_results
 wps_pqr ──< process_results
 process_thresholds ──< process_events
 process_metrics [TimescaleDB 하이퍼테이블]

[M8 데이터관리]
 lots ──< digital_thread_nodes ──< digital_thread_links
 ml_datasets ──< ml_dataset_versions

[M10 KPI]
 kpi_targets ──< kpi_target_history
 kpi_metrics_monthly [Materialized View]

[M1 대시보드]
 dashboard_settings (사용자별 레이아웃)
```

---

## 2. 저장소별 엔티티 분류

### PostgreSQL (관계형 — 정합성·트랜잭션)

| 모듈 | 테이블 |
|------|--------|
| M6 | `departments`, `users`, `roles`, `permissions`, `role_permissions`, `audit_logs`, `notification_rules`, `system_settings` |
| M7 | `code_groups`, `code_items`, `quality_standards`, `quality_standard_versions`, `work_standards`, `work_standard_versions`, `master_change_logs` |
| M2 | `suppliers`, `inbounds`, `lots`, `lot_traces`, `erp_sync_logs`, `inbound_validations` |
| M3 | `customers`, `orders`, `drawings`, `quotations`, `quotation_lines`, `boms`, `routings`, `approval_logs` |
| M4 | `shipments`, `inspections`, `claims` |
| M5 | `wps_pqr`, `process_results`, `process_thresholds`, `process_events` |
| M8 | `data_sources`, `digital_thread_nodes`, `digital_thread_links`, `export_jobs`, `ml_datasets`, `ml_dataset_versions` |
| M10 | `kpi_targets`, `kpi_target_history` |
| M1 | `dashboard_settings` |

### TimescaleDB (시계열 — 고빈도 IoT 데이터)

| 테이블 | 용도 | Chunk | 보존 |
|--------|------|-------|------|
| `process_metrics` | 설비 센서 데이터 (speed/pressure/current/temp) | 1일 | 90일 (원시), 3년 (집계) |

### MongoDB (비정형 — 스키마 가변)

| 컬렉션 | 용도 | 모듈 |
|--------|------|------|
| `inbound_attachments` | 시험성적서, 입고 사진 | M2 |
| `parse_results` | CAD 도면 AI 인식 결과 (가변 JSON) | M3 |
| `cad_features` | 도면에서 추출된 형상 특징 (대량) | M3 |
| `wps_attachments` | WPS/PQR 첨부 문서 | M5 |
| `ai_query_history` | AI Agent 질의/응답 이력 | M9 |
| `raw_telemetry` | IoT 원시 데이터 (장기 보관) | M8 |

### S3 (대용량 파일)

| 버킷 경로 | 내용 | 모듈 |
|----------|------|------|
| `cad/raw/{drawing_id}` | 도면 원본 (DWG/PDF/STEP) | M3 |
| `standards/{version_id}` | 품질·작업 표준 문서 | M7 |
| `exports/{job_id}` | 대용량 데이터 내보내기 | M8 |
| `ml-snapshots/{dataset_id}/{version_no}` | ML 학습 데이터 스냅샷 | M8 |

### Redis (캐시)

| 키 패턴 | 내용 | TTL |
|---------|------|-----|
| `kpi:summary` | KPI 집계 최신값 | 5분 |
| `codes:{group_id}` | 코드 테이블 | 1시간 |
| `user:{user_id}:perms` | 사용자 권한 | 10분 |
| `iot:{equip_id}:status` | 설비 실시간 상태 | 30초 |
| `settings` | 시스템 설정 | 1시간 |

---

## 3. 공통 설계 원칙

### 3.1 PK / 감사 컬럼

```sql
-- 모든 테이블 공통
id          UUID PRIMARY KEY DEFAULT gen_random_uuid()
created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
created_by  UUID REFERENCES users(id)   -- 필요한 테이블만
deleted_at  TIMESTAMPTZ                 -- Soft delete 적용 테이블만
```

### 3.2 Soft Delete 적용 테이블

| 테이블 | 이유 |
|--------|------|
| `users` | 퇴직 처리 (이력 보존) |
| `inbounds` | 사용된 LOT 삭제 불가 |
| `customers`, `orders`, `quotations` | 거래 이력 보존 |
| `suppliers` | 거래 이력 보존 |
| `code_items` | `is_active` 플래그 사용 (참조 무결성) |
| `ml_datasets` | 버전·스냅샷 보존 |

### 3.3 파티셔닝

| 테이블 | 방식 | 기준 |
|--------|------|------|
| `audit_logs` | RANGE | `occurred_at` 월별 |
| `process_metrics` | TimescaleDB Chunk | `time` 1일 |

### 3.4 버전 관리 (불변)

| 엔티티 | 버전 테이블 | 특이사항 |
|--------|------------|---------|
| `quality_standards` | `quality_standard_versions` | 승인 후 수정 불가 |
| `work_standards` | `work_standard_versions` | 승인 후 수정 불가 |
| `ml_datasets` | `ml_dataset_versions` | S3 스냅샷 연결 |

---

## 4. 핵심 비즈니스 규칙 (DB 레벨 강제)

| 규칙 | 구현 |
|------|------|
| LOT 번호 유일성 | `UNIQUE (lot_no)` on `inbounds` |
| 사용된 LOT 삭제 불가 | 애플리케이션 레이어 검사 (`lot_traces` 참조) |
| 감사 로그 수정 불가 | `INSERT`만 허용 (DB 역할 권한) |
| 임계값 하드코딩 금지 | `process_thresholds` 테이블 관리 |
| 최소 1명의 ADMIN | 애플리케이션 레이어 검사 |
| KPI 목표값 변경 사유 필수 | `reason TEXT NOT NULL` in `kpi_target_history` |
| 검사 미통과 LOT 출하 불가 | `shipment_eligibility` 뷰 / 서비스 레이어 |
| 코드 중복 방지 | `UNIQUE (group_id, code_val)` on `code_items` |

---

## 5. 마이그레이션 규칙

- 도구: **Alembic** (FastAPI 백엔드)
- 파일명: `YYYYMMDD_HHMM_{description}.py`
- 롤백 필수: `downgrade()` 함수 항상 구현
- 운영 배포: 무중단 (`ADD COLUMN`, `CREATE INDEX CONCURRENTLY` 사용)
- 컬럼 삭제: 2단계 (1. nullable→기본값, 2. 다음 배포에서 제거)

---

## 6. 인덱스 전략

| 유형 | 대상 |
|------|------|
| 조회 빈도 높은 FK | `lot_no`, `order_id`, `customer_id`, `user_id` |
| 날짜 범위 조회 | `created_at DESC`, `occurred_at DESC` |
| 부분 인덱스 | `WHERE deleted_at IS NULL`, `WHERE ack_at IS NULL` |
| GIN | `scope_lines JSONB`, `items JSONB` (검색 필요 시) |
| TimescaleDB | `equipment_code, metric_type, time DESC` |
