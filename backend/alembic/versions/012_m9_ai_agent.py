"""m9_ai_agent — AI Query History + AI Recommendations

Revision ID: 012_m9_ai_agent
Revises: 011_m8_data_mgmt
Create Date: 2026-06-08
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "012_m9_ai_agent"
down_revision = "011_m8_data_mgmt"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── ai_query_history ─────────────────────────────────────────────────────
    op.create_table(
        "ai_query_history",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("query_text", sa.Text(), nullable=False),
        sa.Column("response_text", sa.Text(), nullable=True),
        sa.Column("module_context", postgresql.JSONB(), nullable=True),
        sa.Column("sources", postgresql.JSONB(), nullable=True),
        sa.Column("confidence_score", sa.Float(), nullable=True),
        sa.Column("feedback", sa.String(10), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True),
                  server_default=sa.text("NOW()")),
    )
    op.create_index("ix_ai_query_history_user_id", "ai_query_history", ["user_id"])
    op.create_index("ix_ai_query_history_created_at", "ai_query_history", ["created_at"])

    # ── ai_recommendations ───────────────────────────────────────────────────
    op.create_table(
        "ai_recommendations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("type", sa.String(50), nullable=True),
        sa.Column("priority", sa.String(20), nullable=True),
        sa.Column("title", sa.String(300), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("related_module", sa.String(20), nullable=True),
        sa.Column("suggested_actions", postgresql.JSONB(), nullable=True),
        sa.Column("status", sa.String(20), nullable=False, server_default="pending"),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True),
                  server_default=sa.text("NOW()")),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=True),
    )
    op.create_index("ix_ai_recommendations_status", "ai_recommendations", ["status"])
    op.create_index("ix_ai_recommendations_priority", "ai_recommendations", ["priority"])


def downgrade() -> None:
    op.drop_index("ix_ai_recommendations_priority", table_name="ai_recommendations")
    op.drop_index("ix_ai_recommendations_status", table_name="ai_recommendations")
    op.drop_table("ai_recommendations")
    op.drop_index("ix_ai_query_history_created_at", table_name="ai_query_history")
    op.drop_index("ix_ai_query_history_user_id", table_name="ai_query_history")
    op.drop_table("ai_query_history")
