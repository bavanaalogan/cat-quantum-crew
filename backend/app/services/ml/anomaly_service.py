"""Batch anomaly detection: rule-based flags for well-understood patterns
(unassigned operator/site, maintenance-due, data integrity, cost overrun,
overdue/return-due-soon) layered with a statistical outlier check (z-score
on idle-to-engine ratio, computed WITHIN each equipment_type category —
a Dragline's normal idle ratio is not a Wheel Loader's) that also tries to
tell a sudden misuse spike apart from a gradual mechanical-degradation
trend.

Everything here is a deterministic rule/statistics baseline. A future
iteration could replace the idle-ratio outlier check with a trained
IsolationForest/RandomForest over the same per-equipment feature vector
(recent idle ratio, trend, fuel-per-engine-hour, fault-code frequency)
without changing the alerts schema or the API that serves it.
"""

import statistics
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Equipment, EquipmentType, Rental, RentalStatus, UsageLogDaily
from app.services.alert_service import create_alert_if_new

COST_OVERRUN_THRESHOLD = 1.15
COST_OVERRUN_LOOKBACK_DAYS = 60
IDLE_ZSCORE_THRESHOLD = 1.5
MISUSE_JUMP_THRESHOLD = 0.25
RETURN_DUE_SOON_DAYS = 3


def _severity_for_overshoot(ratio_over_threshold: float) -> str:
    if ratio_over_threshold > 1.0:
        return "HIGH"
    if ratio_over_threshold > 0.4:
        return "MEDIUM"
    return "LOW"


