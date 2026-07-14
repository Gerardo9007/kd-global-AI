"""M4 Shipment Logistics — shipments, shipment_items, quality_checks

Revision ID: 007
Revises: 006
Create Date: 2026-06-07
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID, TIMESTAMP

revision = "007"
down_revision = "006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")

    # ── shipments ──────────────────────────────────────
    op.create_table(
        "shipments",
        sa.Column("id",           UUID(),        primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("shipment_no",  sa.String(30),  nullable=False, unique=True),
        sa.Column("order_id",     UUID(),        sa.ForeignKey("orders.id"), nullable=True),
        sa.Column("customer_id",  UUID(),        sa.ForeignKey("customers.id"), nullable=False),
        sa.Column("planned_date", sa.Date(),      nullable=False),
        sa.Column("actual_date",  sa.Date(),      nullable=True),
        sa.Column("status",       sa.String(30),  nullable=False, server_default="planned"),
        sa.Column("carrier",      sa.String(100), nullable=True),
        sa.Column("tracking_no",  sa.String(100), nullable=True),
        sa.Column("destination",  sa.String(300), nullable=False),
        sa.Column("note",         sa.Text(),      nullable=True),
        sa.Column("created_at",   TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
        sa.Column("updated_at",   TIMESTAMP(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("ix_shipments_shipment_no",  "shipments", ["shipment_no"])
    op.create_index("ix_shipments_status",       "shipments", ["status"])
    op.create_index("ix_shipments_planned_date", "shipments", ["planned_date"])

    # ── shipment_items ─────────────────────────────────
    op.create_table(
        "shipment_items",
        sa.Column("id",          UUID(),        primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("shipment_id", UUID(),        sa.ForeignKey("shipments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("product_id",  UUID(),        sa.ForeignKey("products.id"), nullable=True),
        sa.Column("lot_id",      sa.String(30),  nullable=True),
        sa.Column("item_name",   sa.String(200), nullable=False),
        sa.Column("quantity",    sa.Float(),     nullable=False),
        sa.Column("unit",        sa.String(20),  nullable=False, server_default="ea"),
        sa.Column("weight_kg",   sa.Float(),     nullable=True),
        sa.Column("note",        sa.Text(),      nullable=True),
    )
    op.create_index("ix_shipment_items_shipment_id", "shipment_items", ["shipment_id"])

    # ── quality_checks ─────────────────────────────────
    op.create_table(
        "quality_checks",
        sa.Column("id",           UUID(),        primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("shipment_id",  UUID(),        sa.ForeignKey("shipments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("check_type",   sa.String(50),  nullable=False),
        sa.Column("item_name",    sa.String(200), nullable=False),
        sa.Column("standard",     sa.String(300), nullable=True),
        sa.Column("result",       sa.String(20),  nullable=False, server_default="pending"),
        sa.Column("inspector_id", UUID(),        sa.ForeignKey("users.id"), nullable=True),
        sa.Column("checked_at",   TIMESTAMP(timezone=True), nullable=True),
        sa.Column("note",         sa.Text(),      nullable=True),
    )
    op.create_index("ix_quality_checks_shipment_id", "quality_checks", ["shipment_id"])

    # ── seed data ──────────────────────────────────────
    op.execute("""
        INSERT INTO shipments (shipment_no, customer_id, planned_date, actual_date, status,
                               carrier, tracking_no, destination, note)
        SELECT
          'SHP-202606-001',
          (SELECT id FROM customers LIMIT 1),
          '2026-05-28', '2026-05-28', 'delivered',
          'CJ대한통운', 'CJ20260528001', '경기도 화성시 산업단지로 100', NULL
        WHERE EXISTS (SELECT 1 FROM customers)
    """)

    op.execute("""
        INSERT INTO shipments (shipment_no, customer_id, planned_date, actual_date, status,
                               carrier, tracking_no, destination, note)
        SELECT
          'SHP-202606-002',
          (SELECT id FROM customers LIMIT 1),
          '2026-06-10', NULL, 'in_transit',
          '로젠택배', 'LZ20260603002', '충남 천안시 서북구 공장로 55', '특수포장 요청'
        WHERE EXISTS (SELECT 1 FROM customers)
    """)

    op.execute("""
        INSERT INTO shipments (shipment_no, customer_id, planned_date, actual_date, status,
                               carrier, tracking_no, destination, note)
        SELECT
          'SHP-202606-003',
          (SELECT id FROM customers LIMIT 1),
          '2026-06-15', NULL, 'quality_pending',
          NULL, NULL, '부산시 강서구 산단북로 200', NULL
        WHERE EXISTS (SELECT 1 FROM customers)
    """)


def downgrade() -> None:
    op.drop_index("ix_quality_checks_shipment_id", "quality_checks")
    op.drop_table("quality_checks")
    op.drop_index("ix_shipment_items_shipment_id", "shipment_items")
    op.drop_table("shipment_items")
    op.drop_index("ix_shipments_planned_date", "shipments")
    op.drop_index("ix_shipments_status",       "shipments")
    op.drop_index("ix_shipments_shipment_no",  "shipments")
    op.drop_table("shipments")
