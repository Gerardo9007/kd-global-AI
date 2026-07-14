"""M3 수주견적AI — Drawing, DrawingAnalysisJob, Quotation, BomItem 테이블

Revision ID: 002
Revises: 001
Create Date: 2026-05-29
"""
from alembic import op
import sqlalchemy as sa

revision = "002"
down_revision = "001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── drawings ──────────────────────────────────────────────────────────────
    op.create_table(
        "drawings",
        sa.Column("id", sa.UUID(), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("drawing_no", sa.String(100), nullable=True),
        sa.Column("file_key", sa.String(500), nullable=False),
        sa.Column("filename", sa.String(255), nullable=False),
        sa.Column("file_size", sa.BigInteger(), nullable=False),
        sa.Column("mime_type", sa.String(100), nullable=False),
        sa.Column("file_hash", sa.String(64), nullable=True),
        sa.Column("status", sa.String(30), nullable=False, server_default="uploading"),
        sa.Column("customer_id", sa.UUID(), nullable=True),
        sa.Column("upload_id", sa.String(500), nullable=True),
        sa.Column("created_by", sa.UUID(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("tenant_id", sa.UUID(), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("idx_drawings_tenant", "drawings", ["tenant_id"])
    op.create_index("idx_drawings_file_hash", "drawings", ["file_hash"])
    op.create_index("idx_drawings_drawing_no", "drawings", ["drawing_no"])

    # ── drawing_analysis_jobs ─────────────────────────────────────────────────
    op.create_table(
        "drawing_analysis_jobs",
        sa.Column("id", sa.UUID(), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column(
            "drawing_id", sa.UUID(),
            sa.ForeignKey("drawings.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("celery_task_id", sa.String(255), unique=True, nullable=True),
        sa.Column("status", sa.String(30), nullable=False, server_default="queued"),
        sa.Column("overall_progress", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("started_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("completed_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("idx_analysis_jobs_drawing", "drawing_analysis_jobs", ["drawing_id"])

    # ── quotations ────────────────────────────────────────────────────────────
    op.create_table(
        "quotations",
        sa.Column("id", sa.UUID(), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("quote_no", sa.String(30), unique=True, nullable=False),
        sa.Column("drawing_id", sa.UUID(), sa.ForeignKey("drawings.id"), nullable=True),
        sa.Column("customer_id", sa.UUID(), nullable=False),
        sa.Column("customer_name", sa.String(200), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("status", sa.String(30), nullable=False, server_default="draft"),
        sa.Column("profit_rate", sa.Numeric(5, 2), nullable=False, server_default="18.00"),
        sa.Column("subtotal", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("total", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("accuracy", sa.Numeric(6, 3), nullable=True),
        sa.Column("accuracy_status", sa.String(30), nullable=True),
        sa.Column("bom_status", sa.String(30), nullable=False, server_default="not_generated"),
        sa.Column("bom_version", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("needs_recalc", sa.Boolean(), nullable=False, server_default="FALSE"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("delivery_date", sa.Date(), nullable=True),
        sa.Column("submitted_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("approved_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("approved_by", sa.UUID(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("reject_reason", sa.Text(), nullable=True),
        sa.Column("low_margin_reason", sa.Text(), nullable=True),
        sa.Column("created_by", sa.UUID(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("tenant_id", sa.UUID(), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("idx_quotations_tenant", "quotations", ["tenant_id"])
    op.create_index("idx_quotations_status", "quotations", ["status"])
    op.create_index("idx_quotations_drawing", "quotations", ["drawing_id"])

    # ── quotation_cost_lines ──────────────────────────────────────────────────
    op.create_table(
        "quotation_cost_lines",
        sa.Column("id", sa.UUID(), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column(
            "quotation_id", sa.UUID(),
            sa.ForeignKey("quotations.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("process", sa.String(50), nullable=False),
        sa.Column("label_ko", sa.String(100), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("unit_price", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("amount", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("is_ai_generated", sa.Boolean(), nullable=False, server_default="TRUE"),
        sa.Column("corrected_by", sa.UUID(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("corrected_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("correction_reason", sa.Text(), nullable=True),
        sa.Column("seq", sa.Integer(), nullable=False, server_default="0"),
    )
    op.create_index("idx_cost_lines_quotation", "quotation_cost_lines", ["quotation_id"])


def downgrade() -> None:
    op.drop_index("idx_cost_lines_quotation", "quotation_cost_lines")
    op.drop_table("quotation_cost_lines")

    op.drop_index("idx_quotations_drawing", "quotations")
    op.drop_index("idx_quotations_status", "quotations")
    op.drop_index("idx_quotations_tenant", "quotations")
    op.drop_table("quotations")

    op.drop_index("idx_analysis_jobs_drawing", "drawing_analysis_jobs")
    op.drop_table("drawing_analysis_jobs")

    op.drop_index("idx_drawings_drawing_no", "drawings")
    op.drop_index("idx_drawings_file_hash", "drawings")
    op.drop_index("idx_drawings_tenant", "drawings")
    op.drop_table("drawings")
