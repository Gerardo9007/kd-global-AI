import uuid
from datetime import datetime
from typing import Optional
from sqlalchemy import String, Float, Text, ForeignKey, TIMESTAMP, BigInteger, text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
from app.core.database import Base


class Equipment(Base):
    __tablename__ = "equipment"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    line_id: Mapped[str] = mapped_column(String(20), nullable=False)
    type: Mapped[str] = mapped_column(String(50), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="idle")
    last_seen_at: Mapped[Optional[datetime]] = mapped_column(
        TIMESTAMP(timezone=True), nullable=True
    )

    thresholds: Mapped[list["EquipmentThreshold"]] = relationship(
        "EquipmentThreshold", back_populates="equipment", cascade="all, delete-orphan"
    )
    logs: Mapped[list["EquipmentLog"]] = relationship(
        "EquipmentLog", back_populates="equipment", cascade="all, delete-orphan"
    )
    alarms: Mapped[list["ProcessAlarm"]] = relationship(
        "ProcessAlarm", back_populates="equipment", cascade="all, delete-orphan"
    )


class EquipmentThreshold(Base):
    __tablename__ = "equipment_thresholds"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    equipment_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("equipment.id", ondelete="CASCADE"), nullable=False
    )
    metric_type: Mapped[str] = mapped_column(String(30), nullable=False)
    warn_min: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    warn_max: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    crit_min: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    crit_max: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    equipment: Mapped["Equipment"] = relationship("Equipment", back_populates="thresholds")


class EquipmentLog(Base):
    __tablename__ = "equipment_logs"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    equipment_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("equipment.id", ondelete="CASCADE"), nullable=False
    )
    metric_type: Mapped[str] = mapped_column(String(30), nullable=False)
    value: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    recorded_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), nullable=False
    )

    equipment: Mapped["Equipment"] = relationship("Equipment", back_populates="logs")


class ProcessRecord(Base):
    __tablename__ = "process_records"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    lot_id: Mapped[str] = mapped_column(
        String(30), ForeignKey("receipts.lot_id", ondelete="RESTRICT"), nullable=False
    )
    process_code: Mapped[str] = mapped_column(String(30), nullable=False)
    line_id: Mapped[str] = mapped_column(String(20), nullable=False)
    equipment_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("equipment.id", ondelete="SET NULL"), nullable=True
    )
    operator_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    qty_total: Mapped[float] = mapped_column(Float, nullable=False)
    qty_defect: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    defect_rate: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="in_progress")
    client_request_id: Mapped[Optional[str]] = mapped_column(
        String(100), unique=True, nullable=True
    )
    started_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), nullable=False, server_default=text("NOW()")
    )
    ended_at: Mapped[Optional[datetime]] = mapped_column(
        TIMESTAMP(timezone=True), nullable=True
    )
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class ProcessAlarm(Base):
    __tablename__ = "process_alarms"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    equipment_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("equipment.id", ondelete="CASCADE"), nullable=False
    )
    alarm_type: Mapped[str] = mapped_column(String(50), nullable=False)
    severity: Mapped[str] = mapped_column(String(20), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    metric_type: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    metric_value: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    triggered_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), nullable=False, server_default=text("NOW()")
    )
    acked_at: Mapped[Optional[datetime]] = mapped_column(
        TIMESTAMP(timezone=True), nullable=True
    )
    acked_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    equipment: Mapped["Equipment"] = relationship("Equipment", back_populates="alarms")