def _rule_based_flags(db: Session, today: date) -> dict:
    counts = {
        "UNASSIGNED_OPERATOR": 0, "UNASSIGNED_SITE": 0, "MAINTENANCE_DUE": 0,
        "DATA_INTEGRITY": 0, "COST_OVERRUN": 0, "OVERDUE": 0, "RETURN_DUE_SOON": 0,
    }

    open_rentals = db.scalars(
        select(Rental).where(Rental.status.in_([RentalStatus.ACTIVE, RentalStatus.OVERDUE]))
    ).all()

    for rental in open_rentals:
        if rental.operator_id is None:
            created = create_alert_if_new(
                db, equipment_id=rental.equipment_id, alert_type="UNASSIGNED_OPERATOR",
                severity="MEDIUM",
                description=(
                    f"Rental #{rental.rental_id} on {rental.equipment_id} has been active since "
                    f"{rental.rental_start_date} with no operator assigned — usage can't be attributed."
                ),
                evidence={"rental_id": rental.rental_id, "rental_start_date": str(rental.rental_start_date)},
                dedup_key=f"unassigned_operator:{rental.rental_id}",
                rental_id=rental.rental_id, site_id=rental.site_id,
            )
            if created:
                counts["UNASSIGNED_OPERATOR"] += 1

        if rental.site_id is None:
            created = create_alert_if_new(
                db, equipment_id=rental.equipment_id, alert_type="UNASSIGNED_SITE",
                severity="MEDIUM",
                description=(
                    f"Rental #{rental.rental_id} on {rental.equipment_id} has no site recorded — "
                    f"the asset can't be geofence-checked or included in site utilization reports."
                ),
                evidence={"rental_id": rental.rental_id, "rental_start_date": str(rental.rental_start_date)},
                dedup_key=f"unassigned_site:{rental.rental_id}",
                rental_id=rental.rental_id,
            )
            if created:
                counts["UNASSIGNED_SITE"] += 1

        if rental.status == RentalStatus.OVERDUE:
            days_overdue = (today - rental.expected_return_date).days
            created = create_alert_if_new(
                db, equipment_id=rental.equipment_id, alert_type="OVERDUE",
                severity="HIGH" if days_overdue > 7 else "MEDIUM",
                description=(
                    f"{rental.equipment_id} is {days_overdue} day(s) overdue — expected back "
                    f"{rental.expected_return_date}, not yet checked in."
                ),
                evidence={"rental_id": rental.rental_id, "expected_return_date": str(rental.expected_return_date), "days_overdue": days_overdue},
                dedup_key=f"overdue:{rental.rental_id}",
                rental_id=rental.rental_id, site_id=rental.site_id,
            )
            if created:
                counts["OVERDUE"] += 1
        elif 0 <= (rental.expected_return_date - today).days <= RETURN_DUE_SOON_DAYS:
            days_left = (rental.expected_return_date - today).days
            created = create_alert_if_new(
                db, equipment_id=rental.equipment_id, alert_type="RETURN_DUE_SOON",
                severity="LOW",
                description=(
                    f"{rental.equipment_id} is due back "
                    + ("today." if days_left == 0 else f"in {days_left} day(s), on {rental.expected_return_date}.")
                ),
                evidence={"rental_id": rental.rental_id, "expected_return_date": str(rental.expected_return_date), "days_left": days_left},
                dedup_key=f"return_due_soon:{rental.rental_id}",
                rental_id=rental.rental_id, site_id=rental.site_id,
            )
            if created:
                counts["RETURN_DUE_SOON"] += 1

    recent_returns = db.scalars(
        select(Rental).where(Rental.status == RentalStatus.RETURNED, Rental.actual_return_date >= today - timedelta(days=COST_OVERRUN_LOOKBACK_DAYS))
    )
    for rental in recent_returns:
        if (
            rental.actual_cost
            and rental.planned_cost
            and float(rental.actual_cost) > float(rental.planned_cost) * COST_OVERRUN_THRESHOLD
        ):
            overrun_pct = float(rental.actual_cost / rental.planned_cost - 1) * 100
            created = create_alert_if_new(
                db, equipment_id=rental.equipment_id, alert_type="COST_OVERRUN",
                severity=_severity_for_overshoot(overrun_pct / 100),
                description=(
                    f"Rental #{rental.rental_id} on {rental.equipment_id} cost {overrun_pct:.0f}% more than "
                    f"planned (actual ₹{float(rental.actual_cost):,.0f} vs planned ₹{float(rental.planned_cost):,.0f}) "
                    f"due to a late return."
                ),
                evidence={
                    "rental_id": rental.rental_id, "planned_cost": float(rental.planned_cost),
                    "actual_cost": float(rental.actual_cost), "overrun_pct": round(overrun_pct, 1),
                },
                dedup_key=f"cost_overrun:{rental.rental_id}",
                rental_id=rental.rental_id, site_id=rental.site_id,
            )
            if created:
                counts["COST_OVERRUN"] += 1

        if (
            rental.actual_return_date is not None
            and (rental.actual_return_date < rental.rental_start_date or (rental.rental_days or 0) <= 0)
        ):
            created = create_alert_if_new(
                db, equipment_id=rental.equipment_id, alert_type="DATA_INTEGRITY",
                severity="LOW",
                description=(
                    f"Rental #{rental.rental_id} on {rental.equipment_id} has an inconsistent date range "
                    f"(start {rental.rental_start_date}, return {rental.actual_return_date})."
                ),
                evidence={
                    "rental_id": rental.rental_id, "rental_start_date": str(rental.rental_start_date),
                    "actual_return_date": str(rental.actual_return_date), "rental_days": rental.rental_days,
                },
                dedup_key=f"data_integrity:{rental.rental_id}",
                rental_id=rental.rental_id,
            )
            if created:
                counts["DATA_INTEGRITY"] += 1

    for equipment in db.scalars(select(Equipment)):
        eq_type = db.get(EquipmentType, equipment.equipment_type_id)
        if eq_type and float(equipment.hours_since_service) >= eq_type.service_interval_hours:
            overshoot = float(equipment.hours_since_service) / eq_type.service_interval_hours - 1
            created = create_alert_if_new(
                db, equipment_id=equipment.equipment_id, alert_type="MAINTENANCE_DUE",
                severity=_severity_for_overshoot(overshoot),
                description=(
                    f"{equipment.equipment_id} has run {float(equipment.hours_since_service):.0f}h since its "
                    f"last service — {eq_type.service_interval_hours}h interval for {eq_type.name} has been "
                    f"exceeded by {overshoot * 100:.0f}%."
                ),
                evidence={
                    "hours_since_service": float(equipment.hours_since_service),
                    "service_interval_hours": eq_type.service_interval_hours,
                },
                dedup_key=f"maintenance_due:{equipment.equipment_id}",
                rental_id=None, site_id=equipment.current_site_id,
            )
            if created:
                counts["MAINTENANCE_DUE"] += 1

    return counts


def _weekly_idle_ratios(rows: list[UsageLogDaily], today: date, n_weeks: int = 4) -> list[float]:
    weeks = []
    for w in range(n_weeks):
        lo, hi = today - timedelta(days=(w + 1) * 7), today - timedelta(days=w * 7)
        engine = sum(float(r.engine_hours) for r in rows if lo <= r.date < hi)
        idle = sum(float(r.idle_hours) for r in rows if lo <= r.date < hi)
        total = engine + idle
        weeks.append(idle / total if total > 0 else None)
    weeks.reverse()  # oldest -> newest
    return weeks


