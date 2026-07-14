"""m5 process management tables

Revision ID: 008
Revises: 007
Create Date: 2026-06-07
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision = "008"
down_revision = "007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── equipment ─────────────────────────────────────────────────────────────
    op.create_table(
        "equipment",
        sa.Column("id", UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("code", sa.String(30), unique=True, nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("line_id", sa.String(20), nullable=False),
        sa.Column("type", sa.String(50), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="idle"),
        sa.Column("last_seen_at", sa.TIMESTAMP(timezone=True), nullable=True),
    )

    # ── equipment_thresholds ──────────────────────────────────────────────────
    op.create_table(
        "equipment_thresholds",
        sa.Column("id", UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("equipment_id", UUID(as_uuid=True),
                  sa.ForeignKey("equipment.id", ondelete="CASCADE"), nullable=False),
        sa.Column("metric_type", sa.String(30), nullable=False),
        sa.Column("warn_min", sa.Float, nullable=True),
        sa.Column("warn_max", sa.Float, nullable=True),
        sa.Column("crit_min", sa.Float, nullable=True),
        sa.Column("crit_max", sa.Float, nullable=True),
        sa.UniqueConstraint("equipment_id", "metric_type", name="uq_eq_metric"),
    )

    # ── equipment_logs ────────────────────────────────────────────────────────
    op.create_table(
        "equipment_logs",
        sa.Column("id", sa.BigInteger, primary_key=True, autoincrement=True),
        sa.Column("equipment_id", UUID(as_uuid=True),
                  sa.ForeignKey("equipment.id", ondelete="CASCADE"), nullable=False),
        sa.Column("metric_type", sa.String(30), nullable=False),
        sa.Column("value", sa.Float, nullable=False),
        sa.Column("unit", sa.String(20), nullable=True),
        sa.Column("recorded_at", sa.TIMESTAMP(timezone=True), nullable=False, index=True),
    )

    # ── process_records ───────────────────────────────────────────────────────
    op.create_table(
        "process_records",
        sa.Column("id", UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("lot_id", sa.String(30),
                  sa.ForeignKey("receipts.lot_id", ondelete="RESTRICT"), nullable=False),
        sa.Column("process_code", sa.String(30), nullable=False),
        sa.Column("line_id", sa.String(20), nullable=False),
        sa.Column("equipment_id", UUID(as_uuid=True),
                  sa.ForeignKey("equipment.id", ondelete="SET NULL"), nullable=True),
        sa.Column("operator_id", UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("qty_total", sa.Float, nullable=False),
        sa.Column("qty_defect", sa.Float, nullable=False, server_default="0"),
        sa.Column("defect_rate", sa.Float, nullable=True),
        sa.Column("status", sa.String(20), nullable=False, server_default="in_progress"),
        sa.Column("client_request_id", sa.String(100), unique=True, nullable=True),
        sa.Column("started_at", sa.TIMESTAMP(timezone=True), nullable=False,
                  server_default=sa.text("NOW()")),
        sa.Column("ended_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("note", sa.Text, nullable=True),
    )

    # ── process_alarms ────────────────────────────────────────────────────────
    op.create_table(
        "process_alarms",
        sa.Column("id", UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("equipment_id", UUID(as_uuid=True),
                  sa.ForeignKey("equipment.id", ondelete="CASCADE"), nullable=False),
        sa.Column("alarm_type", sa.String(50), nullable=False),
        sa.Column("severity", sa.String(20), nullable=False),
        sa.Column("message", sa.Text, nullable=False),
        sa.Column("metric_type", sa.String(30), nullable=True),
        sa.Column("metric_value", sa.Float, nullable=True),
        sa.Column("triggered_at", sa.TIMESTAMP(timezone=True), nullable=False,
                  server_default=sa.text("NOW()")),
        sa.Column("acked_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("acked_by", UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
    )

    # ── seed: equipment 8대 ───────────────────────────────────────────────────
    op.execute("""
        INSERT INTO equipment (code, name, line_id, type, status) VALUES
        ('EQ-001', '반응기 #1',  'LINE-A', 'reactor',  'idle'),
        ('EQ-002', '반응기 #2',  'LINE-A', 'reactor',  'idle'),
        ('EQ-003', '교반기 #1',  'LINE-A', 'agitator', 'idle'),
        ('EQ-004', '교반기 #2',  'LINE-B', 'agitator', 'idle'),
        ('EQ-005', '건조기 #1',  'LINE-B', 'dryer',    'idle'),
        ('EQ-006', '건조기 #2',  'LINE-B', 'dryer',    'idle'),
        ('EQ-007', '절단기 #1',  'LINE-A', 'cutter',   'idle'),
        ('EQ-008', '용접기 #1',  'LINE-B', 'welder',   'idle')
    """)

    # ── seed: thresholds (8 × 3 = 24 rows) ───────────────────────────────────
    op.execute("""
        INSERT INTO equipment_thresholds (equipment_id, metric_type, warn_min, warn_max, crit_min, crit_max)
        SELECT e.id, t.metric_type, t.warn_min, t.warn_max, t.crit_min, t.crit_max
        FROM equipment e
        CROSS JOIN (VALUES
            ('temperature', 10.0, 80.0,  0.0, 100.0),
            ('pressure',     0.5,  8.0,  0.0,  10.0),
            ('current',      5.0, 45.0,  0.0,  50.0)
        ) AS t(metric_type, warn_min, warn_max, crit_min, crit_max)
    """)


def downgrade() -> None:
    op.drop_table("process_alarms")
    op.drop_table("process_records")
    op.drop_table("equipment_logs")
    op.drop_table("equipment_thresholds")
    op.drop_table("equipment")
