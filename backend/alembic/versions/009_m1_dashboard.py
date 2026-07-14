"""M1 dashboard settings and alarm ack log tables + materialized views

Revision ID: 009
Revises: 008
Create Date: 2026-06-08
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision = "009"
down_revision = "008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── dashboard_settings ────────────────────────────────────────────────────
    op.create_table(
        "dashboard_settings",
        sa.Column(
            "id", UUID(as_uuid=True), primary_key=True,
            server_default=sa.text("gen_random_uuid()")
        ),
        sa.Column("key", sa.String(100), nullable=False, unique=True),
        sa.Column("value", sa.Float, nullable=False),
        sa.Column("unit", sa.String(20), nullable=True),
        sa.Column("description", sa.String(200), nullable=True),
        sa.Column(
            "updated_by", UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column(
            "updated_at", sa.TIMESTAMP(timezone=True),
            server_default=sa.text("NOW()"), nullable=False
        ),
    )

    # Default threshold values
    op.execute("""
        INSERT INTO dashboard_settings (key, value, unit, description) VALUES
        ('defect_rate_threshold',         3.0,  '%',  '불량률 임계값'),
        ('equipment_utilization_threshold', 70.0, '%', '설비가동률 임계값 (이 이하면 critical)'),
        ('equipment_utilization_warning',   80.0, '%', '설비가동률 경고값 (이 이하면 warning)')
        ON CONFLICT (key) DO NOTHING;
    """)

    # ── alarm_ack_log ─────────────────────────────────────────────────────────
    op.create_table(
        "alarm_ack_log",
        sa.Column(
            "id", UUID(as_uuid=True), primary_key=True,
            server_default=sa.text("gen_random_uuid()")
        ),
        sa.Column(
            "alarm_id", sa.BigInteger,
            sa.ForeignKey("alarms.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column(
            "acked_by", UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column(
            "acked_at", sa.TIMESTAMP(timezone=True),
            server_default=sa.text("NOW()"), nullable=False
        ),
        sa.Column("note", sa.Text, nullable=True),
    )
    op.create_index("ix_alarm_ack_log_alarm_id", "alarm_ack_log", ["alarm_id"])

    # ── Materialized views ────────────────────────────────────────────────────

    # 1) 오늘 요약 (1분 갱신 권장)
    op.execute("""
        CREATE MATERIALIZED VIEW IF NOT EXISTS v_dashboard_summary_today AS
        SELECT
            COUNT(CASE WHEN pr.status = 'completed' THEN 1 END)          AS production_count,
            COALESCE(
                AVG(CASE WHEN pr.defect_count > 0
                    THEN pr.defect_count::float / NULLIF(pr.quantity, 0)
                    ELSE 0 END) * 100,
                0
            )                                                              AS defect_rate,
            COUNT(CASE WHEN e.status = 'running' THEN 1 END)::float
                / NULLIF(COUNT(e.id), 0) * 100                            AS equipment_utilization,
            COUNT(CASE WHEN s.status = 'delayed' THEN 1 END)             AS shipment_delayed
        FROM process_records pr
        CROSS JOIN equipment e
        LEFT JOIN shipments s ON s.planned_date = CURRENT_DATE
        WHERE pr.started_at >= CURRENT_DATE;
    """)
    op.execute("""
        CREATE UNIQUE INDEX IF NOT EXISTS uix_v_dashboard_summary_today
        ON v_dashboard_summary_today ((true));
    """)

    # 2) 공정별 생산량 (1분 갱신 권장)
    op.execute("""
        CREATE MATERIALIZED VIEW IF NOT EXISTS v_production_by_process AS
        SELECT
            process_code,
            COUNT(*)         AS actual,
            SUM(target_qty)  AS target
        FROM process_records
        WHERE started_at >= CURRENT_DATE
        GROUP BY process_code;
    """)
    op.execute("""
        CREATE UNIQUE INDEX IF NOT EXISTS uix_v_production_by_process
        ON v_production_by_process (process_code);
    """)

    # 3) 품질 트렌드 7일 (5분 갱신 권장)
    op.execute("""
        CREATE MATERIALIZED VIEW IF NOT EXISTS v_quality_trend AS
        SELECT
            DATE(started_at)                                                AS dt,
            AVG(defect_count::float / NULLIF(quantity, 0)) * 100           AS defect_rate
        FROM process_records
        WHERE started_at >= CURRENT_DATE - INTERVAL '7 days'
        GROUP BY DATE(started_at)
        ORDER BY dt;
    """)
    op.execute("""
        CREATE UNIQUE INDEX IF NOT EXISTS uix_v_quality_trend
        ON v_quality_trend (dt);
    """)

    # 4) 출하 일정 (1분 갱신 권장)
    op.execute("""
        CREATE MATERIALIZED VIEW IF NOT EXISTS v_shipment_schedule AS
        SELECT
            s.id,
            s.order_no,
            s.customer_name,
            s.planned_date,
            s.status,
            COALESCE(pr.progress, 0) AS production_progress
        FROM shipments s
        LEFT JOIN LATERAL (
            SELECT AVG(completion_rate) * 100 AS progress
            FROM process_records
            WHERE order_no = s.order_no
        ) pr ON true
        WHERE s.planned_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '7 days';
    """)
    op.execute("""
        CREATE UNIQUE INDEX IF NOT EXISTS uix_v_shipment_schedule
        ON v_shipment_schedule (id);
    """)


def downgrade() -> None:
    op.execute("DROP MATERIALIZED VIEW IF EXISTS v_shipment_schedule;")
    op.execute("DROP MATERIALIZED VIEW IF EXISTS v_quality_trend;")
    op.execute("DROP MATERIALIZED VIEW IF EXISTS v_production_by_process;")
    op.execute("DROP MATERIALIZED VIEW IF EXISTS v_dashboard_summary_today;")
    op.drop_table("alarm_ack_log")
    op.drop_table("dashboard_settings")
