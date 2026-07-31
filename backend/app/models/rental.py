import enum
from datetime import date, datetime

from sqlalchemy import Date, DateTime, Enum, ForeignKey, Integer, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class RentalStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    RETURNED = "RETURNED"
    OVERDUE = "OVERDUE"


class Rental(Base):
    __tablename__ = "rentals"

    rental_id: Mapped[int] = mapped_column(primary_key=True)
    equipment_id: Mapped[str] = mapped_column(ForeignKey("equipment.equipment_id"))
    site_id: Mapped[str | None] = mapped_column(ForeignKey("sites.site_id"), nullable=True)
    operator_id: Mapped[str | None] = mapped_column(ForeignKey("operators.operator_id"), nullable=True)
    rental_start_date: Mapped[date] = mapped_column(Date)
    expected_return_date: Mapped[date] = mapped_column(Date)
    actual_return_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    rental_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    hourly_rental_rate: Mapped[float] = mapped_column(Numeric(8, 2))
    planned_cost: Mapped[float] = mapped_column(Numeric(12, 2))
    actual_cost: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True)
    status: Mapped[RentalStatus] = mapped_column(
        Enum(RentalStatus, name="rental_status"), default=RentalStatus.ACTIVE
    )

    equipment: Mapped["Equipment"] = relationship()
    site: Mapped["Site | None"] = relationship()
    operator: Mapped["Operator | None"] = relationship()
    handovers: Mapped[list["RentalHandover"]] = relationship(back_populates="rental")


class RentalHandover(Base):
    """Mid-rental operator swap (e.g. shift change) that does not close the rental."""

    __tablename__ = "rental_handovers"

    id: Mapped[int] = mapped_column(primary_key=True)
    rental_id: Mapped[int] = mapped_column(ForeignKey("rentals.rental_id"))
    from_operator_id: Mapped[str | None] = mapped_column(
        ForeignKey("operators.operator_id"), nullable=True
    )
    to_operator_id: Mapped[str] = mapped_column(ForeignKey("operators.operator_id"))
    handover_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    rental: Mapped["Rental"] = relationship(back_populates="handovers")


class EventType(str, enum.Enum):
    CHECKOUT = "CHECKOUT"
    CHECKIN = "CHECKIN"
    HANDOVER = "HANDOVER"


class ScanMethod(str, enum.Enum):
    QR = "QR"
    RFID = "RFID"
    MANUAL = "MANUAL"


class CheckinEvent(Base):
    """Raw QR/RFID scan log — distinct from rental dates, which record the
    rental period itself."""

    __tablename__ = "checkin_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    equipment_id: Mapped[str] = mapped_column(ForeignKey("equipment.equipment_id"))
    rental_id: Mapped[int | None] = mapped_column(ForeignKey("rentals.rental_id"), nullable=True)
    event_type: Mapped[EventType] = mapped_column(Enum(EventType, name="event_type"))
    method: Mapped[ScanMethod] = mapped_column(Enum(ScanMethod, name="scan_method"))
    code_scanned: Mapped[str] = mapped_column(String(40))
    operator_id: Mapped[str | None] = mapped_column(ForeignKey("operators.operator_id"), nullable=True)
    site_id: Mapped[str | None] = mapped_column(ForeignKey("sites.site_id"), nullable=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
