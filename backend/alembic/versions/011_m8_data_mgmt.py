"""m8_data_mgmt — ERP 동기화, 데이터 내보내기, AI 학습 데이터셋

Revision ID: 011_m8_data_mgmt
Revises: 006_m5
Create Date: 2026-06-08
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "011_m8_data_mgmt"
down_revision = "006_m5"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── erp_sync_log ────────────────────────────────────────────────────────
    op.create_table(
        "erp_sync_log",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("synced_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
        sa.Column("total_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("success_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("error_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("triggered_by", sa.String(50), nullable=False),
        sa.Column("duration_sec", sa.Float(), nullable=True),
    )

    # ── erp_sync_errors ──────────────────────────────────────────────────────
    op.create_table(
        "erp_sync_errors",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("sync_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("erp_sync_log.id", ondelete="CASCADE"), nullable=False),
        sa.Column("record_id", sa.String(100), nullable=True),
        sa.Column("field_name", sa.String(100), nullable=True),
        sa.Column("error_type", sa.String(50), nullable=True),
        sa.Column("raw_value", sa.Text(), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("ix_erp_sync_errors_sync_id", "erp_sync_errors", ["sync_id"])

    # ── data_exports ─────────────────────────────────────────────────────────
    op.create_table(
        "data_exports",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("query_params", postgresql.JSONB(), nullable=True),
        sa.Column("format", sa.String(10), nullable=False),
        sa.Column("file_url", sa.Text(), nullable=True),
        sa.Column("row_count", sa.Integer(), nullable=True),
        sa.Column("status", sa.String(20), nullable=False, server_default="pending"),
        sa.Column("expires_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("ix_data_exports_user_id", "data_exports", ["user_id"])

    # ── ai_training_datasets ─────────────────────────────────────────────────
    op.create_table(
        "ai_training_datasets",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("version", sa.String(20), nullable=False),
        sa.Column("module_scope", postgresql.JSONB(), nullable=True),
        sa.Column("date_from", sa.Date(), nullable=True),
        sa.Column("date_to", sa.Date(), nullable=True),
        sa.Column("accuracy", sa.Float(), nullable=True),
        sa.Column("consistency", sa.Float(), nullable=True),
        sa.Column("linkage", sa.Float(), nullable=True),
        sa.Column("row_count", sa.Integer(), nullable=True),
        sa.Column("status", sa.String(20), nullable=False, server_default="draft"),
        sa.Column("created_by", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("users.id"), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )

    # ── PostgreSQL FTS index on receipts (GIN) ────────────────────────────────
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_receipts_fts
        ON receipts USING gin(
            to_tsvector('simple', lot_id || ' ' || COALESCE(note, ''))
        )
    """)


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_receipts_fts")
    op.drop_table("ai_training_datasets")
    op.drop_index("ix_data_exports_user_id", table_name="data_exports")
    op.drop_table("data_exports")
    op.drop_index("ix_erp_sync_errors_sync_id", table_name="erp_sync_errors")
    op.drop_table("erp_sync_errors")
    op.drop_table("erp_sync_log")
