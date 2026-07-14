"""M3 수주견적AI — SQLAlchemy ORM 모델"""
import uuid
from datetime import datetime, date

from sqlalchemy import (
    String, Integer, BigInteger, Boolean, Text, Numeric, Date,
    ForeignKey, TIMESTAMP, text, Index,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base


class Drawing(Base):
    __tablename__ = "drawings"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    drawing_no: Mapped[str | None] = mapped_column(String(100), nullable=True)
    file_key: Mapped[str] = mapped_column(String(500), nullable=False)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_size: Mapped[int] = mapped_column(BigInteger, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="uploading")
    # uploading | uploaded | analyzing | done | failed
    customer_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    upload_id: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=text("NOW()")
    )
    updated_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=text("NOW()")
    )

    analysis_jobs: Mapped[list["DrawingAnalysisJob"]] = relationship(
        "DrawingAnalysisJob", back_populates="drawing", cascade="all, delete-orphan"
    )
    quotations: Mapped[list["Quotation"]] = relationship(
        "Quotation", back_populates="drawing"
    )

    __table_args__ = (
        Index("idx_drawings_tenant", "tenant_id"),
        Index("idx_drawings_file_hash", "file_hash"),
        Index("idx_drawings_drawing_no", "drawing_no"),
    )


class DrawingAnalysisJob(Base):
    __tablename__ = "drawing_analysis_jobs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    drawing_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("drawings.id", ondelete="CASCADE"), nullable=False
    )
    celery_task_id: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="queued")
    # queued | running | done | failed | cancelled
    overall_progress: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    started_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=text("NOW()")
    )

    drawing: Mapped["Drawing"] = relationship("Drawing", back_populates="analysis_jobs")

    __table_args__ = (
        Index("idx_analysis_jobs_drawing", "drawing_id"),
    )


class Quotation(Base):
    __tablename__ = "quotations"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    quote_no: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    drawing_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("drawings.id"), nullable=True
    )
    customer_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    customer_name: Mapped[str] = mapped_column(String(200), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="draft")
    # draft | submitted | approved | rejected
    profit_rate: Mapped[float] = mapped_column(Numeric(5, 2), nullable=False, default=18.00)
    subtotal: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    total: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    accuracy: Mapped[float | None] = mapped_column(Numeric(6, 3), nullable=True)
    accuracy_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    # normal | warning | analyzing | rejected
    bom_status: Mapped[str] = mapped_column(String(30), nullable=False, default="not_generated")
    # not_generated | draft | approved
    bom_version: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    needs_recalc: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    delivery_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    submitted_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    approved_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    approved_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    reject_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    low_margin_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=text("NOW()")
    )
    updated_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=text("NOW()")
    )

    drawing: Mapped["Drawing | None"] = relationship("Drawing", back_populates="quotations")
    cost_lines: Mapped[list["BomItem"]] = relationship(
        "BomItem", back_populates="quotation", cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index("idx_quotations_tenant", "tenant_id"),
        Index("idx_quotations_status", "status"),
        Index("idx_quotations_drawing", "drawing_id"),
    )


class BomItem(Base):
    """quotation_cost_lines 테이블 — 공정별 원가 라인 (BOM Item)"""
    __tablename__ = "quotation_cost_lines"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    quotation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("quotations.id", ondelete="CASCADE"), nullable=False
    )
    process: Mapped[str] = mapped_column(String(50), nullable=False)
    # material | laser_cut | welding | machining | surface
    label_ko: Mapped[str] = mapped_column(String(100), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    unit_price: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    amount: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    is_ai_generated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    corrected_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    corrected_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    correction_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    seq: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    quotation: Mapped["Quotation"] = relationship("Quotation", back_populates="cost_lines")

    __table_args__ = (
        Index("idx_cost_lines_quotation", "quotation_id"),
    )
