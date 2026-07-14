import uuid
from datetime import datetime, date
from typing import Optional
from sqlalchemy import String, Float, Text, ForeignKey, TIMESTAMP, Date, Integer, text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID, JSONB
from app.core.database import Base


class ERPSyncLog(Base):
    __tablename__ = "erp_sync_log"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    synced_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=text("NOW()")
    )
    total_count: Mapped[int] = mapped_column(Integer, default=0)
    success_count: Mapped[int] = mapped_column(Integer, default=0)
    error_count: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), nullable=False)  # running / completed / failed
    triggered_by: Mapped[str] = mapped_column(String(50), nullable=False)  # scheduler / manual
    duration_sec: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    errors: Mapped[list["ERPSyncError"]] = relationship(
        "ERPSyncError", back_populates="sync_log", cascade="all, delete-orphan"
    )


class ERPSyncError(Base):
    __tablename__ = "erp_sync_errors"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    sync_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("erp_sync_log.id", ondelete="CASCADE"), nullable=False
    )
    record_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    field_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    error_type: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)  # missing_field / type_error / duplicate_lot
    raw_value: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=text("NOW()")
    )

    sync_log: Mapped["ERPSyncLog"] = relationship("ERPSyncLog", back_populates="errors")


class DataExport(Base):
    __tablename__ = "data_exports"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    query_params: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    format: Mapped[str] = mapped_column(String(10), nullable=False)  # xlsx / csv
    file_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    row_count: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")  # pending / completed / failed
    expires_at: Mapped[Optional[datetime]] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=text("NOW()")
    )


class AITrainingDataset(Base):
    __tablename__ = "ai_training_datasets"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    version: Mapped[str] = mapped_column(String(20), nullable=False)
    module_scope: Mapped[Optional[list]] = mapped_column(JSONB, nullable=True)  # ["m2", "m4", "m5"]
    date_from: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    date_to: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    accuracy: Mapped[Optional[float]] = mapped_column(Float, nullable=True)   # 정확성 0~100
    consistency: Mapped[Optional[float]] = mapped_column(Float, nullable=True) # 정합성 0~100
    linkage: Mapped[Optional[float]] = mapped_column(Float, nullable=True)    # 연계성 0~100
    row_count: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft")
    created_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=text("NOW()")
    )
