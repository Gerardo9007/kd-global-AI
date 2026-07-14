"""M3 수주견적AI — bom_items 테이블 추가 및 quotation_analysis_results

Revision ID: 006
Revises: 005
Create Date: 2026-06-08
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID, TIMESTAMP, JSONB

revision = "006"
down_revision = "005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── bom_items ─────────────────────────────────────────────────────────────
    op.create_table(
        "bom_items",
        sa.Column("id", UUID(), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column(
            "quotation_id", UUID(),
            sa.ForeignKey("quotations.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("part_no", sa.String(100), nullable=False),
        sa.Column("part_name", sa.String(200), nullable=False),
        sa.Column("material", sa.String(100), nullable=True),
        sa.Column("process", sa.String(50), nullable=True),
        sa.Column("quantity", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("unit", sa.String(20), nullable=False, server_default="ea"),
        sa.Column("unit_price", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("amount", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("is_ai_generated", sa.Boolean(), nullable=False, server_default="TRUE"),
        sa.Column("seq", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
        sa.Column("updated_at", TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("idx_bom_items_quotation", "bom_items", ["quotation_id"])

    # ── quotation_analysis_results (도면 분석 결과 JSON 저장) ─────────────────
    op.create_table(
        "quotation_analysis_results",
        sa.Column("id", UUID(), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column(
            "drawing_id", UUID(),
            sa.ForeignKey("drawings.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("job_id", UUID(), sa.ForeignKey("drawing_analysis_jobs.id"), nullable=True),
        sa.Column("features", JSONB(), nullable=True),   # 인식된 객체/치수 목록
        sa.Column("ml_score", sa.Numeric(6, 3), nullable=True),
        sa.Column("estimated_cost", sa.BigInteger(), nullable=True),
        sa.Column("confidence", sa.Numeric(5, 2), nullable=True),
        sa.Column("raw_result", JSONB(), nullable=True),
        sa.Column("created_at", TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("idx_analysis_results_drawing", "quotation_analysis_results", ["drawing_id"])

    # ── approval_history (견적 승인 이력) ─────────────────────────────────────
    op.create_table(
        "quotation_approval_history",
        sa.Column("id", UUID(), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column(
            "quotation_id", UUID(),
            sa.ForeignKey("quotations.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("action", sa.String(30), nullable=False),
        # submit / approve / reject / withdraw
        sa.Column("actor_id", UUID(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column("occurred_at", TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("idx_approval_hist_quotation", "quotation_approval_history", ["quotation_id"])


def downgrade() -> None:
    op.drop_index("idx_approval_hist_quotation", "quotation_approval_history")
    op.drop_table("quotation_approval_history")

    op.drop_index("idx_analysis_results_drawing", "quotation_analysis_results")
    op.drop_table("quotation_analysis_results")

    op.drop_index("idx_bom_items_quotation", "bom_items")
    op.drop_table("bom_items")
