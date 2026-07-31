from collections import defaultdict
from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_manager
from app.models import DemandForecast, Equipment, EquipmentType, Rental, Site
from app.schemas.forecast import ForecastOut

router = APIRouter(prefix="/api/forecasts", tags=["forecasts"])


def _to_out(db: Session, f: DemandForecast) -> ForecastOut:
    site = db.get(Site, f.site_id)
    eq_type = db.get(EquipmentType, f.equipment_type_id)
    return ForecastOut(
        id=f.id, site_id=f.site_id, site_name=site.name if site else None,
        equipment_type_id=f.equipment_type_id, equipment_type_name=eq_type.name if eq_type else None,
        forecast_date=f.forecast_date, horizon_days=f.horizon_days,
        predicted_units=float(f.predicted_units), confidence=float(f.confidence),
        basis_days=f.basis_days, model_version=f.model_version, created_at=f.created_at,
    )


@router.get("", response_model=list[ForecastOut])
def list_forecasts(
    site_id: str | None = None,
    equipment_type_id: int | None = None,
    db: Session = Depends(get_db),
    _=Depends(require_manager),
) -> list[ForecastOut]:
    # Always the most recent forecast per (site, type) pair.
    latest_by_pair: dict[tuple, DemandForecast] = {}
    query = select(DemandForecast).order_by(DemandForecast.created_at.desc())
    if site_id:
        query = query.where(DemandForecast.site_id == site_id)
    if equipment_type_id:
        query = query.where(DemandForecast.equipment_type_id == equipment_type_id)
    for f in db.scalars(query):
        key = (f.site_id, f.equipment_type_id)
        latest_by_pair.setdefault(key, f)
    return [_to_out(db, f) for f in latest_by_pair.values()]


@router.get("/history")
def forecast_history(
    site_id: str,
    equipment_type_id: int,
    months: int = 13,
    db: Session = Depends(get_db),
    _=Depends(require_manager),
) -> dict:
    """The historical monthly rental-start counts a forecast for this
    (site, type) pair was computed from — what a click on a forecast point
    drills into."""
    rows = db.execute(
        select(Rental.rental_start_date)
        .join(Equipment, Equipment.equipment_id == Rental.equipment_id)
        .where(Rental.site_id == site_id, Equipment.equipment_type_id == equipment_type_id)
    ).all()

    today = date.today()
    y, m = today.year, today.month
    month_keys = []
    for _ in range(months):
        month_keys.append((y, m))
        m -= 1
        if m == 0:
            m, y = 12, y - 1
    month_keys.reverse()

    counts: dict[tuple, int] = defaultdict(int)
    for (start,) in rows:
        counts[(start.year, start.month)] += 1

    series = [{"month": f"{y:04d}-{m:02d}", "rentals_started": counts.get((y, m), 0)} for y, m in month_keys]
    return {"site_id": site_id, "equipment_type_id": equipment_type_id, "series": series}
