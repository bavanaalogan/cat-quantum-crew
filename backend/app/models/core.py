import enum
from datetime import date, time

from sqlalchemy import Boolean, Date, Enum, ForeignKey, Integer, Numeric, String, Time
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Site(Base):
    __tablename__ = "sites"

    site_id: Mapped[str] = mapped_column(String(10), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    region: Mapped[str] = mapped_column(String(80))
    latitude: Mapped[float] = mapped_column(Numeric(9, 6))
    longitude: Mapped[float] = mapped_column(Numeric(9, 6))
    geofence_radius_m: Mapped[int] = mapped_column(Integer, default=500)
    operating_hours_start: Mapped[time] = mapped_column(Time)
    operating_hours_end: Mapped[time] = mapped_column(Time)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class Operator(Base):
    __tablename__ = "operators"

    operator_id: Mapped[str] = mapped_column(String(10), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    certification: Mapped[str | None] = mapped_column(String(80), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    user: Mapped["User | None"] = relationship(back_populates="operator", uselist=False)


class EquipmentType(Base):
    """One of the 18 Caterpillar-class asset categories. Thresholds are
    tuned per category since duty cycles differ hugely across types."""

    __tablename__ = "equipment_types"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(60), unique=True)
    typical_idle_ratio_max: Mapped[float] = mapped_column(Numeric(4, 3))
    fuel_tank_capacity_l: Mapped[float] = mapped_column(Numeric(7, 1))
    operating_weight_kg: Mapped[float] = mapped_column(Numeric(9, 1))
    hourly_rental_rate: Mapped[float] = mapped_column(Numeric(8, 2))
    service_interval_hours: Mapped[int] = mapped_column(Integer, default=250)
    cat_model_hint: Mapped[str | None] = mapped_column(String(60), nullable=True)
    max_plausible_speed_kmh: Mapped[float] = mapped_column(Numeric(5, 1), default=20)


class EquipmentStatus(str, enum.Enum):
    AVAILABLE = "AVAILABLE"
    RENTED = "RENTED"
    IDLE = "IDLE"
    IN_TRANSIT = "IN_TRANSIT"
    MAINTENANCE = "MAINTENANCE"
    OVERDUE = "OVERDUE"


class Equipment(Base):
    __tablename__ = "equipment"

    equipment_id: Mapped[str] = mapped_column(String(12), primary_key=True)
    equipment_type_id: Mapped[int] = mapped_column(ForeignKey("equipment_types.id"))
    cat_model: Mapped[str] = mapped_column(String(60))
    serial_no: Mapped[str] = mapped_column(String(40), unique=True)
    qr_code: Mapped[str] = mapped_column(String(40), unique=True)
    fuel_tank_capacity_l: Mapped[float] = mapped_column(Numeric(7, 1))
    operating_weight_kg: Mapped[float] = mapped_column(Numeric(9, 1))
    status: Mapped[EquipmentStatus] = mapped_column(
        Enum(EquipmentStatus, name="equipment_status"), default=EquipmentStatus.AVAILABLE
    )
    current_site_id: Mapped[str | None] = mapped_column(ForeignKey("sites.site_id"), nullable=True)
    current_operator_id: Mapped[str | None] = mapped_column(
        ForeignKey("operators.operator_id"), nullable=True
    )
    cumulative_engine_hours: Mapped[float] = mapped_column(Numeric(9, 1), default=0)
    hours_since_service: Mapped[float] = mapped_column(Numeric(9, 1), default=0)
    acquired_on: Mapped[date] = mapped_column(Date)

    equipment_type: Mapped["EquipmentType"] = relationship()
    current_site: Mapped["Site | None"] = relationship(foreign_keys=[current_site_id])
    current_operator: Mapped["Operator | None"] = relationship(foreign_keys=[current_operator_id])
