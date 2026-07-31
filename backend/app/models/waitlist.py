import enum
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class WaitingListStatus(str, enum.Enum):
    WAITING = "WAITING"
    FULFILLED = "FULFILLED"
    CANCELLED = "CANCELLED"


class WaitingListEntry(Base):
    """An operator queued for a specific unit that's currently RENTED to
    someone else — populated from the operator-app's 'Join Waiting List'
    flow, consumed by reallocation."""

    __tablename__ = "waiting_list_entries"

    id: Mapped[int] = mapped_column(primary_key=True)
    equipment_id: Mapped[str] = mapped_column(ForeignKey("equipment.equipment_id"), index=True)
    operator_id: Mapped[str] = mapped_column(ForeignKey("operators.operator_id"))
    reason: Mapped[str] = mapped_column(Text)
    requested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    priority: Mapped[int] = mapped_column(Integer)
    status: Mapped[WaitingListStatus] = mapped_column(
        Enum(WaitingListStatus, name="waiting_list_status"), default=WaitingListStatus.WAITING, index=True
    )

    equipment: Mapped["Equipment"] = relationship()
    operator: Mapped["Operator"] = relationship()


class ReallocationRecord(Base):
    """Audit trail of a unit's custody being force-transferred from its
    current operator to the next-in-queue operator, triggered by an
    anomaly/reallocation decision rather than a normal check-in."""

    __tablename__ = "reallocation_records"

    id: Mapped[int] = mapped_column(primary_key=True)
    equipment_id: Mapped[str] = mapped_column(ForeignKey("equipment.equipment_id"), index=True)
    from_operator_id: Mapped[str | None] = mapped_column(ForeignKey("operators.operator_id"), nullable=True)
    to_operator_id: Mapped[str] = mapped_column(ForeignKey("operators.operator_id"))
    reallocated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    reason: Mapped[str] = mapped_column(Text)
    alert_id: Mapped[int | None] = mapped_column(ForeignKey("alerts.id"), nullable=True)
    triggered_by_operator_id: Mapped[str | None] = mapped_column(ForeignKey("operators.operator_id"), nullable=True)

    equipment: Mapped["Equipment"] = relationship()
