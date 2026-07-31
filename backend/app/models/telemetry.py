from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class TelemetryRaw(Base):
    """Raw GPS/engine-state pings — the Product Link-style feed used by
    geofence/theft detection. One row per ping (~every 15-30 min simulated)."""

    __tablename__ = "telemetry_raw"

    id: Mapped[int] = mapped_column(primary_key=True)
    equipment_id: Mapped[str] = mapped_column(ForeignKey("equipment.equipment_id"), index=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    latitude: Mapped[float] = mapped_column(Numeric(9, 6))
    longitude: Mapped[float] = mapped_column(Numeric(9, 6))
    speed_kmh: Mapped[float] = mapped_column(Numeric(6, 2), default=0)
    fuel_level_pct: Mapped[float] = mapped_column(Numeric(5, 2))
    engine_on: Mapped[bool] = mapped_column(Boolean, default=False)


class UsageLogHourly(Base):
    """Raw hourly engine/idle/fuel readings, rolled up into UsageLogDaily."""

    __tablename__ = "usage_logs_hourly"

    id: Mapped[int] = mapped_column(primary_key=True)
    equipment_id: Mapped[str] = mapped_column(ForeignKey("equipment.equipment_id"), index=True)
    hour_timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    engine_hours: Mapped[float] = mapped_column(Numeric(4, 3))
    idle_hours: Mapped[float] = mapped_column(Numeric(4, 3))
    fuel_used_l: Mapped[float] = mapped_column(Numeric(7, 2))
    fault_codes: Mapped[str | None] = mapped_column(String(200), nullable=True)


class UsageLogDaily(Base):
    """Daily rollup of usage_logs_hourly — the primary source for reporting,
    utilization, idle-cost, and anomaly detection."""

    __tablename__ = "usage_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    equipment_id: Mapped[str] = mapped_column(ForeignKey("equipment.equipment_id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    site_id: Mapped[str | None] = mapped_column(ForeignKey("sites.site_id"), nullable=True)
    operator_id: Mapped[str | None] = mapped_column(ForeignKey("operators.operator_id"), nullable=True)
    engine_hours: Mapped[float] = mapped_column(Numeric(5, 2))
    idle_hours: Mapped[float] = mapped_column(Numeric(5, 2))
    fuel_used_l: Mapped[float] = mapped_column(Numeric(7, 2))
    distance_km: Mapped[float] = mapped_column(Numeric(7, 2), default=0)
    latitude: Mapped[float | None] = mapped_column(Numeric(9, 6), nullable=True)
    longitude: Mapped[float | None] = mapped_column(Numeric(9, 6), nullable=True)
    fault_codes: Mapped[str | None] = mapped_column(String(200), nullable=True)

    equipment: Mapped["Equipment"] = relationship()
    site: Mapped["Site | None"] = relationship()
    operator: Mapped["Operator | None"] = relationship()
