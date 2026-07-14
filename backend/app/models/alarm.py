import uuid
from datetime import datetime
from sqlalchemy import String, Text, Boolean, BigInteger, ForeignKey, TIMESTAMP, text
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.dialects.postgresql import UUID
from app.core.database import Base


class Alarm(Base):
    __tablename__ = "alarms"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    level: Mapped[str] = mapped_column(String(20), nullable=False)       # critical | warning
    module: Mapped[str] = mapped_column(String(10), nullable=False)
    equipment_name: Mapped[str | None] = mapped_column(String(100))
    lot_no: Mapped[str | None] = mapped_column(String(50))
    message: Mapped[str] = mapped_column(Text, nullable=False)
    acked: Mapped[bool] = mapped_column(Boolean, default=False)
    acked_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))
    acked_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True))
    occurred_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), server_default=text("NOW()"))
