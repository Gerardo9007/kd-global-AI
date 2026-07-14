"""M6 User Management — users columns, system_settings, notification_settings

Revision ID: 004
Revises: 003
Create Date: 2026-06-07
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "004"
down_revision = "003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # gen_random_uuid() is built-in on PG≥13; guard ensures compatibility on older versions
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")

    # ──────────────────────────────────────────────────
    # 1. users 테이블 — 컬럼 추가
    # ──────────────────────────────────────────────────
    op.add_column("users", sa.Column("department",               sa.String(100),  nullable=True))
    op.add_column("users", sa.Column("email",                    sa.String(200),  nullable=True))
    op.add_column("users", sa.Column("is_force_change_password", sa.Boolean(),    nullable=False,
                                     server_default=sa.text("TRUE")))

    # ──────────────────────────────────────────────────
    # 2. system_settings 테이블
    # ──────────────────────────────────────────────────
    op.create_table(
        "system_settings",
        sa.Column("key",         sa.String(100),              primary_key=True),
        sa.Column("value",       sa.Text(),                   nullable=False),
        sa.Column("description", sa.String(255),              nullable=True),
        sa.Column("updated_at",  sa.TIMESTAMP(timezone=True), nullable=True,
                  server_default=sa.text("NOW()")),
        sa.Column("updated_by",  sa.UUID(),                   nullable=True),
    )

    # 기본 시스템 설정값
    op.execute("""
        INSERT INTO system_settings (key, value, description) VALUES
        ('ACCESS_TOKEN_TTL_MINUTES',   '30', 'Access Token 만료 시간(분)'),
        ('REFRESH_TOKEN_TTL_DAYS',      '7', 'Refresh Token 만료 시간(일)'),
        ('LOGIN_FAIL_LOCK_COUNT',        '5', '로그인 실패 잠금 횟수'),
        ('AUDIT_LOG_RETENTION_DAYS',   '90', '감사 로그 보존 기간(일)')
    """)

    # ──────────────────────────────────────────────────
    # 3. notification_settings 테이블
    # ──────────────────────────────────────────────────
    op.create_table(
        "notification_settings",
        sa.Column("id",              sa.UUID(),      primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("module_key",      sa.String(50),  nullable=False),
        sa.Column("threshold_key",   sa.String(100), nullable=False),
        sa.Column("threshold_value", sa.Float(),     nullable=True),
        sa.Column("email_enabled",   sa.Boolean(),   nullable=False, server_default=sa.text("TRUE")),
        sa.Column("sms_enabled",     sa.Boolean(),   nullable=False, server_default=sa.text("FALSE")),
        sa.Column("popup_enabled",   sa.Boolean(),   nullable=False, server_default=sa.text("TRUE")),
        sa.Column("recipients",      JSONB(), nullable=False,
                  server_default=sa.text("'[]'::jsonb")),
    )
    op.create_unique_constraint(
        "uq_notification_settings_module_threshold",
        "notification_settings",
        ["module_key", "threshold_key"],
    )


def downgrade() -> None:
    op.drop_constraint("uq_notification_settings_module_threshold", "notification_settings",
                       type_="unique")
    op.drop_table("notification_settings")
    op.drop_table("system_settings")
    op.drop_column("users", "is_force_change_password")
    op.drop_column("users", "email")
    op.drop_column("users", "department")
