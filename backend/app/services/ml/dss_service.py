"""Decision Support System scoring: two dollar-quantified, ranked outputs.

Both scorers only surface a recommendation when the number is clearly
positive after subtracting a conservative cost estimate — the brief is
explicit that unprofitable/marginal suggestions erode trust in the whole
panel, so the thresholds below lean conservative on purpose.
"""

from datetime import date
from math import atan2, cos, radians, sin, sqrt

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    DemandForecast, DssRecommendation, DssStatus, DssType, Equipment,
    EquipmentType, EquipmentStatus, Rental, RentalStatus, Site,
)
from app.services.cost_service import accumulated_idle_cost

RE_RENTAL_OVERHEAD_DAYS = 2
MIN_RETURN_EARLY_BENEFIT = 5_000
MIN_REALLOCATE_BENEFIT = 20_000
TRANSPORT_COST_PER_KM = 150
TRANSPORT_KM_PER_DAY = 320  # ~40 km/h x 8 driving hours
ASSUMED_RENTAL_DAYS_FOR_TYPE = 15


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = radians(lat1), radians(lat2)
    dphi, dlambda = radians(lat2 - lat1), radians(lon2 - lon1)
    a = sin(dphi / 2) ** 2 + cos(p1) * cos(p2) * sin(dlambda / 2) ** 2
    return 2 * 6371 * atan2(sqrt(a), sqrt(1 - a))


def _last_known_site(db: Session, equipment_id: str) -> str | None:
    r = db.scalar(
        select(Rental)
        .where(Rental.equipment_id == equipment_id, Rental.site_id.is_not(None))
        .order_by(Rental.rental_start_date.desc())
    )
    return r.site_id if r else None


def _score_return_early(db: Session) -> int:
    open_rentals = db.scalars(
        select(Rental).where(Rental.status.in_([RentalStatus.ACTIVE, RentalStatus.OVERDUE]))
    ).all()

    ranked = []
    for rental in open_rentals:
        equipment = db.get(Equipment, rental.equipment_id)
        eq_type = db.get(EquipmentType, equipment.equipment_type_id) if equipment else None
        if eq_type is None:
            continue
        stats = accumulated_idle_cost(db, rental)
        if stats["days_logged"] < 5:
            continue
        normal_utilization_floor = 1 - float(eq_type.typical_idle_ratio_max)
        if stats["utilization_ratio"] >= normal_utilization_floor:
            continue

        overhead = round(RE_RENTAL_OVERHEAD_DAYS * float(rental.hourly_rental_rate) * 10, 2)
        benefit = round(stats["accumulated_idle_cost"] - overhead, 2)
        if benefit < MIN_RETURN_EARLY_BENEFIT:
            continue
        ranked.append((benefit, rental, stats, overhead))

    ranked.sort(key=lambda x: -x[0])
    for rank, (benefit, rental, stats, overhead) in enumerate(ranked, start=1):
        db.add(
            DssRecommendation(
                type=DssType.RETURN_EARLY, equipment_id=rental.equipment_id, target_site_id=None,
                rank=rank, dollar_value=benefit,
                reasoning={
                    "rental_id": rental.rental_id,
                    "days_logged": stats["days_logged"],
                    "utilization_ratio": stats["utilization_ratio"],
                    "total_idle_hours": stats["total_idle_hours"],
                    "total_engine_hours": stats["total_engine_hours"],
                    "accumulated_idle_cost": stats["accumulated_idle_cost"],
                    "re_rental_overhead_estimate": overhead,
                    "explanation": (
                        f"Idle {stats['total_idle_hours']:.0f}h vs engine {stats['total_engine_hours']:.0f}h "
                        f"over {stats['days_logged']} days ({stats['utilization_ratio']:.0%} utilization) — "
                        f"accrued idle cost of ₹{stats['accumulated_idle_cost']:,.0f} exceeds the estimated "
                        f"₹{overhead:,.0f} cost of returning now and re-renting when actually needed."
                    ),
                },
                status=DssStatus.OPEN,
            )
        )
    return len(ranked)


