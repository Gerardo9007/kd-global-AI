"""Initial schema

Revision ID: 001
Revises:
Create Date: 2026-05-28
"""
from alembic import op
import sqlalchemy as sa

revision = "001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 역할
    op.create_table(
        "roles",
        sa.Column("id", sa.UUID(), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("code", sa.String(50), nullable=False, unique=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("permissions", sa.JSON(), server_default="{}"),
    )

    # 사용자
    op.create_table(
        "users",
        sa.Column("id", sa.UUID(), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("employee_no", sa.String(20), nullable=False, unique=True),
        sa.Column("name", sa.String(50), nullable=False),
        sa.Column("hashed_password", sa.String(255), nullable=False),
        sa.Column("role_id", sa.UUID(), sa.ForeignKey("roles.id"), nullable=True),
        sa.Column("status", sa.String(20), server_default="active"),
        sa.Column("login_failures", sa.Integer(), server_default="0"),
        sa.Column("locked_until", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("last_login", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )

    # 알람
    op.create_table(
        "alarms",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("level", sa.String(20), nullable=False),
        sa.Column("module", sa.String(10), nullable=False),
        sa.Column("equipment_name", sa.String(100), nullable=True),
        sa.Column("lot_no", sa.String(50), nullable=True),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("acked", sa.Boolean(), server_default="FALSE"),
        sa.Column("acked_by", sa.UUID(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("acked_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("occurred_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("idx_alarms_unacked", "alarms", ["acked"], postgresql_where=sa.text("acked = FALSE"))

    # 대시보드 임계치
    op.create_table(
        "dashboard_thresholds",
        sa.Column("id", sa.UUID(), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("metric_name", sa.String(50), nullable=False, unique=True),
        sa.Column("warning_value", sa.Numeric(), nullable=True),
        sa.Column("critical_value", sa.Numeric(), nullable=True),
        sa.Column("unit", sa.String(20), nullable=True),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )

    # 기본 임계치
    op.execute("""
        INSERT INTO dashboard_thresholds (metric_name, warning_value, critical_value, unit) VALUES
        ('defect_rate',      2.5, 3.0, '%'),
        ('equipment_uptime', 80.0, 70.0, '%'),
        ('shipment_delay',   1.0, 3.0, '건')
    """)


def downgrade() -> None:
    op.drop_table("dashboard_thresholds")
    op.drop_index("idx_alarms_unacked", "alarms")
    op.drop_table("alarms")
    op.drop_table("users")
    op.drop_table("roles")
