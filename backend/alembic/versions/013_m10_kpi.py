"""M10 KPI - kpi_targets table

Revision ID: 013
Revises: 006
Create Date: 2026-06-08
"""
from alembic import op
import sqlalchemy as sa

revision = '013'
down_revision = '006'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'kpi_targets',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('kpi_type', sa.String(50), nullable=False),
        # productivity | quality | delivery | equipment_oee | lead_time
        sa.Column('kpi_metric', sa.String(100), nullable=False),
        # e.g. defect_rate, delivery_rate, oee, lead_time_mfg
        sa.Column('period_type', sa.String(20), nullable=False),
        # monthly | quarterly | annual
        sa.Column('target_value', sa.Numeric(10, 4), nullable=False),
        sa.Column('unit', sa.String(20), nullable=True),
        # %, hours, count
        sa.Column('effective_from', sa.Date(), nullable=False),
        sa.Column('effective_to', sa.Date(), nullable=True),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('created_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('updated_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True),
                  server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True),
                  onupdate=sa.func.now()),
    )
    op.create_index('ix_kpi_targets_type_metric',
                    'kpi_targets', ['kpi_type', 'kpi_metric'])
    op.create_index('ix_kpi_targets_effective',
                    'kpi_targets', ['effective_from', 'effective_to'])

    # Seed initial targets
    op.execute("""
        INSERT INTO kpi_targets
            (kpi_type, kpi_metric, period_type, target_value, unit, effective_from, description)
        VALUES
            ('delivery',     'delivery_rate',     'monthly',   80.0,   '%',     '2026-01-01', '납기준수율 목표 80%'),
            ('productivity', 'lead_time_mfg',     'monthly',   1100.0, 'hours', '2026-01-01', '제조 리드타임 목표 1,100h'),
            ('productivity', 'lead_time_ship',    'monthly',   1200.0, 'hours', '2026-01-01', '수주출하 리드타임 목표 1,200h'),
            ('quality',      'defect_rate',       'monthly',   2.0,    '%',     '2026-01-01', '불량률 목표 2% 이하'),
            ('quality',      'pass_rate',         'monthly',   98.0,   '%',     '2026-01-01', '출하 품질 합격률 목표 98%'),
            ('equipment_oee','oee_rate',          'monthly',   85.0,   '%',     '2026-01-01', '설비 OEE 목표 85%')
    """)

    # Step 2: PostgreSQL Views
    op.execute("""
        CREATE OR REPLACE VIEW v_productivity_kpi AS
        SELECT
            DATE_TRUNC('month', pr.started_at) AS period,
            pr.process_type,
            COUNT(*)                           AS total_records,
            AVG(EXTRACT(EPOCH FROM (pr.completed_at - pr.started_at))/3600)
                                               AS avg_lead_time_hours,
            SUM(CASE WHEN pr.status = 'completed' THEN 1 ELSE 0 END)::float
                / NULLIF(COUNT(*), 0) * 100    AS completion_rate_pct
        FROM process_records pr
        WHERE pr.completed_at IS NOT NULL
        GROUP BY DATE_TRUNC('month', pr.started_at), pr.process_type
    """)

    op.execute("""
        CREATE OR REPLACE VIEW v_quality_kpi AS
        SELECT
            DATE_TRUNC('month', pr.started_at) AS period,
            pr.process_type,
            COUNT(*)                            AS total_lots,
            SUM(CASE WHEN pr.quality_result = 'fail' THEN 1 ELSE 0 END)
                                                AS defect_count,
            SUM(CASE WHEN pr.quality_result = 'fail' THEN 1 ELSE 0 END)::float
                / NULLIF(COUNT(*), 0) * 100     AS defect_rate_pct,
            SUM(CASE WHEN pr.quality_result = 'pass' THEN 1 ELSE 0 END)::float
                / NULLIF(COUNT(*), 0) * 100     AS pass_rate_pct
        FROM process_records pr
        GROUP BY DATE_TRUNC('month', pr.started_at), pr.process_type
    """)

    op.execute("""
        CREATE OR REPLACE VIEW v_delivery_kpi AS
        SELECT
            DATE_TRUNC('month', o.requested_delivery_date) AS period,
            COUNT(*)                                        AS total_orders,
            SUM(CASE
                WHEN s.shipped_at::date <= o.requested_delivery_date THEN 1
                ELSE 0
            END)                                            AS on_time_count,
            SUM(CASE
                WHEN s.shipped_at::date <= o.requested_delivery_date THEN 1
                ELSE 0
            END)::float / NULLIF(COUNT(*), 0) * 100         AS delivery_rate_pct,
            o.customer_name
        FROM orders o
        LEFT JOIN shipments s ON s.order_id = o.id
        WHERE o.status IN ('shipped', 'delivered')
        GROUP BY DATE_TRUNC('month', o.requested_delivery_date), o.customer_name
    """)


def downgrade():
    op.execute("DROP VIEW IF EXISTS v_delivery_kpi")
    op.execute("DROP VIEW IF EXISTS v_quality_kpi")
    op.execute("DROP VIEW IF EXISTS v_productivity_kpi")
    op.drop_index('ix_kpi_targets_effective', table_name='kpi_targets')
    op.drop_index('ix_kpi_targets_type_metric', table_name='kpi_targets')
    op.drop_table('kpi_targets')
