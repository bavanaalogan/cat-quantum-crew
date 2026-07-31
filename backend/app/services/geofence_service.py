"""Real-time-style rule engine over the raw telemetry feed: geofence/theft
detection, off-hours movement, fuel-drain-while-stationary, and speed-profile
anomalies.

Designed to run as a scan over recent telemetry (called from POST
/api/ml/recompute for the demo, but written so it could equally run per-ping
at ingest time — see run_geofence_scan's per-equipment loop). A single
"exited boundary" ping is deliberately NOT enough to raise a theft alert:
the exit has to persist past DWELL_THRESHOLD_MINUTES, which is what filters
out momentary GPS jitter (see the "jitter" seed scenario, which must NOT
raise an alert here).
"""

from datetime import datetime, time as dtime, timedelta
from math import atan2, cos, radians, sin, sqrt

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Equipment, EquipmentType, Rental, Site, TelemetryRaw
from app.services.alert_service import create_alert_if_new

DWELL_THRESHOLD_MINUTES = 10
FUEL_DRAIN_THRESHOLD_PCT = 15.0
SPEED_ANOMALY_MULTIPLIER = 1.15
DEFAULT_LOOKBACK_DAYS = 35

EARTH_RADIUS_M = 6_371_000


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = radians(lat1), radians(lat2)
    dphi = radians(lat2 - lat1)
    dlambda = radians(lon2 - lon1)
    a = sin(dphi / 2) ** 2 + cos(p1) * cos(p2) * sin(dlambda / 2) ** 2
    return 2 * EARTH_RADIUS_M * atan2(sqrt(a), sqrt(1 - a))


def _within_operating_hours(ts: datetime, h_start: dtime, h_end: dtime) -> bool:
    if h_start == dtime(0, 0) and h_end >= dtime(23, 59):
        return True  # 24-hour site (mining) — "off-hours" doesn't apply
    local = ts.time()
    if h_start <= h_end:
        return h_start <= local <= h_end
    return local >= h_start or local <= h_end  # overnight window, not used currently


def _rental_covering(rentals_sorted: list[Rental], on_date) -> Rental | None:
    """Rentals for one equipment never overlap, so at most one can cover a
    given date — but a piece of equipment can cycle through several
    different rentals (at different sites) inside one lookback window, so
    each ping must be resolved to the rental that was actually open *on
    that ping's date*, not just whichever rental happens to be open today."""
    for r in rentals_sorted:
        if r.rental_start_date > on_date:
            break
        end = r.actual_return_date  # None means still open (ACTIVE/OVERDUE)
        if end is None or on_date < end:
            return r
    return None