def _idle_outlier_flags(db: Session, today: date) -> dict:
    counts = {"IDLE_ANOMALY": 0, "MECHANICAL_DEGRADATION": 0}

    open_rentals = {
        r.equipment_id: r
        for r in db.scalars(select(Rental).where(Rental.status.in_([RentalStatus.ACTIVE, RentalStatus.OVERDUE])))
    }
    equipment_by_id = {e.equipment_id: e for e in db.scalars(select(Equipment))}
    since = today - timedelta(days=28)
    logs_by_equipment: dict[str, list[UsageLogDaily]] = {}
    for row in db.scalars(select(UsageLogDaily).where(UsageLogDaily.date >= since, UsageLogDaily.equipment_id.in_(open_rentals.keys()))):
        logs_by_equipment.setdefault(row.equipment_id, []).append(row)

    # latest-week idle ratio per equipment, grouped by type, for the
    # within-category z-score check.
    latest_ratio_by_equipment: dict[str, float] = {}
    ratios_by_type: dict[int, list[float]] = {}
    for equipment_id, rows in logs_by_equipment.items():
        weeks = _weekly_idle_ratios(rows, today)
        latest = weeks[-1]
        if latest is None:
            continue
        latest_ratio_by_equipment[equipment_id] = latest
        eq = equipment_by_id.get(equipment_id)
        if eq:
            ratios_by_type.setdefault(eq.equipment_type_id, []).append(latest)

    for equipment_id, latest in latest_ratio_by_equipment.items():
        eq = equipment_by_id[equipment_id]
        peers = ratios_by_type.get(eq.equipment_type_id, [])
        if len(peers) < 3:
            continue
        mean, stdev = statistics.mean(peers), statistics.pstdev(peers) or 0.01
        zscore = (latest - mean) / stdev
        if zscore < IDLE_ZSCORE_THRESHOLD:
            continue

        rows = logs_by_equipment[equipment_id]
        weeks = _weekly_idle_ratios(rows, today)
        clean_weeks = [w for w in weeks if w is not None]
        rental = open_rentals[equipment_id]

        is_sudden_jump = len(clean_weeks) >= 2 and (clean_weeks[-1] - clean_weeks[-2]) >= MISUSE_JUMP_THRESHOLD
        is_gradual_rise = (
            len(clean_weeks) >= 3
            and all(b - a >= -0.02 for a, b in zip(clean_weeks, clean_weeks[1:]))
            and (clean_weeks[-1] - clean_weeks[0]) >= 0.10
        )

        if is_sudden_jump or not is_gradual_rise:
            created = create_alert_if_new(
                db, equipment_id=equipment_id, alert_type="IDLE_ANOMALY",
                severity="HIGH" if zscore > 2.5 else "MEDIUM",
                description=(
                    f"{equipment_id}'s idle ratio this week ({latest:.0%}) is a statistical outlier for "
                    f"{eq.equipment_type.name} (z={zscore:.1f} vs peer mean {mean:.0%}) with a sudden jump — "
                    f"likely misuse or an unassigned/idle rental, not a mechanical issue."
                ),
                evidence={"weekly_idle_ratios": weeks, "peer_mean": round(mean, 3), "zscore": round(zscore, 2)},
                dedup_key=f"idle_anomaly:{equipment_id}:{today.isocalendar()[1]}",
                rental_id=rental.rental_id, site_id=rental.site_id,
            )
            if created:
                counts["IDLE_ANOMALY"] += 1
        else:
            created = create_alert_if_new(
                db, equipment_id=equipment_id, alert_type="MECHANICAL_DEGRADATION",
                severity="MEDIUM",
                description=(
                    f"{equipment_id}'s idle ratio has climbed steadily over the last month "
                    f"({' -> '.join(f'{w:.0%}' for w in clean_weeks)}) — a gradual rise like this reads as "
                    f"mechanical degradation rather than misuse; worth a maintenance check."
                ),
                evidence={"weekly_idle_ratios": weeks, "peer_mean": round(mean, 3), "zscore": round(zscore, 2)},
                dedup_key=f"mechanical_degradation:{equipment_id}:{today.isocalendar()[1]}",
                rental_id=rental.rental_id, site_id=rental.site_id,
            )
            if created:
                counts["MECHANICAL_DEGRADATION"] += 1

    return counts


def score_anomalies(db: Session, today: date | None = None) -> dict:
    today = today or date.today()
    counts = _rule_based_flags(db, today)
    counts.update(_idle_outlier_flags(db, today))
    db.commit()
    return counts
