-- =============================================================
-- KD Global Tec MES — PostgreSQL Schema (DDL)
-- 레벨: Dynamic | 작성: Phase 2 스키마 설계
-- DB: PostgreSQL 16 + TimescaleDB 2.x
-- =============================================================

-- 확장 설치 (최초 1회)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";      -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "timescaledb";   -- 시계열
CREATE EXTENSION IF NOT EXISTS "pg_trgm";       -- 한글/영문 LIKE 인덱스

-- =============================================================
-- 공통 도우미 함수
-- =============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

-- =============================================================
-- M6. 사용자/시스템관리 (기준정보보다 먼저 — 외래키 참조)
-- =============================================================

CREATE TABLE departments (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(20) NOT NULL UNIQUE,
    name        VARCHAR(100) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE roles (
    code        VARCHAR(50) PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    description TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE permissions (
    code        VARCHAR(100) PRIMARY KEY,   -- 예: inventory.write
    description TEXT,
    module      VARCHAR(50) NOT NULL
);

CREATE TABLE role_permissions (
    role_code       VARCHAR(50) NOT NULL REFERENCES roles(code),
    permission_code VARCHAR(100) NOT NULL REFERENCES permissions(code),
    allow           BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (role_code, permission_code)
);

CREATE TABLE users (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    emp_no           VARCHAR(20) NOT NULL UNIQUE,
    name             VARCHAR(100) NOT NULL,
    email            VARCHAR(200) NOT NULL UNIQUE,
    phone            VARCHAR(20),
    dept_id          UUID REFERENCES departments(id),
    role             VARCHAR(50) NOT NULL REFERENCES roles(code),
    status           VARCHAR(20) NOT NULL DEFAULT 'active'
                         CHECK (status IN ('active','inactive','locked')),
    scope_lines      JSONB NOT NULL DEFAULT '[]',   -- 행 수준 권한
    password_hash    TEXT NOT NULL,
    must_change_pw   BOOLEAN NOT NULL DEFAULT FALSE,
    last_login_at    TIMESTAMPTZ,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at       TIMESTAMPTZ                    -- soft delete
);
CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE INDEX idx_users_role   ON users(role);
CREATE INDEX idx_users_status ON users(status) WHERE deleted_at IS NULL;

-- 감사 로그 (append-only, 월별 파티셔닝)
CREATE TABLE audit_logs (
    id          BIGSERIAL,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    user_id     UUID REFERENCES users(id),
    event_type  VARCHAR(50) NOT NULL
                    CHECK (event_type IN (
                        'login','logout','create','update','delete',
                        'read','permission_denied','config_change'
                    )),
    module      VARCHAR(50) NOT NULL,
    target_id   TEXT,
    before_val  JSONB,
    after_val   JSONB,
    ip          INET,
    result      VARCHAR(20) NOT NULL
                    CHECK (result IN ('success','fail','denied')),
    PRIMARY KEY (id, occurred_at)
) PARTITION BY RANGE (occurred_at);

-- 파티션 예시 (배포 스크립트에서 월별 생성)
CREATE TABLE audit_logs_2026_05
    PARTITION OF audit_logs
    FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');
CREATE INDEX idx_audit_occurred ON audit_logs(occurred_at DESC);
CREATE INDEX idx_audit_user     ON audit_logs(user_id, occurred_at DESC);

CREATE TABLE notification_rules (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    metric          VARCHAR(100) NOT NULL,
    threshold_op    VARCHAR(10) NOT NULL CHECK (threshold_op IN ('>', '<', '>=', '<=', '=')),
    threshold_value NUMERIC NOT NULL,
    severity        VARCHAR(20) NOT NULL CHECK (severity IN ('info','warning','critical')),
    target_roles    VARCHAR(50)[] NOT NULL DEFAULT '{}',
    target_users    UUID[] NOT NULL DEFAULT '{}',
    channels        VARCHAR(20)[] NOT NULL DEFAULT '{popup}',
    enabled         BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE system_settings (
    key         VARCHAR(100) PRIMARY KEY,
    value       JSONB NOT NULL,
    category    VARCHAR(50) NOT NULL,
    updated_by  UUID REFERENCES users(id),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================
-- M7. 기준정보관리
-- =============================================================

CREATE TABLE code_groups (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code            VARCHAR(50) NOT NULL UNIQUE,
    name            VARCHAR(100) NOT NULL,
    prefix          VARCHAR(10),
    digit_count     SMALLINT,
    pattern         VARCHAR(100),
    use_hierarchy   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE code_items (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id    UUID NOT NULL REFERENCES code_groups(id),
    code_val    VARCHAR(50) NOT NULL,
    name        VARCHAR(200) NOT NULL,
    parent_id   UUID REFERENCES code_items(id),     -- 계층
    sort_order  SMALLINT NOT NULL DEFAULT 0,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    note        TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (group_id, code_val)
);

CREATE TABLE quality_standards (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    target_type     VARCHAR(30) NOT NULL CHECK (target_type IN ('product','process')),
    target_code     VARCHAR(50) NOT NULL,
    name            VARCHAR(200) NOT NULL,
    current_ver_id  UUID,                           -- FK 아래에서 추가
    status          VARCHAR(20) NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft','pending','active','deprecated')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE quality_standard_versions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    standard_id     UUID NOT NULL REFERENCES quality_standards(id),
    version_no      SMALLINT NOT NULL,
    effective_from  DATE NOT NULL,
    items           JSONB NOT NULL,                 -- 검사 항목 배열
    author_id       UUID REFERENCES users(id),
    approved_by     UUID REFERENCES users(id),
    approved_at     TIMESTAMPTZ,
    change_reason   TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (standard_id, version_no)
);
ALTER TABLE quality_standards
    ADD CONSTRAINT fk_qs_current_ver
    FOREIGN KEY (current_ver_id) REFERENCES quality_standard_versions(id);

CREATE TABLE work_standards (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    process_code    VARCHAR(50) NOT NULL,
    name            VARCHAR(200) NOT NULL,
    current_ver_id  UUID,
    status          VARCHAR(20) NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft','pending','active','deprecated')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE work_standard_versions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    standard_id     UUID NOT NULL REFERENCES work_standards(id),
    version_no      SMALLINT NOT NULL,
    effective_from  DATE NOT NULL,
    steps           JSONB NOT NULL,                 -- 절차 단계 배열
    work_conditions JSONB NOT NULL DEFAULT '{}',    -- 작업 조건
    wps_pqr_ref     VARCHAR(50),
    doc_url         TEXT,                           -- S3 원본
    author_id       UUID REFERENCES users(id),
    approved_by     UUID REFERENCES users(id),
    approved_at     TIMESTAMPTZ,
    change_reason   TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (standard_id, version_no)
);
ALTER TABLE work_standards
    ADD CONSTRAINT fk_ws_current_ver
    FOREIGN KEY (current_ver_id) REFERENCES work_standard_versions(id);

CREATE TABLE master_change_logs (
    id          BIGSERIAL PRIMARY KEY,
    target_type VARCHAR(50) NOT NULL,
    target_id   UUID NOT NULL,
    change_type VARCHAR(20) NOT NULL CHECK (change_type IN ('create','update','delete','approve','deprecate')),
    before_val  JSONB,
    after_val   JSONB,
    changed_by  UUID REFERENCES users(id),
    changed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reason      TEXT
);
CREATE INDEX idx_mcl_target ON master_change_logs(target_type, target_id, changed_at DESC);

-- =============================================================
-- M2. 입고재고관리
-- =============================================================

CREATE TABLE suppliers (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(50) NOT NULL UNIQUE,
    name        VARCHAR(200) NOT NULL,
    grade       VARCHAR(10),                        -- A/B/C/D
    score       NUMERIC(5,2),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at  TIMESTAMPTZ
);

CREATE TABLE inbounds (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lot_no              VARCHAR(30) NOT NULL UNIQUE, -- LOT-YYYYMMDD-{품목군}-{일련}
    item_code           VARCHAR(50) NOT NULL,
    item_name           VARCHAR(200) NOT NULL,
    spec                TEXT,
    weight_kg           NUMERIC(12,3),
    qty                 NUMERIC(12,3) NOT NULL,
    unit                VARCHAR(20) NOT NULL DEFAULT 'EA',
    supplier_id         UUID REFERENCES suppliers(id),
    inbound_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    inspection_result   VARCHAR(20) DEFAULT 'pending'
                            CHECK (inspection_result IN ('pending','pass','fail','conditional')),
    operator_id         UUID REFERENCES users(id),
    status              VARCHAR(20) NOT NULL DEFAULT 'active'
                            CHECK (status IN ('active','partially_used','exhausted','returned')),
    erp_ref             VARCHAR(100),               -- 이카운트 ERP 참조번호
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ
);
CREATE INDEX idx_inbound_lot        ON inbounds(lot_no);
CREATE INDEX idx_inbound_item       ON inbounds(item_code, inbound_at DESC);
CREATE INDEX idx_inbound_supplier   ON inbounds(supplier_id, inbound_at DESC);

CREATE TABLE lots (
    lot_no          VARCHAR(30) PRIMARY KEY,
    inbound_id      UUID NOT NULL REFERENCES inbounds(id),
    current_stage   VARCHAR(30) NOT NULL DEFAULT 'stored'
                        CHECK (current_stage IN ('stored','in_process','shipped','returned')),
    remain_qty      NUMERIC(12,3) NOT NULL,
    unit            VARCHAR(20) NOT NULL DEFAULT 'EA',
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE lot_traces (
    id          BIGSERIAL PRIMARY KEY,
    lot_no      VARCHAR(30) NOT NULL REFERENCES lots(lot_no),
    stage       VARCHAR(30) NOT NULL,               -- inbound / process / inspection / shipment
    ref_id      UUID,                               -- 참조 엔티티 ID
    qty_used    NUMERIC(12,3) NOT NULL DEFAULT 0,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    note        TEXT
);
CREATE INDEX idx_lot_trace_lot ON lot_traces(lot_no, occurred_at DESC);

CREATE TABLE erp_sync_logs (
    id          BIGSERIAL PRIMARY KEY,
    inbound_id  UUID REFERENCES inbounds(id),
    erp_qty     NUMERIC(12,3),
    mes_qty     NUMERIC(12,3),
    matched     BOOLEAN NOT NULL,
    synced_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    error_msg   TEXT
);

CREATE TABLE inbound_validations (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    inbound_id  UUID NOT NULL REFERENCES inbounds(id),
    rule_code   VARCHAR(50) NOT NULL,
    result      VARCHAR(10) NOT NULL CHECK (result IN ('pass','fail','warn')),
    message     TEXT,
    checked_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================
-- M3. 수주견적AI관리
-- =============================================================

CREATE TABLE customers (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(50) NOT NULL UNIQUE,
    name        VARCHAR(200) NOT NULL,
    contact     VARCHAR(100),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at  TIMESTAMPTZ
);

CREATE TABLE drawings (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    drawing_no      VARCHAR(100) NOT NULL,
    file_format     VARCHAR(10) NOT NULL CHECK (file_format IN ('DWG','PDF','DXF','STEP')),
    file_size_mb    NUMERIC(8,2),
    s3_key          TEXT NOT NULL,                  -- S3 원본 경로
    customer_id     UUID REFERENCES customers(id),
    uploaded_by     UUID REFERENCES users(id),
    status          VARCHAR(20) NOT NULL DEFAULT 'uploaded'
                        CHECK (status IN ('uploaded','parsing','parsed','failed')),
    version_no      SMALLINT NOT NULL DEFAULT 1,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE quotations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    drawing_id      UUID REFERENCES drawings(id),
    customer_id     UUID NOT NULL REFERENCES customers(id),
    material_cost   NUMERIC(15,2) NOT NULL DEFAULT 0,
    process_cost    NUMERIC(15,2) NOT NULL DEFAULT 0,
    margin_rate     NUMERIC(5,2) NOT NULL DEFAULT 0, -- %
    total_amount    NUMERIC(15,2) NOT NULL DEFAULT 0,
    accuracy_pred   NUMERIC(5,2),                   -- AI 예측 정확도 %
    status          VARCHAR(20) NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft','submitted','approved','rejected','expired')),
    valid_until     DATE,
    created_by      UUID REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE TABLE quotation_lines (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_id    UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
    process_name    VARCHAR(100) NOT NULL,
    qty             NUMERIC(12,3) NOT NULL DEFAULT 1,
    unit_price      NUMERIC(15,2) NOT NULL DEFAULT 0,
    amount          NUMERIC(15,2) NOT NULL DEFAULT 0,
    is_ai_predicted BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order      SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE boms (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_id    UUID NOT NULL REFERENCES quotations(id),
    parent_id       UUID REFERENCES boms(id),       -- 트리
    item_code       VARCHAR(50) NOT NULL,
    item_name       VARCHAR(200) NOT NULL,
    qty_required    NUMERIC(12,3) NOT NULL DEFAULT 1,
    unit            VARCHAR(20) NOT NULL DEFAULT 'EA',
    level_depth     SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE routings (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bom_id          UUID NOT NULL REFERENCES boms(id),
    seq_no          SMALLINT NOT NULL,
    process_name    VARCHAR(100) NOT NULL,
    equipment_code  VARCHAR(50),
    std_time_min    NUMERIC(10,2),
    note            TEXT
);

CREATE TABLE approval_logs (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_id UUID NOT NULL REFERENCES quotations(id),
    step        SMALLINT NOT NULL,                  -- 1: 담당자, 2: 경영진
    actor_id    UUID REFERENCES users(id),
    action      VARCHAR(20) NOT NULL CHECK (action IN ('submit','approve','reject','revise')),
    reason      TEXT,
    acted_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE orders (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_no        VARCHAR(50) NOT NULL UNIQUE,
    quotation_id    UUID REFERENCES quotations(id),
    customer_id     UUID NOT NULL REFERENCES customers(id),
    delivery_date   DATE NOT NULL,
    status          VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
                        CHECK (status IN (
                            'DRAFT','CONFIRMED','IN_PRODUCTION','SHIPPED','COMPLETED','CANCELLED'
                        )),
    erp_ref         VARCHAR(100),
    created_by      UUID REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);
CREATE INDEX idx_orders_customer  ON orders(customer_id, created_at DESC);
CREATE INDEX idx_orders_status    ON orders(status) WHERE deleted_at IS NULL;
CREATE INDEX idx_orders_delivery  ON orders(delivery_date) WHERE status NOT IN ('COMPLETED','CANCELLED');

-- =============================================================
-- M4. 출하물류관리
-- =============================================================

CREATE TABLE shipments (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shipment_no     VARCHAR(50) NOT NULL UNIQUE,
    order_id        UUID REFERENCES orders(id),
    customer_id     UUID NOT NULL REFERENCES customers(id),
    lot_no          VARCHAR(30) REFERENCES lots(lot_no),
    qty             NUMERIC(12,3) NOT NULL,
    planned_ship_dt DATE NOT NULL,
    actual_ship_dt  DATE,
    status          VARCHAR(20) NOT NULL DEFAULT 'planned'
                        CHECK (status IN ('planned','ready','shipped','delivered','delayed')),
    erp_ref         VARCHAR(100),
    created_by      UUID REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_shipment_lot    ON shipments(lot_no);
CREATE INDEX idx_shipment_order  ON shipments(order_id);
CREATE INDEX idx_shipment_status ON shipments(status, planned_ship_dt);

CREATE TABLE inspections (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lot_no          VARCHAR(30) NOT NULL REFERENCES lots(lot_no),
    insp_type       VARCHAR(30) NOT NULL
                        CHECK (insp_type IN ('pressure','airtight','vacuum','visual','dimensional','functional')),
    measured_value  NUMERIC(15,4),
    standard_ref_id UUID REFERENCES quality_standard_versions(id),
    result          VARCHAR(10) NOT NULL CHECK (result IN ('pass','fail','conditional')),
    inspector_id    UUID REFERENCES users(id),
    retest_of       UUID REFERENCES inspections(id),   -- 재검사 연결
    inspected_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    note            TEXT
);
CREATE INDEX idx_insp_lot ON inspections(lot_no, inspected_at DESC);

CREATE TABLE claims (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id     UUID NOT NULL REFERENCES customers(id),
    lot_no          VARCHAR(30) REFERENCES lots(lot_no),
    defect_type     VARCHAR(50) NOT NULL,
    root_process    VARCHAR(50),                    -- 자동 추적 결과
    status          VARCHAR(20) NOT NULL DEFAULT 'open'
                        CHECK (status IN ('open','investigating','resolved','closed')),
    action_plan     TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================
-- M5. 공정관리
-- =============================================================

CREATE TABLE wps_pqr (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wps_no          VARCHAR(50) NOT NULL UNIQUE,
    pqr_no          VARCHAR(50),
    joint_type      VARCHAR(50),
    current_a       NUMERIC(8,2),
    voltage_v       NUMERIC(8,2),
    speed_cmpm      NUMERIC(8,2),
    gas_type        VARCHAR(50),
    status          VARCHAR(20) NOT NULL DEFAULT 'active'
                        CHECK (status IN ('draft','active','deprecated')),
    doc_url         TEXT,                           -- S3 첨부
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE process_results (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lot_no          VARCHAR(30) REFERENCES lots(lot_no),
    process_code    VARCHAR(50) NOT NULL,
    equipment_code  VARCHAR(50),
    worker_id       UUID REFERENCES users(id),
    wps_pqr_id      UUID REFERENCES wps_pqr(id),
    qty_good        NUMERIC(12,3) NOT NULL DEFAULT 0,
    qty_defect      NUMERIC(12,3) NOT NULL DEFAULT 0,
    started_at      TIMESTAMPTZ NOT NULL,
    ended_at        TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_proc_res_lot      ON process_results(lot_no, started_at DESC);
CREATE INDEX idx_proc_res_process  ON process_results(process_code, started_at DESC);
CREATE INDEX idx_proc_res_equip    ON process_results(equipment_code, started_at DESC);

-- TimescaleDB 시계열 테이블 (초~분 단위 센서 데이터)
CREATE TABLE process_metrics (
    time            TIMESTAMPTZ NOT NULL,
    equipment_code  VARCHAR(50) NOT NULL,
    metric_type     VARCHAR(30) NOT NULL,           -- speed/pressure/current/temp
    value           DOUBLE PRECISION NOT NULL,
    unit            VARCHAR(20)
);
SELECT create_hypertable('process_metrics', 'time', chunk_time_interval => INTERVAL '1 day');
CREATE INDEX idx_pm_equip_metric ON process_metrics(equipment_code, metric_type, time DESC);
-- 보존 정책 (90일 후 자동 삭제)
SELECT add_retention_policy('process_metrics', INTERVAL '90 days');

CREATE TABLE process_thresholds (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    process_code    VARCHAR(50) NOT NULL,
    equipment_code  VARCHAR(50),
    metric_type     VARCHAR(30) NOT NULL,
    lower_val       NUMERIC(15,4),
    upper_val       NUMERIC(15,4),
    updated_by      UUID REFERENCES users(id),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (process_code, equipment_code, metric_type)
);

CREATE TABLE process_events (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    equipment_code  VARCHAR(50) NOT NULL,
    metric_type     VARCHAR(30) NOT NULL,
    value           NUMERIC(15,4) NOT NULL,
    threshold_id    UUID REFERENCES process_thresholds(id),
    severity        VARCHAR(20) NOT NULL CHECK (severity IN ('info','warning','critical')),
    occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ack_by          UUID REFERENCES users(id),
    ack_at          TIMESTAMPTZ
);
CREATE INDEX idx_pe_equip ON process_events(equipment_code, occurred_at DESC);
CREATE INDEX idx_pe_unacked ON process_events(occurred_at DESC) WHERE ack_at IS NULL;

-- =============================================================
-- M8. 데이터관리
-- =============================================================

CREATE TABLE data_sources (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_type     VARCHAR(30) NOT NULL CHECK (source_type IN ('ERP','IoT','process','quality','external')),
    name            VARCHAR(100) NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active','error','disabled')),
    last_synced_at  TIMESTAMPTZ,
    config          JSONB NOT NULL DEFAULT '{}'
);

CREATE TABLE digital_thread_nodes (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lot_no      VARCHAR(30) REFERENCES lots(lot_no),
    stage       VARCHAR(30) NOT NULL CHECK (stage IN ('drawing','bom','production','quality','shipment')),
    ref_id      UUID NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE digital_thread_links (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    from_node   UUID NOT NULL REFERENCES digital_thread_nodes(id),
    to_node     UUID NOT NULL REFERENCES digital_thread_nodes(id),
    status      VARCHAR(20) NOT NULL DEFAULT 'ok'
                    CHECK (status IN ('ok','warning','broken')),
    checked_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE export_jobs (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requested_by UUID REFERENCES users(id),
    scope       JSONB NOT NULL,
    format      VARCHAR(10) NOT NULL CHECK (format IN ('CSV','XLSX','JSON')),
    status      VARCHAR(20) NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','processing','done','failed')),
    s3_key      TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

CREATE TABLE ml_datasets (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_type  VARCHAR(50) NOT NULL,               -- quotation / delivery / defect
    name        VARCHAR(200) NOT NULL,
    row_count   INTEGER,
    score_accuracy  NUMERIC(5,2),                   -- % (목표 85+)
    score_integrity NUMERIC(5,2),
    score_linkage   NUMERIC(5,2),
    status      VARCHAR(20) NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft','ready','training','archived')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at  TIMESTAMPTZ
);

CREATE TABLE ml_dataset_versions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dataset_id  UUID NOT NULL REFERENCES ml_datasets(id),
    version_no  SMALLINT NOT NULL,
    s3_key      TEXT NOT NULL,
    row_count   INTEGER,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (dataset_id, version_no)
);

-- =============================================================
-- M10. KPI 관리
-- =============================================================

CREATE TABLE kpi_targets (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kpi_code            VARCHAR(50) NOT NULL UNIQUE,
    name                VARCHAR(200) NOT NULL,
    category            VARCHAR(30) NOT NULL CHECK (category IN ('productivity','quality','delivery','cost')),
    unit                VARCHAR(20) NOT NULL,
    target_value        NUMERIC(15,4) NOT NULL,
    warning_threshold   NUMERIC(15,4) NOT NULL,
    critical_threshold  NUMERIC(15,4) NOT NULL,
    aggregation         VARCHAR(20) NOT NULL CHECK (aggregation IN ('avg','sum','count','rate')),
    scope_processes     VARCHAR(50)[] NOT NULL DEFAULT '{}',
    direction           VARCHAR(20) NOT NULL CHECK (direction IN ('higher_better','lower_better')),
    data_source_module  VARCHAR(10) NOT NULL,        -- M1~M10 참조 모듈
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by          UUID REFERENCES users(id)
);

-- KPI 목표값 변경 이력
CREATE TABLE kpi_target_history (
    id          BIGSERIAL PRIMARY KEY,
    kpi_id      UUID NOT NULL REFERENCES kpi_targets(id),
    before_val  JSONB NOT NULL,
    after_val   JSONB NOT NULL,
    reason      TEXT NOT NULL,
    changed_by  UUID REFERENCES users(id),
    changed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================
-- M1. AI 대시보드 (설정 테이블만)
-- =============================================================

CREATE TABLE dashboard_settings (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID REFERENCES users(id),
    layout      JSONB NOT NULL DEFAULT '{}',        -- 위젯 배치
    refresh_sec SMALLINT NOT NULL DEFAULT 60,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================
-- 머티리얼라이즈드 뷰 (집계)
-- =============================================================

-- KPI 월별 집계 (배치 새로고침)
CREATE MATERIALIZED VIEW kpi_metrics_monthly AS
SELECT
    kt.id AS kpi_id,
    kt.kpi_code,
    DATE_TRUNC('month', NOW()) AS bucket,
    NULL::NUMERIC AS value          -- 실제 값은 배치 쿼리로 채움
FROM kpi_targets kt;
CREATE UNIQUE INDEX ON kpi_metrics_monthly(kpi_id, bucket);

-- 공급처 품질 집계
CREATE MATERIALIZED VIEW supplier_quality AS
SELECT
    i.supplier_id,
    DATE_TRUNC('month', i.inbound_at) AS period,
    COUNT(*)::INTEGER AS delivery_count,
    SUM(CASE WHEN i.inspection_result = 'fail' THEN 1 ELSE 0 END)::INTEGER AS fail_count,
    ROUND(
        SUM(CASE WHEN i.inspection_result = 'fail' THEN 1 ELSE 0 END)::NUMERIC
        / NULLIF(COUNT(*), 0) * 100, 2
    ) AS defect_rate
FROM inbounds i
WHERE i.deleted_at IS NULL
GROUP BY i.supplier_id, DATE_TRUNC('month', i.inbound_at);
CREATE UNIQUE INDEX ON supplier_quality(supplier_id, period);

-- =============================================================
-- 시드 데이터 (기본 역할)
-- =============================================================

INSERT INTO roles (code, name, description) VALUES
    ('ADMIN',       '시스템관리자',     '전체 권한'),
    ('MANAGER',     '공장장/부서장',    '조회·승인 권한'),
    ('ENGINEER',    '엔지니어',         '공정·품질 입력'),
    ('OPERATOR',    '현장 작업자',      '작업지시 수행'),
    ('SALES',       '영업담당',         '수주·견적 관리'),
    ('VIEWER',      '조회 전용',        '읽기 전용')
ON CONFLICT (code) DO NOTHING;

INSERT INTO system_settings (key, value, category) VALUES
    ('erp.sync.interval_min',   '60',       'integration'),
    ('iot.poll.interval_sec',   '5',        'iot'),
    ('audit.retention_days',    '1825',     'compliance'),
    ('ai.confidence.threshold', '0.75',     'ai'),
    ('lot.prefix',              '"LOT"',    'inventory')
ON CONFLICT (key) DO NOTHING;
