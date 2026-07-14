"""ORM models for M7 기준정보관리"""
from sqlalchemy import (
    Boolean, Column, Float, ForeignKey, Integer, String,
    TIMESTAMP, UniqueConstraint, text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from app.core.database import Base


class Customer(Base):
    __tablename__ = "customers"

    id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    code = Column(String(50), unique=True, nullable=False)
    name = Column(String(200), nullable=False)
    type = Column(String(20), nullable=False)          # client / supplier
    bizno = Column(String(20), unique=True, nullable=True)
    contact_name = Column(String(100), nullable=True)
    contact_phone = Column(String(30), nullable=True)
    payment_terms = Column(String(100), nullable=True)
    is_active = Column(Boolean, server_default=text("true"), nullable=False)
    created_at = Column(TIMESTAMP(timezone=True), server_default=text("NOW()"), nullable=False)
    updated_at = Column(TIMESTAMP(timezone=True), nullable=True)


class Product(Base):
    __tablename__ = "products"

    id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    code = Column(String(50), unique=True, nullable=False)
    name = Column(String(200), nullable=False)
    material = Column(String(100), nullable=True)
    thickness = Column(Float, nullable=True)
    capacity = Column(Float, nullable=True)
    unit = Column(String(20), server_default="EA", nullable=False)
    cost = Column(Float, nullable=True)
    is_active = Column(Boolean, server_default=text("true"), nullable=False)
    created_at = Column(TIMESTAMP(timezone=True), server_default=text("NOW()"), nullable=False)
    updated_at = Column(TIMESTAMP(timezone=True), nullable=True)


class Process(Base):
    __tablename__ = "processes"

    id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    code = Column(String(50), unique=True, nullable=False)
    name = Column(String(200), nullable=False)
    sequence = Column(Integer, nullable=False)
    cycle_time_sec = Column(Integer, nullable=True)
    equipment_code = Column(String(50), nullable=True)
    is_active = Column(Boolean, server_default=text("true"), nullable=False)
    created_at = Column(TIMESTAMP(timezone=True), server_default=text("NOW()"), nullable=False)
    updated_at = Column(TIMESTAMP(timezone=True), nullable=True)


class EquipmentMaster(Base):
    """M7 기준정보용 설비 마스터 — M5 equipment 테이블과 분리"""
    __tablename__ = "equipment_master"

    id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    code = Column(String(50), unique=True, nullable=False)
    name = Column(String(200), nullable=False)
    process_code = Column(String(50), nullable=True)
    plc_ip = Column(String(50), nullable=True)
    status = Column(String(30), server_default="idle", nullable=False)
    is_active = Column(Boolean, server_default=text("true"), nullable=False)
    created_at = Column(TIMESTAMP(timezone=True), server_default=text("NOW()"), nullable=False)
    updated_at = Column(TIMESTAMP(timezone=True), nullable=True)


class WorkStandard(Base):
    __tablename__ = "work_standards"

    id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    process_code = Column(String(50), nullable=False)
    version = Column(String(20), nullable=False)
    title = Column(String(200), nullable=True)
    steps = Column(JSONB, nullable=True)               # [{seq, title, description, condition}]
    is_current = Column(Boolean, server_default=text("false"), nullable=False)
    is_active = Column(Boolean, server_default=text("true"), nullable=False)
    created_by = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(TIMESTAMP(timezone=True), server_default=text("NOW()"), nullable=False)

    __table_args__ = (
        UniqueConstraint("process_code", "version", name="uq_work_standards_proc_ver"),
    )


class QualityStandard(Base):
    __tablename__ = "quality_standards"

    id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    target_type = Column(String(50), nullable=True)    # product / process
    target_code = Column(String(50), nullable=False)
    version = Column(String(20), nullable=False)
    criteria = Column(JSONB, nullable=True)             # [{item, min, max, unit, method}]
    is_current = Column(Boolean, server_default=text("false"), nullable=False)
    is_active = Column(Boolean, server_default=text("true"), nullable=False)
    created_by = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(TIMESTAMP(timezone=True), server_default=text("NOW()"), nullable=False)

    __table_args__ = (
        UniqueConstraint("target_code", "version", name="uq_quality_standards_target_ver"),
    )
