import enum
from datetime import datetime

from sqlalchemy import JSON, DateTime, Enum, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class AlertType(str, enum.Enum):
    GEOFENCE_BREACH = "GEOFENCE_BREACH"
    OFF_HOURS_MOVEMENT = "OFF_HOURS_MOVEMENT"
    FUEL_DRAIN_STATIONARY = "FUEL_DRAIN_STATIONARY"
    SPEED_PROFILE_ANOMALY = "SPEED_PROFILE_ANOMALY"
    OVERDUE = "OVERDUE"
    RETURN_DUE_SOON = "RETURN_DUE_SOON"
    IDLE_ANOMALY = "IDLE_ANOMALY"
    MECHANICAL_DEGRADATION = "MECHANICAL_DEGRADATION"
    UNASSIGNED_OPERATOR = "UNASSIGNED_OPERATOR"
    UNASSIGNED_SITE = "UNASSIGNED_SITE"
    MAINTENANCE_DUE = "MAINTENANCE_DUE"
    DATA_INTEGRITY = "DATA_INTEGRITY"
    COST_OVERRUN = "COST_OVERRUN"
    # Instant, single-reading rules (operator "live meter input" check) —
    # distinct from IDLE_ANOMALY, which is a weekly statistical outlier.
    ZERO_PRODUCTIVE_HOURS = "ZERO_PRODUCTIVE_HOURS"
    HIGH_IDLE_RATIO = "HIGH_IDLE_RATIO"
    FUEL_ANOMALY = "FUEL_ANOMALY"
    EXTENDED_NO_UPDATE = "EXTENDED_NO_UPDATE"


class AlertSeverity(str, enum.Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class AlertStatus(str, enum.Enum):
    OPEN = "OPEN"
    ACK = "ACK"
    RESOLVED = "RESOLVED"


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(primary_key=True)
    equipment_id: Mapped[str] = mapped_column(ForeignKey("equipment.equipment_id"), index=True)
    rental_id: Mapped[int | None] = mapped_column(ForeignKey("rentals.rental_id"), nullable=True)
    site_id: Mapped[str | None] = mapped_column(ForeignKey("sites.site_id"), nullable=True)
    alert_type: Mapped[AlertType] = mapped_column(Enum(AlertType, name="alert_type"), index=True)
    severity: Mapped[AlertSeverity] = mapped_column(Enum(AlertSeverity, name="alert_severity"))
    status: Mapped[AlertStatus] = mapped_column(
        Enum(AlertStatus, name="alert_status"), default=AlertStatus.OPEN, index=True
    )
    detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    resolution_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    description: Mapped[str] = mapped_column(Text)
    evidence: Mapped[dict] = mapped_column(JSON)
    dedup_key: Mapped[str] = mapped_column(String(160), index=True)

    equipment: Mapped["Equipment"] = relationship()
    rental: Mapped["Rental | None"] = relationship()
    site: Mapped["Site | None"] = relationship()
