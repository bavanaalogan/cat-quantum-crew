from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import CurrentUser, get_current_user
from app.models import Equipment, EquipmentType, Site, UsageLogDaily, UsageLogHourly
from app.schemas.usage import LiveCheckRequest, LiveCheckResponse, UsageHourlyIngestRequest, UsageLogDailyOut
from app.services import rental_service
from app.services.alert_service import create_alert_if_new
from app.services.cost_service import utilization_ratio

router = APIRouter(prefix="/api/usage", tags=["usage"])


@router.get("/daily", response_model=list[UsageLogDailyOut])
def list_daily_usage(
    equipment_id: str | None = None,
    site_id: str | None = None,
    since: date | None = None,
    until: date | None = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
) -> list[UsageLogDaily]:
    query = select(UsageLogDaily)
    if equipment_id:
        query = query.where(UsageLogDaily.equipment_id == equipment_id)
    if site_id:
        query = query.where(UsageLogDaily.site_id == site_id)
    if since:
        query = query.where(UsageLogDaily.date >= since)
    if until:
        query = query.where(UsageLogDaily.date <= until)
    return list(db.scalars(query.order_by(UsageLogDaily.date)))


@router.get("/summary")
def usage_summary(
    since: date | None = None,
    until: date | None = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
) -> dict:
    until = until or datetime.now(timezone.utc).date()
    since = since or until - timedelta(days=30)

    rows = list(db.scalars(select(UsageLogDaily).where(UsageLogDaily.date >= since, UsageLogDaily.date <= until)))
    sites = {s.site_id: s.name for s in db.scalars(select(Site))}

    total_engine = sum(float(r.engine_hours) for r in rows)
    total_idle = sum(float(r.idle_hours) for r in rows)

    per_site: dict[str, dict] = {}
    for r in rows:
        key = r.site_id or "UNASSIGNED"
        bucket = per_site.setdefault(
            key, {"site_id": r.site_id, "site_name": sites.get(r.site_id, "Unassigned"), "engine_hours": 0.0, "idle_hours": 0.0, "equipment_ids": set()},
        )
        bucket["engine_hours"] += float(r.engine_hours)
        bucket["idle_hours"] += float(r.idle_hours)
        bucket["equipment_ids"].add(r.equipment_id)

    usage_per_site = [
        {
            "site_id": b["site_id"], "site_name": b["site_name"],
            "engine_hours": round(b["engine_hours"], 1), "idle_hours": round(b["idle_hours"], 1),
            "utilization_ratio": utilization_ratio(b["engine_hours"], b["idle_hours"]),
            "equipment_count": len(b["equipment_ids"]),
        }
        for b in sorted(per_site.values(), key=lambda b: -b["engine_hours"])
    ]

    return {
        "since": str(since), "until": str(until),
        "total_engine_hours": round(total_engine, 1),
        "total_idle_hours": round(total_idle, 1),
        "utilization_ratio": utilization_ratio(total_engine, total_idle),
        "usage_per_site": usage_per_site,
    }


@router.post("/hourly", status_code=201)
def ingest_hourly_usage(payload: UsageHourlyIngestRequest, db: Session = Depends(get_db), _=Depends(get_current_user)) -> dict:
    row = UsageLogHourly(
        equipment_id=payload.equipment_id, hour_timestamp=payload.hour_timestamp or datetime.now(timezone.utc),
        engine_hours=payload.engine_hours, idle_hours=payload.idle_hours,
        fuel_used_l=payload.fuel_used_l, fault_codes=payload.fault_codes,
    )
    db.add(row)
    db.commit()
    return {"id": row.id}


@router.get("/hourly")
def list_hourly_usage(
    equipment_id: str,
    since: datetime | None = None,
    until: datetime | None = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
) -> list[dict]:
    query = select(UsageLogHourly).where(UsageLogHourly.equipment_id == equipment_id)
    if since:
        query = query.where(UsageLogHourly.hour_timestamp >= since)
    if until:
        query = query.where(UsageLogHourly.hour_timestamp <= until)
    rows = list(db.scalars(query.order_by(UsageLogHourly.hour_timestamp)))
    return [
        {
            "id": r.id, "equipment_id": r.equipment_id, "hour_timestamp": r.hour_timestamp,
            "engine_hours": float(r.engine_hours), "idle_hours": float(r.idle_hours),
            "fuel_used_l": float(r.fuel_used_l), "fault_codes": r.fault_codes,
        }
        for r in rows
    ]


