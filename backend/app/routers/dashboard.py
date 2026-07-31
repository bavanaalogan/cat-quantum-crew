from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_manager
from app.models import Alert, AlertStatus, Equipment, EquipmentStatus, EquipmentType, Rental, RentalStatus, Site, UsageLogDaily
from app.services.cost_service import utilization_ratio

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/kpis")
def kpis(db: Session = Depends(get_db), _=Depends(require_manager)) -> dict:
    total = db.scalar(select(func.count(Equipment.equipment_id))) or 0
    by_status = dict(db.execute(select(Equipment.status, func.count(Equipment.equipment_id)).group_by(Equipment.status)).all())
    rented = by_status.get(EquipmentStatus.RENTED, 0)
    overdue = by_status.get(EquipmentStatus.OVERDUE, 0)
    open_alerts = db.scalar(select(func.count(Alert.id)).where(Alert.status != AlertStatus.RESOLVED)) or 0

    since = date.today() - timedelta(days=30)
    rows = list(db.scalars(select(UsageLogDaily).where(UsageLogDaily.date >= since)))
    total_engine = sum(float(r.engine_hours) for r in rows)
    total_idle = sum(float(r.idle_hours) for r in rows)

    return {
        "total_units": total,
        "rented": rented,
        "available": by_status.get(EquipmentStatus.AVAILABLE, 0),
        "idle_or_maintenance": by_status.get(EquipmentStatus.MAINTENANCE, 0) + by_status.get(EquipmentStatus.IDLE, 0),
        "overdue": overdue,
        "fleet_utilization_ratio": utilization_ratio(total_engine, total_idle),
        "open_alerts": open_alerts,
    }


@router.get("/status-distribution")
def status_distribution(db: Session = Depends(get_db), _=Depends(require_manager)) -> list[dict]:
    rows = db.execute(select(Equipment.status, func.count(Equipment.equipment_id)).group_by(Equipment.status)).all()
    return [{"status": status.value, "count": count} for status, count in rows]


@router.get("/composition-by-type")
def composition_by_type(db: Session = Depends(get_db), _=Depends(require_manager)) -> list[dict]:
    rows = db.execute(
        select(EquipmentType.name, func.count(Equipment.equipment_id))
        .join(Equipment, Equipment.equipment_type_id == EquipmentType.id)
        .group_by(EquipmentType.name)
        .order_by(func.count(Equipment.equipment_id).desc())
    ).all()
    return [{"equipment_type": name, "count": count} for name, count in rows]


@router.get("/utilization-by-site")
def utilization_by_site(days: int = 30, db: Session = Depends(get_db), _=Depends(require_manager)) -> list[dict]:
    since = date.today() - timedelta(days=days)
    rows = list(db.scalars(select(UsageLogDaily).where(UsageLogDaily.date >= since, UsageLogDaily.site_id.is_not(None))))
    sites = {s.site_id: s.name for s in db.scalars(select(Site))}

    per_site: dict[str, dict] = {}
    for r in rows:
        bucket = per_site.setdefault(r.site_id, {"engine": 0.0, "idle": 0.0})
        bucket["engine"] += float(r.engine_hours)
        bucket["idle"] += float(r.idle_hours)

    return [
        {
            "site_id": site_id, "site_name": sites.get(site_id, site_id),
            "utilization_ratio": utilization_ratio(b["engine"], b["idle"]),
            "engine_hours": round(b["engine"], 1), "idle_hours": round(b["idle"], 1),
        }
        for site_id, b in sorted(per_site.items(), key=lambda kv: -kv[1]["engine"])
    ]


@router.get("/map")
def fleet_map(db: Session = Depends(get_db), _=Depends(require_manager)) -> list[dict]:
    sites = {s.site_id: s for s in db.scalars(select(Site))}
    rows = list(db.scalars(select(Equipment).where(Equipment.current_site_id.is_not(None))))
    out = []
    for eq in rows:
        site = sites.get(eq.current_site_id)
        if site is None:
            continue
        out.append(
            {
                "equipment_id": eq.equipment_id, "status": eq.status.value,
                "site_id": site.site_id, "site_name": site.name,
                "latitude": float(site.latitude), "longitude": float(site.longitude),
            }
        )
    return out
