"""M5 설비 관련 SQLAlchemy ORM 모델"""
import uuid
from datetime import datetime
from sqlalchemy import (
    String, Integer, Text, Boolean, SmallInteger, Numeric,
    ForeignKey, TIMESTAMP, text, BigInteger,
)
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.dialects.postgresql import UUID
from app.core.database import Base


class Equipment(Base):
    """설비 마스터"""
    __tablename__ = "equipment"

    id: Mapped[str] = mapped_column(String(20), primary_key=True)
    code: Mapped[str] = mapped_column(String(20), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    line: Mapped[str] = mapped_column(String(50), nullable=False)
    type: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, server_default="idle")
    ip_address: Mapped[str | None] = mapped_column(String(45), nullable=True)
    modbus_unit_id: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), nullable=False, server_default=text("NOW()")
    )


class ProcessRecord(Base):
    """공정실적"""
    __tablename__ = "process_records"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    lot_no: Mapped[str] = mapped_column(String(30), nullable=False)
    order_no: Mapped[str | None] = mapped_column(String(30), nullable=True)
    equipment_id: Mapped[str] = mapped_column(String(20), ForeignKey("equipment.id"), nullable=False)
    process_step: Mapped[str] = mapped_column(String(50), nullable=False)
    operator_id: Mapped[str] = mapped_column(String(50), nullable=False)
    started_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    actual_qty: Mapped[int] = mapped_column(Integer, nullable=False)
    defect_qty: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    defect_reason: Mapped[str | None] = mapped_column(String(200), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, server_default="normal")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    client_request_id: Mapped[str | None] = mapped_column(String(100), unique=True, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), nullable=False, server_default=text("NOW()")
    )
    updated_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), nullable=False, server_default=text("NOW()")
    )


class EquipmentAlarm(Base):
    """설비 알람"""
    __tablename__ = "equipment_alarms"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    equipment_id: Mapped[str] = mapped_column(String(20), ForeignKey("equipment.id"), nullable=False)
    alarm_code: Mapped[str] = mapped_column(String(50), nullable=False)
    level: Mapped[str] = mapped_column(String(20), nullable=False)
    message: Mapped[str] = mapped_column(String(500), nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), nullable=False, server_default=text("NOW()")
    )
    resolved_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    resolved_by: Mapped[str | None] = mapped_column(String(50), nullable=True)
    ack: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="FALSE")
    ack_by: Mapped[str | None] = mapped_column(String(50), nullable=True)
    ack_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    ack_note: Mapped[str | None] = mapped_column(Text, nullable=True)