def run_geofence_scan(db: Session, lookback_days: int = DEFAULT_LOOKBACK_DAYS) -> dict:
    since = datetime.now().astimezone() - timedelta(days=lookback_days)

    equipment_ids = list(
        db.scalars(
            select(TelemetryRaw.equipment_id).where(TelemetryRaw.timestamp >= since).distinct()
        )
    )
    rentals_by_equipment: dict[str, list[Rental]] = {}
    for r in db.scalars(select(Rental).where(Rental.equipment_id.in_(equipment_ids))):
        rentals_by_equipment.setdefault(r.equipment_id, []).append(r)
    for rentals in rentals_by_equipment.values():
        rentals.sort(key=lambda r: r.rental_start_date)

    sites = {s.site_id: s for s in db.scalars(select(Site))}
    types = {t.id: t for t in db.scalars(select(EquipmentType))}
    equipment_by_id = {e.equipment_id: e for e in db.scalars(select(Equipment))}

    counts = {
        "GEOFENCE_BREACH": 0, "OFF_HOURS_MOVEMENT": 0,
        "FUEL_DRAIN_STATIONARY": 0, "SPEED_PROFILE_ANOMALY": 0,
    }

    for equipment_id in equipment_ids:
        equipment = equipment_by_id.get(equipment_id)
        rentals_sorted = rentals_by_equipment.get(equipment_id, [])
        if equipment is None or not rentals_sorted:
            continue
        eq_type = types.get(equipment.equipment_type_id)

        pings = list(
            db.scalars(
                select(TelemetryRaw)
                .where(TelemetryRaw.equipment_id == equipment_id, TelemetryRaw.timestamp >= since)
                .order_by(TelemetryRaw.timestamp)
            )
        )
        if not pings:
            continue

        outside_since: datetime | None = None
        breach_flagged_for_excursion = False
        off_hours_flagged_days: set = set()
        prev_stationary = None  # (timestamp, fuel_pct)
        current_rental_id: int | None = None

        for ping in pings:
            rental = _rental_covering(rentals_sorted, ping.timestamp.date())
            if rental is None:
                continue
            if rental.rental_id != current_rental_id:
                # Switched to a different rental (equipment returned, then
                # re-rented elsewhere) — excursion/stationary state from the
                # previous rental no longer applies.
                outside_since = None
                breach_flagged_for_excursion = False
                prev_stationary = None
                current_rental_id = rental.rental_id
            site = sites.get(rental.site_id) if rental.site_id else None

            lat, lon = float(ping.latitude), float(ping.longitude)

            if site is not None:
                dist = haversine_m(lat, lon, float(site.latitude), float(site.longitude))
                is_outside = dist > site.geofence_radius_m

                if is_outside:
                    if outside_since is None:
                        outside_since = ping.timestamp
                        breach_flagged_for_excursion = False
                    dwell_minutes = (ping.timestamp - outside_since).total_seconds() / 60
                    if dwell_minutes >= DWELL_THRESHOLD_MINUTES and not breach_flagged_for_excursion:
                        created = create_alert_if_new(
                            db,
                            equipment_id=equipment_id,
                            alert_type="GEOFENCE_BREACH",
                            severity="CRITICAL",
                            description=(
                                f"{equipment_id} left the {dist:.0f}m radius of site {site.site_id} "
                                f"and stayed outside for {dwell_minutes:.0f}+ minutes without a checkout "
                                f"event — possible theft."
                            ),
                            evidence={
                                "site_id": site.site_id,
                                "geofence_radius_m": site.geofence_radius_m,
                                "exit_started_at": outside_since.isoformat(),
                                "confirmed_at": ping.timestamp.isoformat(),
                                "dwell_minutes": round(dwell_minutes, 1),
                                "distance_m": round(dist, 1),
                                "telemetry_ids": [
                                    p.id for p in pings
                                    if outside_since <= p.timestamp <= ping.timestamp
                                ],
                            },
                            dedup_key=f"geofence:{equipment_id}:{outside_since.isoformat()}",
                            rental_id=rental.rental_id,
                            site_id=site.site_id,
                        )
                        breach_flagged_for_excursion = True
                        if created:
                            counts["GEOFENCE_BREACH"] += 1
                else:
                    outside_since = None
                    breach_flagged_for_excursion = False

                if (
                    not _within_operating_hours(ping.timestamp, site.operating_hours_start, site.operating_hours_end)
                    and (ping.engine_on or float(ping.speed_kmh) > 0)
                    and ping.timestamp.date() not in off_hours_flagged_days
                ):
                    created = create_alert_if_new(
                        db,
                        equipment_id=equipment_id,
                        alert_type="OFF_HOURS_MOVEMENT",
                        severity="MEDIUM",
                        description=(
                            f"{equipment_id} showed engine/movement activity at "
                            f"{ping.timestamp.strftime('%H:%M')} on {ping.timestamp.date()}, outside "
                            f"site {site.site_id}'s operating hours "
                            f"({site.operating_hours_start}-{site.operating_hours_end})."
                        ),
                        evidence={
                            "site_id": site.site_id,
                            "operating_hours": [str(site.operating_hours_start), str(site.operating_hours_end)],
                            "telemetry_id": ping.id,
                            "timestamp": ping.timestamp.isoformat(),
                            "speed_kmh": float(ping.speed_kmh),
                            "engine_on": ping.engine_on,
                        },
                        dedup_key=f"offhours:{equipment_id}:{ping.timestamp.date().isoformat()}",
                        rental_id=rental.rental_id,
                        site_id=site.site_id,
                    )
                    off_hours_flagged_days.add(ping.timestamp.date())
                    if created:
                        counts["OFF_HOURS_MOVEMENT"] += 1

            is_stationary = (not ping.engine_on) and float(ping.speed_kmh) == 0
            if is_stationary:
                if prev_stationary is not None:
                    prev_ts, prev_fuel = prev_stationary
                    drop = prev_fuel - float(ping.fuel_level_pct)
                    if drop >= FUEL_DRAIN_THRESHOLD_PCT:
                        created = create_alert_if_new(
                            db,
                            equipment_id=equipment_id,
                            alert_type="FUEL_DRAIN_STATIONARY",
                            severity="HIGH",
                            description=(
                                f"{equipment_id} fuel level dropped {drop:.0f} percentage points "
                                f"between {prev_ts.strftime('%H:%M')} and {ping.timestamp.strftime('%H:%M')} "
                                f"on {ping.timestamp.date()} while parked with the engine off — possible "
                                f"siphoning."
                            ),
                            evidence={
                                "before": {"timestamp": prev_ts.isoformat(), "fuel_level_pct": prev_fuel},
                                "after": {"timestamp": ping.timestamp.isoformat(), "fuel_level_pct": float(ping.fuel_level_pct)},
                                "drop_pct": round(drop, 1),
                            },
                            dedup_key=f"fueldrain:{equipment_id}:{ping.timestamp.date().isoformat()}",
                            rental_id=rental.rental_id,
                            site_id=rental.site_id,
                        )
                        if created:
                            counts["FUEL_DRAIN_STATIONARY"] += 1
                prev_stationary = (ping.timestamp, float(ping.fuel_level_pct))
            else:
                prev_stationary = None

            if eq_type is not None:
                max_speed = float(eq_type.max_plausible_speed_kmh)
                if float(ping.speed_kmh) > max_speed * SPEED_ANOMALY_MULTIPLIER:
                    created = create_alert_if_new(
                        db,
                        equipment_id=equipment_id,
                        alert_type="SPEED_PROFILE_ANOMALY",
                        severity="HIGH",
                        description=(
                            f"{equipment_id} ({eq_type.name}) recorded {float(ping.speed_kmh):.0f} km/h at "
                            f"{ping.timestamp.strftime('%Y-%m-%d %H:%M')}, above its ~{max_speed:.0f} km/h "
                            f"self-propelled limit — likely being transported."
                        ),
                        evidence={
                            "telemetry_id": ping.id,
                            "timestamp": ping.timestamp.isoformat(),
                            "speed_kmh": float(ping.speed_kmh),
                            "max_plausible_speed_kmh": max_speed,
                        },
                        dedup_key=f"speed:{equipment_id}:{ping.timestamp.isoformat()}",
                        rental_id=rental.rental_id,
                        site_id=rental.site_id,
                    )
                    if created:
                        counts["SPEED_PROFILE_ANOMALY"] += 1

    db.commit()
    return counts
