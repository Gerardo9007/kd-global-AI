"""M2 Inventory Management — receipts, materials, suppliers, lot_history

Revision ID: 005
Revises: 004
Create Date: 2026-06-07
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID, TIMESTAMP

revision = "005"
down_revision = "004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")

    # ── materials ──────────────────────────────────────
    op.create_table(
        "materials",
        sa.Column("id",             UUID(),       primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("code",           sa.String(50),  nullable=False, unique=True),
        sa.Column("name",           sa.String(200), nullable=False),
        sa.Column("category",       sa.String(50),  nullable=False, server_default="기타"),
        sa.Column("unit",           sa.String(20),  nullable=False, server_default="kg"),
        sa.Column("safety_stock",   sa.Float(),     nullable=False, server_default="0"),
        sa.Column("current_stock",  sa.Float(),     nullable=False, server_default="0"),
        sa.Column("location",       sa.String(100), nullable=True),
        sa.Column("created_at",     TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )

    # ── suppliers ──────────────────────────────────────
    op.create_table(
        "suppliers",
        sa.Column("id",      UUID(),       primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("code",    sa.String(20),  nullable=False, unique=True),
        sa.Column("name",    sa.String(100), nullable=False),
        sa.Column("contact", sa.String(100), nullable=True),
        sa.Column("score",   sa.Float(),     nullable=False, server_default="100"),
        sa.Column("status",  sa.String(20),  nullable=False, server_default="active"),
        sa.Column("created_at", TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )

    # ── receipts ───────────────────────────────────────
    op.create_table(
        "receipts",
        sa.Column("id",           UUID(),       primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("lot_id",       sa.String(30),  nullable=False, unique=True),
        sa.Column("material_id",  UUID(),       sa.ForeignKey("materials.id"), nullable=False),
        sa.Column("supplier_id",  UUID(),       sa.ForeignKey("suppliers.id"), nullable=False),
        sa.Column("quantity",     sa.Float(),     nullable=False),
        sa.Column("unit",         sa.String(20),  nullable=False, server_default="kg"),
        sa.Column("spec",         sa.String(200), nullable=True),
        sa.Column("status",       sa.String(30),  nullable=False, server_default="pending"),
        sa.Column("insp_result",  sa.String(20),  nullable=True),
        sa.Column("inspector_id", UUID(),       sa.ForeignKey("users.id"), nullable=True),
        sa.Column("note",         sa.Text(),      nullable=True),
        sa.Column("received_at",  TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
        sa.Column("updated_at",   TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("ix_receipts_lot_id",   "receipts", ["lot_id"])
    op.create_index("ix_receipts_status",   "receipts", ["status"])
    op.create_index("ix_receipts_received_at", "receipts", ["received_at"])

    # ── lot_history ────────────────────────────────────
    op.create_table(
        "lot_history",
        sa.Column("id",          UUID(),       primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("lot_id",      sa.String(30),  nullable=False),
        sa.Column("stage",       sa.String(50),  nullable=False),
        sa.Column("actor_id",    UUID(),       sa.ForeignKey("users.id"), nullable=True),
        sa.Column("note",        sa.Text(),      nullable=True),
        sa.Column("occurred_at", TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("ix_lot_history_lot_id", "lot_history", ["lot_id"])

    # ── seed data ──────────────────────────────────────
    op.execute("""
        INSERT INTO materials (code, name, category, unit, safety_stock, current_stock, location) VALUES
        ('STL-SS400-10T', 'SS400 10T 플레이트', '강판', '매', 10, 24, 'A-창고-01'),
        ('STL-SUS304-6T', 'SUS304 6T 플레이트', '강판', '매', 8,  6,  'A-창고-02'),
        ('BAR-S45C-R50',  'S45C 환봉 Ø50',      '환봉', '본', 5,  3,  'B-창고-01'),
        ('STL-SS400-6T',  'SS400 6T 플레이트',  '강판', '매', 10, 18, 'A-창고-03'),
        ('PIP-A106-2IN',  'A106 탄소강 파이프 2"', '배관', 'm', 20, 45, 'C-창고-01'),
        ('ELC-WLD-308L',  '308L 용접봉',         '소모품', 'kg', 15, 8,  'D-용접소모품'),
        ('GAS-AR-T50',    '아르곤 가스 T-50',    '소모품', '병', 3,  4,  'D-가스실'),
        ('BLT-M20-STS',   '스테인리스 볼트 M20', '볼트', '개', 100, 350, 'E-소부품창고')
    """)

    op.execute("""
        INSERT INTO suppliers (code, name, contact, score, status) VALUES
        ('SUP-007', '대한철강',  '02-1234-5678', 92.5, 'active'),
        ('SUP-012', '한국금속',  '031-9876-5432', 78.3, 'active'),
        ('SUP-019', '○○금속',   '032-5555-1234', 61.0, 'active'),
        ('SUP-031', '부품정밀',  '02-8888-9999', 95.8, 'active'),
        ('SUP-044', '고려스틸',  '051-3333-7777', 45.2, 'suspended')
    """)


def downgrade() -> None:
    op.drop_index("ix_lot_history_lot_id", "lot_history")
    op.drop_table("lot_history")
    op.drop_index("ix_receipts_received_at", "receipts")
    op.drop_index("ix_receipts_status",      "receipts")
    op.drop_index("ix_receipts_lot_id",      "receipts")
    op.drop_table("receipts")
    op.drop_table("suppliers")
    op.drop_table("materials")