@router.post("/live-check", response_model=LiveCheckResponse)
def live_check(
    payload: LiveCheckRequest, db: Session = Depends(get_db), user: CurrentUser = Depends(get_current_user)
) -> LiveCheckResponse:
    """Ingests one live field reading for real, then immediately runs
    instant single-reading rules — the field-operator tool's 'enter live
    meter readings to trigger an anomaly scan' feature. Distinct from the
    batch IDLE_ANOMALY z-score check, which needs a week of history."""
    equipment = db.get(Equipment, payload.equipment_id)
    if equipment is None:
        raise HTTPException(404, "Equipment not found")

    rental = rental_service.get_open_rental(db, payload.equipment_id)
    if rental is None:
        raise HTTPException(400, f"{payload.equipment_id} has no open rental to check.")

    now = datetime.now(timezone.utc)
    today = now.date()
    # usage_logs_hourly's engine/idle columns hold a *fraction of one clock
    # hour* (max ~1.0 each) — a live field reading like "11 idle hrs" is a
    # whole-day total, so it belongs in the daily rollup (usage_logs) that
    # the charts/DSS/cost service already read, not the hourly table.
    daily_row = db.scalar(
        select(UsageLogDaily).where(UsageLogDaily.equipment_id == payload.equipment_id, UsageLogDaily.date == today)
    )
    if daily_row is None:
        daily_row = UsageLogDaily(
            equipment_id=payload.equipment_id, date=today, site_id=rental.site_id, operator_id=rental.operator_id,
            engine_hours=0, idle_hours=0, fuel_used_l=0, distance_km=0,
        )
        db.add(daily_row)
    daily_row.engine_hours = payload.engine_hours
    daily_row.idle_hours = payload.idle_hours
    if payload.fuel_used_l is not None:
        daily_row.fuel_used_l = payload.fuel_used_l

    new_ids: list[int] = []
    engine_hours, idle_hours = payload.engine_hours, payload.idle_hours
    total = engine_hours + idle_hours
    today_key = now.date().isoformat()

    zero_productive = engine_hours == 0 and idle_hours > 3
    if zero_productive:
        alert = create_alert_if_new(
            db, equipment_id=payload.equipment_id, alert_type="ZERO_PRODUCTIVE_HOURS", severity="HIGH",
            description=(
                f"{payload.equipment_id} reported ZERO productive engine hours but {idle_hours:.1f} idle "
                f"hours — the equipment appears to be running but performing no work."
            ),
            evidence={"engine_hours": engine_hours, "idle_hours": idle_hours, "reported_at": now.isoformat()},
            dedup_key=f"zero_productive:{payload.equipment_id}:{today_key}",
            rental_id=rental.rental_id, site_id=rental.site_id,
        )
        if alert:
            new_ids.append(alert.id)

    if not zero_productive and total > 5 and idle_hours / total > 0.75:
        idle_ratio_pct = round(idle_hours / total * 100)
        alert = create_alert_if_new(
            db, equipment_id=payload.equipment_id, alert_type="HIGH_IDLE_RATIO", severity="HIGH",
            description=(
                f"{payload.equipment_id} is spending {idle_ratio_pct}% of runtime idling "
                f"({idle_hours:.1f} idle hrs vs {engine_hours:.1f} engine hrs)."
            ),
            evidence={"engine_hours": engine_hours, "idle_hours": idle_hours, "idle_ratio_pct": idle_ratio_pct, "threshold_pct": 75},
            dedup_key=f"high_idle_ratio:{payload.equipment_id}:{today_key}",
            rental_id=rental.rental_id, site_id=rental.site_id,
        )
        if alert:
            new_ids.append(alert.id)

    if payload.fuel_used_l and engine_hours > 0:
        eq_type = db.get(EquipmentType, equipment.equipment_type_id)
        tank = float(eq_type.fuel_tank_capacity_l) if eq_type else 300.0
        normal_rate = tank / 9.0
        actual_rate = payload.fuel_used_l / engine_hours
        if actual_rate > normal_rate * 2:
            alert = create_alert_if_new(
                db, equipment_id=payload.equipment_id, alert_type="FUEL_ANOMALY", severity="MEDIUM",
                description=(
                    f"{payload.equipment_id} is consuming {actual_rate:.1f} L/engine-hr — over 2x the "
                    f"~{normal_rate:.1f} L/hr expected for this unit's tank size."
                ),
                evidence={"fuel_used_l": payload.fuel_used_l, "engine_hours": engine_hours, "actual_rate_l_per_hr": round(actual_rate, 2), "normal_rate_l_per_hr": round(normal_rate, 2)},
                dedup_key=f"fuel_anomaly:{payload.equipment_id}:{today_key}",
                rental_id=rental.rental_id, site_id=rental.site_id,
            )
            if alert:
                new_ids.append(alert.id)

    db.commit()
    return LiveCheckResponse(new_alert_ids=new_ids)
