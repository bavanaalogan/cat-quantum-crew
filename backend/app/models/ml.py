import enum
from datetime import date, datetime

from sqlalchemy import JSON, Date, DateTime, Enum, ForeignKey, Integer, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class DemandForecast(Base):
    """Populated by the batch forecasting job (moving-average / exponential
    smoothing baseline, segmented per equipment_type + site)."""

    __tablename__ = "demand_forecasts"

    id: Mapped[int] = mapped_column(primary_key=True)
    site_id: Mapped[str] = mapped_column(ForeignKey("sites.site_id"), index=True)
    equipment_type_id: Mapped[int] = mapped_column(ForeignKey("equipment_types.id"), index=True)
    forecast_date: Mapped[date] = mapped_column(Date, index=True)
    horizon_days: Mapped[int] = mapped_column(Integer)
    predicted_units: Mapped[float] = mapped_column(Numeric(6, 2))
    confidence: Mapped[float] = mapped_column(Numeric(4, 3))
    basis_days: Mapped[int] = mapped_column(Integer)
    model_version: Mapped[str] = mapped_column(String(40), default="baseline-moving-avg-v1")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    site: Mapped["Site"] = relationship()
    equipment_type: Mapped["EquipmentType"] = relationship()


class DssType(str, enum.Enum):
    RETURN_EARLY = "RETURN_EARLY"
    REALLOCATE = "REALLOCATE"


class DssStatus(str, enum.Enum):
    OPEN = "OPEN"
    ACTIONED = "ACTIONED"
    DISMISSED = "DISMISSED"


class DssRecommendation(Base):
    """Ranked, dollar-quantified Decision Support System output. Populated
    by the batch DSS scoring job — the API only ever reads it."""

    __tablename__ = "dss_recommendations"

    id: Mapped[int] = mapped_column(primary_key=True)
    type: Mapped[DssType] = mapped_column(Enum(DssType, name="dss_type"), index=True)
    equipment_id: Mapped[str] = mapped_column(ForeignKey("equipment.equipment_id"), index=True)
    target_site_id: Mapped[str | None] = mapped_column(ForeignKey("sites.site_id"), nullable=True)
    rank: Mapped[int] = mapped_column(Integer)
    dollar_value: Mapped[float] = mapped_column(Numeric(12, 2))
    reasoning: Mapped[dict] = mapped_column(JSON)
    status: Mapped[DssStatus] = mapped_column(Enum(DssStatus, name="dss_status"), default=DssStatus.OPEN)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    equipment: Mapped["Equipment"] = relationship()
    target_site: Mapped["Site | None"] = relationship()
