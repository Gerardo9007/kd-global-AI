"""m7 master data tables

Revision ID: 010
Revises: 009
Create Date: 2026-06-08
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID, JSONB

revision = "010"
down_revision = "009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── customers ─────────────────────────────────────────────────────────────
    op.create_table(
        "customers",
        sa.Column("id", UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("code", sa.String(50), unique=True, nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("type", sa.String(20), nullable=False),   # client / supplier
        sa.Column("bizno", sa.String(20), unique=True, nullable=True),
        sa.Column("contact_name", sa.String(100), nullable=True),
        sa.Column("contact_phone", sa.String(30), nullable=True),
        sa.Column("payment_terms", sa.String(100), nullable=True),
        sa.Column("is_active", sa.Boolean, server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True),
                  server_default=sa.text("NOW()"), nullable=False),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=True),
    )
    op.create_index("ix_customers_code", "customers", ["code"])
    op.create_index("ix_customers_type", "customers", ["type"])

    # ── products ──────────────────────────────────────────────────────────────
    op.create_table(
        "products",
        sa.Column("id", UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("code", sa.String(50), unique=True, nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("material", sa.String(100), nullable=True),   # STS304, SS400 등
        sa.Column("thickness", sa.Float, nullable=True),
        sa.Column("capacity", sa.Float, nullable=True),
        sa.Column("unit", sa.String(20), server_default="EA", nullable=False),
        sa.Column("cost", sa.Float, nullable=True),
        sa.Column("is_active", sa.Boolean, server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True),
                  server_default=sa.text("NOW()"), nullable=False),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=True),
    )
    op.create_index("ix_products_code", "products", ["code"])

    # ── processes (master) ────────────────────────────────────────────────────
    op.create_table(
        "processes",
        sa.Column("id", UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("code", sa.String(50), unique=True, nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("sequence", sa.Integer, nullable=False),
        sa.Column("cycle_time_sec", sa.Integer, nullable=True),
        sa.Column("equipment_code", sa.String(50), nullable=True),
        sa.Column("is_active", sa.Boolean, server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True),
                  server_default=sa.text("NOW()"), nullable=False),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=True),
    )
    op.create_index("ix_processes_code", "processes", ["code"])
    op.create_index("ix_processes_sequence", "processes", ["sequence"])

    # ── equipment_master (M7용 — M5 equipment와 분리) ─────────────────────────
    op.create_table(
        "equipment_master",
        sa.Column("id", UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("code", sa.String(50), unique=True, nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("process_code", sa.String(50), nullable=True),
        sa.Column("plc_ip", sa.String(50), nullable=True),
        sa.Column("status", sa.String(30), server_default="idle", nullable=False),
        sa.Column("is_active", sa.Boolean, server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True),
                  server_default=sa.text("NOW()"), nullable=False),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=True),
    )
    op.create_index("ix_equipment_master_code", "equipment_master", ["code"])

    # ── work_standards ────────────────────────────────────────────────────────
    op.create_table(
        "work_standards",
        sa.Column("id", UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("process_code", sa.String(50), nullable=False),
        sa.Column("version", sa.String(20), nullable=False),
        sa.Column("title", sa.String(200), nullable=True),
        sa.Column("steps", JSONB, nullable=True),
        sa.Column("is_current", sa.Boolean, server_default=sa.text("false"), nullable=False),
        sa.Column("is_active", sa.Boolean, server_default=sa.text("true"), nullable=False),
        sa.Column("created_by", UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True),
                  server_default=sa.text("NOW()"), nullable=False),
        sa.UniqueConstraint("process_code", "version", name="uq_work_standards_proc_ver"),
    )
    op.create_index("ix_work_standards_process_code", "work_standards", ["process_code"])

    # ── quality_standards ─────────────────────────────────────────────────────
    op.create_table(
        "quality_standards",
        sa.Column("id", UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("target_type", sa.String(50), nullable=True),   # product / process
        sa.Column("target_code", sa.String(50), nullable=False),
        sa.Column("version", sa.String(20), nullable=False),
        sa.Column("criteria", JSONB, nullable=True),
        sa.Column("is_current", sa.Boolean, server_default=sa.text("false"), nullable=False),
        sa.Column("is_active", sa.Boolean, server_default=sa.text("true"), nullable=False),
        sa.Column("created_by", UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True),
                  server_default=sa.text("NOW()"), nullable=False),
        sa.UniqueConstraint("target_code", "version", name="uq_quality_standards_target_ver"),
    )
    op.create_index("ix_quality_standards_target_code", "quality_standards", ["target_code"])


def downgrade() -> None:
    op.drop_table("quality_standards")
    op.drop_table("work_standards")
    op.drop_table("equipment_master")
    op.drop_table("processes")
    op.drop_table("products")
    op.drop_table("customers")
