"""Idle-cost / utilization math shared by the reports endpoints and the DSS
return-early scoring. Kept as pure functions over already-fetched rows so
both callers get identical numbers."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Rental, UsageLogDaily


def idle_cost_per_day(idle_hours: float, hourly_rate: float) -> float:
    return round(idle_hours * hourly_rate, 2)


def utilization_ratio(engine_hours: float, idle_hours: float) -> float:
    total = engine_hours + idle_hours
    if total <= 0:
        return 0.0
    return round(engine_hours / total, 4)


def accumulated_idle_cost(db: Session, rental: Rental) -> dict:
    """Sums idle-hour cost across a rental's usage_logs to date — the
    number the 'return this asset early' DSS recommendation is built on."""
    rows = db.scalars(
        select(UsageLogDaily).where(UsageLogDaily.equipment_id == rental.equipment_id)
        .where(UsageLogDaily.date >= rental.rental_start_date)
    ).all()
    rate = float(rental.hourly_rental_rate)
    total_idle_hours = sum(float(r.idle_hours) for r in rows)
    total_engine_hours = sum(float(r.engine_hours) for r in rows)
    return {
        "days_logged": len(rows),
        "total_idle_hours": round(total_idle_hours, 2),
        "total_engine_hours": round(total_engine_hours, 2),
        "utilization_ratio": utilization_ratio(total_engine_hours, total_idle_hours),
        "accumulated_idle_cost": round(total_idle_hours * rate, 2),
    }
