import uuid
from decimal import Decimal
from datetime import datetime
from sqlalchemy import String, Numeric, TIMESTAMP, text
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.dialects.postgresql import UUID
from app.core.database import Base


class DashboardThreshold(Base):
    __tablename__ = "dashboard_thresholds"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    metric_name: Mapped[str] = mapped_column(String(50), nullable=False, unique=True)
    warning_value: Mapped[Decimal | None] = mapped_column(Numeric)
    critical_value: Mapped[Decimal | None] = mapped_column(Numeric)
    unit: Mapped[str | None] = mapped_column(String(20))
    updated_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), server_default=text("NOW()"))
