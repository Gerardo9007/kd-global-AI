"""M5 IoT Tables — equipment, process_records, equipment_alarms, iot_thresholds, equipment_metrics

Revision ID: 003
Revises: 002
Create Date: 2026-05-29
"""
from alembic import op
import sqlalchemy as sa

revision = "003"
down_revision = "002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ──────────────────────────────────────────────────
    # 1. 설비 마스터
    # ──────────────────────────────────────────────────
    op.create_table(
        "equipment",
        sa.Column("id",              sa.String(20),  primary_key=True),
        sa.Column("code",            sa.String(20),  nullable=False, unique=True),
        sa.Column("name",            sa.String(100), nullable=False),
        sa.Column("line",            sa.String(50),  nullable=False),
        sa.Column("type",            sa.String(20),  nullable=False),
        sa.Column("status",          sa.String(20),  nullable=False, server_default="idle"),
        sa.Column("ip_address",      sa.String(45),  nullable=True),
        sa.Column("modbus_unit_id",  sa.SmallInteger(), nullable=True),
        sa.Column("created_at",      sa.TIMESTAMP(timezone=True), nullable=False,
                  server_default=sa.text("NOW()")),
    )

    # 설비 8대 초기 데이터
    op.execute("""
        INSERT INTO equipment (id, code, name, line, type, modbus_unit_id) VALUES
        ('LASER-01', 'LASER-01', '레이저커팅1',  'LINE-A', 'LASER', 1),
        ('LASER-02', 'LASER-02', '레이저커팅2',  'LINE-A', 'LASER', 2),
        ('BEND-01',  'BEND-01',  '벤딩기1',      'LINE-A', 'BEND',  3),
        ('WELD-01',  'WELD-01',  '용접로봇1',    'LINE-B', 'WELD',  4),
        ('WELD-02',  'WELD-02',  '용접로봇2',    'LINE-B', 'WELD',  5),
        ('CNC-01',   'CNC-01',   'CNC밀링1',     'LINE-B', 'CNC',   6),
        ('CNC-02',   'CNC-02',   'CNC밀링2',     'LINE-B', 'CNC',   7),
        ('PICK-01',  'PICK-01',  '피클링탱크',   'LINE-C', 'PICK',  8)
    """)

    # ──────────────────────────────────────────────────
    # 2. 공정실적
    # ──────────────────────────────────────────────────
    op.create_table(
        "process_records",
        sa.Column("id",                sa.UUID(),       primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("lot_no",            sa.String(30),   nullable=False),
        sa.Column("order_no",          sa.String(30),   nullable=True),
        sa.Column("equipment_id",      sa.String(20),   sa.ForeignKey("equipment.id"), nullable=False),
        sa.Column("process_step",      sa.String(50),   nullable=False),
        sa.Column("operator_id",       sa.String(50),   nullable=False),
        sa.Column("started_at",        sa.TIMESTAMP(timezone=True), nullable=False),
        sa.Column("ended_at",          sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("actual_qty",        sa.Integer(),    nullable=False),
        sa.Column("defect_qty",        sa.Integer(),    nullable=False, server_default="0"),
        sa.Column("defect_reason",     sa.String(200),  nullable=True),
        sa.Column("status",            sa.String(20),   nullable=False, server_default="normal"),
        sa.Column("notes",             sa.Text(),       nullable=True),
        sa.Column("client_request_id", sa.String(100),  unique=True, nullable=True),
        sa.Column("created_at",        sa.TIMESTAMP(timezone=True), nullable=False,
                  server_default=sa.text("NOW()")),
        sa.Column("updated_at",        sa.TIMESTAMP(timezone=True), nullable=False,
                  server_default=sa.text("NOW()")),
    )
    op.execute("""
        ALTER TABLE process_records
        ADD CONSTRAINT chk_process_records_actual_qty CHECK (actual_qty >= 0),
        ADD CONSTRAINT chk_process_records_defect_qty CHECK (defect_qty >= 0)
    """)
    op.create_index("idx_process_records_lot_no",       "process_records", ["lot_no"])
    op.create_index("idx_process_records_equipment_id", "process_records", ["equipment_id"])
    op.create_index("idx_process_records_operator_id",  "process_records", ["operator_id"])
    op.create_index("idx_process_records_started_at",   "process_records", ["started_at"],
                    postgresql_ops={"started_at": "DESC"})
    op.create_index("idx_process_records_status",       "process_records", ["status"])

    # ──────────────────────────────────────────────────
    # 3. 설비 알람
    # ──────────────────────────────────────────────────
    op.create_table(
        "equipment_alarms",
        sa.Column("id",           sa.UUID(),       primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("equipment_id", sa.String(20),   sa.ForeignKey("equipment.id"), nullable=False),
        sa.Column("alarm_code",   sa.String(50),   nullable=False),
        sa.Column("level",        sa.String(20),   nullable=False),
        sa.Column("message",      sa.String(500),  nullable=False),
        sa.Column("occurred_at",  sa.TIMESTAMP(timezone=True), nullable=False,
                  server_default=sa.text("NOW()")),
        sa.Column("resolved_at",  sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("resolved_by",  sa.String(50),   nullable=True),
        sa.Column("ack",          sa.Boolean(),    nullable=False, server_default="FALSE"),
        sa.Column("ack_by",       sa.String(50),   nullable=True),
        sa.Column("ack_at",       sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("ack_note",     sa.Text(),       nullable=True),
    )
    op.create_index("idx_equipment_alarms_equipment_id", "equipment_alarms", ["equipment_id"])
    op.create_index("idx_equipment_alarms_occurred_at",  "equipment_alarms", ["occurred_at"],
                    postgresql_ops={"occurred_at": "DESC"})
    op.create_index("idx_equipment_alarms_unacked",      "equipment_alarms", ["ack"],
                    postgresql_where=sa.text("ack = FALSE"))

    # ──────────────────────────────────────────────────
    # 4. IoT 임계값 설정
    # ──────────────────────────────────────────────────
    op.create_table(
        "iot_thresholds",
        sa.Column("equipment_id",   sa.String(20),     sa.ForeignKey("equipment.id"), nullable=False),
        sa.Column("metric",         sa.String(50),     nullable=False),
        sa.Column("warning_value",  sa.Numeric(10, 3), nullable=True),
        sa.Column("critical_value", sa.Numeric(10, 3), nullable=True),
        sa.Column("unit",           sa.String(20),     nullable=False),
        sa.Column("updated_at",     sa.TIMESTAMP(timezone=True), nullable=False,
                  server_default=sa.text("NOW()")),
        sa.Column("updated_by",     sa.String(50),     nullable=True),
    )
    op.execute("""
        ALTER TABLE iot_thresholds ADD PRIMARY KEY (equipment_id, metric)
    """)

    # 기본 임계값 (온도 75°C warning / 80°C critical, 전류 200A warning / 250A critical)
    threshold_rows = []
    for equip_id in [
        'LASER-01', 'LASER-02', 'BEND-01', 'WELD-01',
        'WELD-02', 'CNC-01', 'CNC-02', 'PICK-01',
    ]:
        threshold_rows.append(f"('{equip_id}', 'temperature', 75.0, 80.0, '℃')")
        threshold_rows.append(f"('{equip_id}', 'current',     200.0, 250.0, 'A')")
        threshold_rows.append(f"('{equip_id}', 'pressure',    5.5, 6.0, 'kPa')")

    op.execute(f"""
        INSERT INTO iot_thresholds (equipment_id, metric, warning_value, critical_value, unit)
        VALUES {', '.join(threshold_rows)}
    """)

    # ──────────────────────────────────────────────────
    # 5. IoT 메트릭 시계열 (월별 파티셔닝)
    # ──────────────────────────────────────────────────
    op.execute("""
        CREATE TABLE equipment_metrics (
            id            BIGSERIAL,
            equipment_id  VARCHAR(20)   NOT NULL,
            recorded_at   TIMESTAMPTZ   NOT NULL,
            temperature   NUMERIC(6,2),
            pressure      NUMERIC(7,3),
            current       NUMERIC(7,2),
            speed         NUMERIC(7,2),
            is_running    BOOLEAN,
            raw_status    VARCHAR(20),
            is_anomaly    BOOLEAN NOT NULL DEFAULT FALSE
        ) PARTITION BY RANGE (recorded_at)
    """)
    op.execute("""
        CREATE TABLE equipment_metrics_2026_05
            PARTITION OF equipment_metrics
            FOR VALUES FROM ('2026-05-01') TO ('2026-06-01')
    """)
    op.execute("""
        CREATE TABLE equipment_metrics_2026_06
            PARTITION OF equipment_metrics
            FOR VALUES FROM ('2026-06-01') TO ('2026-07-01')
    """)
    op.execute("""
        CREATE TABLE equipment_metrics_2026_07
            PARTITION OF equipment_metrics
            FOR VALUES FROM ('2026-07-01') TO ('2026-08-01')
    """)
    op.execute("""
        CREATE INDEX idx_metrics_equipment_recorded
            ON equipment_metrics(equipment_id, recorded_at DESC)
    """)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS equipment_metrics CASCADE")
    op.drop_table("iot_thresholds")
    op.drop_index("idx_equipment_alarms_unacked",      "equipment_alarms")
    op.drop_index("idx_equipment_alarms_occurred_at",  "equipment_alarms")
    op.drop_index("idx_equipment_alarms_equipment_id", "equipment_alarms")
    op.drop_table("equipment_alarms")
    op.drop_index("idx_process_records_status",       "process_records")
    op.drop_index("idx_process_records_started_at",   "process_records")
    op.drop_index("idx_process_records_operator_id",  "process_records")
    op.drop_index("idx_process_records_equipment_id", "process_records")
    op.drop_index("idx_process_records_lot_no",       "process_records")
    op.drop_table("process_records")
    op.drop_table("equipment")