def _score_reallocate(db: Session) -> int:
    available = db.scalars(select(Equipment).where(Equipment.status == EquipmentStatus.AVAILABLE)).all()
    if not available:
        return 0
    sites = {s.site_id: s for s in db.scalars(select(Site))}

    latest_forecast: dict[tuple[str, int], DemandForecast] = {}
    for f in db.scalars(select(DemandForecast).order_by(DemandForecast.created_at.desc())):
        key = (f.site_id, f.equipment_type_id)
        latest_forecast.setdefault(key, f)

    by_type: dict[int, list[Equipment]] = {}
    for eq in available:
        by_type.setdefault(eq.equipment_type_id, []).append(eq)

    # Score every (site, type, candidate-unit) combination, then greedily
    # assign highest-benefit-first so no single physical unit gets
    # recommended to move to more than one place, and no (site, type) pair
    # gets more than one recommendation (matches the ~1-unit demand signal
    # predicted_units is read as here).
    all_candidates = []
    for (site_id, type_id), forecast in latest_forecast.items():
        target_site = sites.get(site_id)
        candidates = by_type.get(type_id, [])
        if target_site is None or not candidates or float(forecast.predicted_units) < 1:
            continue
        eq_type = db.get(EquipmentType, type_id)

        for eq in candidates:
            source_site_id = _last_known_site(db, eq.equipment_id)
            if source_site_id == site_id:
                continue
            source_site = sites.get(source_site_id) if source_site_id else None
            distance_km = (
                _haversine_km(float(source_site.latitude), float(source_site.longitude), float(target_site.latitude), float(target_site.longitude))
                if source_site else 300.0
            )
            transport_cost = distance_km * TRANSPORT_COST_PER_KM
            transit_days = max(1, round(distance_km / TRANSPORT_KM_PER_DAY))
            downtime_cost = transit_days * float(eq_type.hourly_rental_rate) * 10
            revenue_per_unit = float(eq_type.hourly_rental_rate) * 10 * ASSUMED_RENTAL_DAYS_FOR_TYPE
            predicted_revenue = min(float(forecast.predicted_units), 1.0) * revenue_per_unit
            benefit = round(predicted_revenue - transport_cost - downtime_cost, 2)
            if benefit < MIN_REALLOCATE_BENEFIT:
                continue
            all_candidates.append(dict(
                benefit=benefit, site_id=site_id, type_id=type_id, eq_type=eq_type, target_site=target_site,
                equipment=eq, source_site_id=source_site_id,
                distance_km=round(distance_km, 1), transport_cost=round(transport_cost, 2),
                downtime_cost=round(downtime_cost, 2), predicted_revenue=round(predicted_revenue, 2),
            ))

    all_candidates.sort(key=lambda c: -c["benefit"])
    used_equipment: set[str] = set()
    filled_pairs: set[tuple[str, int]] = set()
    ranked = []
    for c in all_candidates:
        pair = (c["site_id"], c["type_id"])
        if c["equipment"].equipment_id in used_equipment or pair in filled_pairs:
            continue
        used_equipment.add(c["equipment"].equipment_id)
        filled_pairs.add(pair)
        ranked.append((c["site_id"], c["eq_type"], c["target_site"], c))

    for rank, (site_id, eq_type, target_site, best) in enumerate(ranked, start=1):
        db.add(
            DssRecommendation(
                type=DssType.REALLOCATE, equipment_id=best["equipment"].equipment_id, target_site_id=site_id,
                rank=rank, dollar_value=best["benefit"],
                reasoning={
                    "source_site_id": best["source_site_id"],
                    "target_site_id": site_id,
                    "equipment_type": eq_type.name,
                    "distance_km": best["distance_km"],
                    "transport_cost": best["transport_cost"],
                    "downtime_cost": best["downtime_cost"],
                    "predicted_revenue": best["predicted_revenue"],
                    "explanation": (
                        f"Move idle {eq_type.name} {best['equipment'].equipment_id} from "
                        f"{best['source_site_id'] or 'an unknown depot'} to {target_site.name} ({site_id}) — "
                        f"forecasted demand there is worth an estimated ₹{best['predicted_revenue']:,.0f}, "
                        f"comfortably above the ₹{best['transport_cost'] + best['downtime_cost']:,.0f} move cost."
                    ),
                },
                status=DssStatus.OPEN,
            )
        )
    return len(ranked)


def score_dss(db: Session, today: date | None = None) -> dict:
    n_return = _score_return_early(db)
    n_reallocate = _score_reallocate(db)
    db.commit()
    return {"return_early": n_return, "reallocate": n_reallocate}
