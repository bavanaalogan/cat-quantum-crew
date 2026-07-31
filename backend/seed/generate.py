"""Deterministic synthetic data generator.

Builds the full dataset in memory (as lists of dicts keyed by table name)
and hands it to seed/load.py to insert. Kept independent of app.db so it
can be unit-tested / inspected without a live database connection.

Anchors "now" to a fixed simulated date (not the real current date) so
reruns are reproducible. A 15-month history is generated; the most recent
30 days additionally get hourly usage logs + raw GPS telemetry, which is
where the deliberately-injected anomaly/theft scenarios live.
"""

import random
import sys
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from math import cos, radians, sin

import numpy as np

sys.path.append(str(Path(__file__).resolve().parents[1]))

from app.security import hash_password  # noqa: E402
from seed.reference_data import EQUIPMENT_TYPES, EQUIPMENT_TYPE_COUNTS, SITES, PHASE_ORDER  # noqa: E402

SEED = 42
SIM_NOW = date(2026, 7, 30)
HISTORY_MONTHS = 15
HISTORY_START = date(2025, 5, 1)
RECENT_WINDOW_DAYS = 30
RECENT_START = SIM_NOW - timedelta(days=RECENT_WINDOW_DAYS)
DEG_PER_METER_LAT = 1 / 111_320.0


def _deg_per_meter_lon(lat: float) -> float:
    return 1 / (111_320.0 * max(cos(radians(lat)), 0.01))


def build_dataset(seed: int = SEED) -> dict:
    rnd = random.Random(seed)
    rng = np.random.default_rng(seed)

    equipment_types, type_meta, type_id_by_name = _build_equipment_types()
    sites, site_meta = _build_sites()
    operators, users = _build_people(rnd)
    equipment, eq_meta = _build_equipment(rnd, rng, type_meta, type_id_by_name)

    rentals, checkin_events, rental_handovers, rental_meta = _build_rentals(
        rnd, rng, equipment, eq_meta, type_meta, site_meta, [o["operator_id"] for o in operators]
    )
    scenarios = _pick_scenarios(rnd, rental_meta, site_meta)
    usage_logs, usage_index = _build_daily_usage(
        rnd, rng, rental_meta, eq_meta, type_meta, scenarios
    )
    _finalize_equipment_state(rnd, equipment, eq_meta, rental_meta)
    usage_logs_hourly, telemetry_raw = _build_recent_granular(
        rnd, rng, rental_meta, usage_index, type_meta, site_meta, scenarios
    )

    return {
        "equipment_types": equipment_types,
        "sites": sites,
        "operators": operators,
        "users": users,
        "equipment": equipment,
        "rentals": rentals,
        "checkin_events": checkin_events,
        "rental_handovers": rental_handovers,
        "usage_logs": usage_logs,
        "usage_logs_hourly": usage_logs_hourly,
        "telemetry_raw": telemetry_raw,
        "_scenarios": scenarios,
    }


# --------------------------------------------------------------------------
# Reference tables
# --------------------------------------------------------------------------


def _build_equipment_types():
    rows, meta, id_by_name = [], {}, {}
    for i, (name, idle_max, tank, weight, rate, service_hr, model_hint, max_speed, phase) in enumerate(
        EQUIPMENT_TYPES, start=1
    ):
        id_by_name[name] = i
        rows.append(
            dict(
                id=i,
                name=name,
                typical_idle_ratio_max=idle_max,
                fuel_tank_capacity_l=tank,
                operating_weight_kg=weight,
                hourly_rental_rate=rate,
                service_interval_hours=service_hr,
                cat_model_hint=model_hint,
                max_plausible_speed_kmh=max_speed,
            )
        )
        meta[name] = dict(
            id=i,
            idle_max=idle_max,
            tank=tank,
            weight=weight,
            rate=rate,
            service_hr=service_hr,
            model_hint=model_hint,
            max_speed=max_speed,
            phase=phase,
        )
    return rows, meta, id_by_name


def _build_sites():
    rows, meta = [], {}
    for site_id, name, region, lat, lon, radius_m, h_start, h_end, is_mining, trend in SITES:
        rows.append(
            dict(
                site_id=site_id,
                name=name,
                region=region,
                latitude=lat,
                longitude=lon,
                geofence_radius_m=radius_m,
                operating_hours_start=h_start,
                operating_hours_end=h_end,
                active=True,
            )
        )
        meta[site_id] = dict(
            lat=lat, lon=lon, radius_m=radius_m, h_start=h_start, h_end=h_end,
            is_mining=is_mining, trend=trend,
        )
    return rows, meta


_FIRST_NAMES = [
    "Aarav", "Vihaan", "Aditya", "Sai", "Rohan", "Karthik", "Arjun", "Vikram",
    "Suresh", "Ramesh", "Deepak", "Manoj", "Anil", "Sanjay", "Rakesh", "Vijay",
    "Pooja", "Neha", "Priya", "Anjali", "Kavya", "Sneha", "Divya", "Meera",
]
_LAST_NAMES = [
    "Sharma", "Verma", "Patel", "Reddy", "Nair", "Iyer", "Kumar", "Singh",
    "Gupta", "Rao", "Das", "Mishra", "Joshi", "Chauhan", "Yadav", "Pillai",
]
_CERTS = [
    "Heavy Equipment License", "Class A Operator Cert", "Mining Safety Cert",
    "Standard Operator Cert", "Crane & Rigging Cert",
]


def _build_people(rnd: random.Random):
    operators, users = [], []
    for i in range(101, 141):
        operator_id = f"OP{i}"
        name = f"{rnd.choice(_FIRST_NAMES)} {rnd.choice(_LAST_NAMES)}"
        operators.append(
            dict(
                operator_id=operator_id,
                name=name,
                certification=rnd.choice(_CERTS),
                phone=f"+91-{rnd.randint(70000, 99999)}{rnd.randint(10000, 99999)}",
                active=True,
            )
        )
        users.append(
            dict(
                username=operator_id.lower(),
                password_hash=hash_password("operator123"),
                full_name=name,
                role="OPERATOR",
                operator_id=operator_id,
                active=True,
            )
        )
    for i in range(1, 4):
        users.append(
            dict(
                username=f"manager{i}",
                password_hash=hash_password("manager123"),
                full_name=f"{rnd.choice(_FIRST_NAMES)} {rnd.choice(_LAST_NAMES)}",
                role="MANAGER",
                operator_id=None,
                active=True,
            )
        )
    return operators, users


# --------------------------------------------------------------------------
# Equipment
# --------------------------------------------------------------------------


def _build_equipment(rnd, rng, type_meta, type_id_by_name):
    rows = []
    eq_meta: dict[str, dict] = {}
    seq = 1001
    for type_name, count in EQUIPMENT_TYPE_COUNTS.items():
        meta = type_meta[type_name]
        for _ in range(count):
            equipment_id = f"EQ{seq}"
            seq += 1
            jitter = rng.uniform(0.95, 1.05)
            baseline_hours = float(rng.uniform(200, 3000))
            overshoot_service = rnd.random() < 0.08
            hours_since_service = (
                meta["service_hr"] * rng.uniform(1.05, 1.4)
                if overshoot_service
                else baseline_hours % meta["service_hr"]
            )
            rows.append(
                dict(
                    equipment_id=equipment_id,
                    equipment_type_id=meta["id"],
                    cat_model=meta.get("model_hint") or "",
                    serial_no=f"SN-{equipment_id}-{rnd.randint(10000,99999)}",
                    qr_code=f"QR-{equipment_id}",
                    fuel_tank_capacity_l=round(meta["tank"] * jitter, 1),
                    operating_weight_kg=round(meta["weight"] * jitter, 1),
                    status="AVAILABLE",
                    current_site_id=None,
                    current_operator_id=None,
                    cumulative_engine_hours=round(baseline_hours, 1),
                    hours_since_service=round(hours_since_service, 1),
                    acquired_on=SIM_NOW - timedelta(days=int(rng.integers(200, 2500))),
                )
            )
            eq_meta[equipment_id] = dict(
                type_name=type_name,
                cumulative_engine_hours=baseline_hours,
                hours_since_service=hours_since_service,
                overshoot_service=overshoot_service,
            )
    return rows, eq_meta


# --------------------------------------------------------------------------
# Rentals — generated per-equipment so a unit's rentals never overlap
# --------------------------------------------------------------------------

_PHASE_WINDOWS = {"EARTHMOVING": (0, 80), "COMPACTION_GRADING": (60, 150), "FINISHING": (130, 210)}
_PHASE_DURATION_RANGE = {
    "EARTHMOVING": (10, 35),
    "COMPACTION_GRADING": (8, 25),
    "FINISHING": (5, 20),
    "MINING_SPECIALIZED": (25, 90),
}
_CYCLE_LEN = 210


def _site_weight(site_id: str, site_meta: dict, phase: str, current_date: date) -> float:
    meta = site_meta[site_id]
    if phase == "MINING_SPECIALIZED":
        return 5.0 if meta["is_mining"] else 0.05
    if meta["is_mining"]:
        return 3.0 if phase == "EARTHMOVING" else 0.05

    offset = (int(site_id[1:]) * 31) % 97
    day_idx = (current_date - HISTORY_START).days + offset
    pos = day_idx % _CYCLE_LEN
    lo, hi = _PHASE_WINDOWS[phase]
    base = 4.0 if lo <= pos < hi else 0.3

    month = current_date.month
    seasonal = 1.4 if month in (10, 11, 12, 1, 2) else (0.7 if month in (6, 7, 8, 9) else 1.0)

    span = max((SIM_NOW - HISTORY_START).days, 1)
    progress = (current_date - HISTORY_START).days / span
    if meta["trend"] == "growing":
        trend_factor = 0.5 + progress
    elif meta["trend"] == "winding_down":
        trend_factor = 1.5 - progress
    else:
        trend_factor = 1.0

    return base * seasonal * trend_factor


def _build_rentals(rnd, rng, equipment, eq_meta, type_meta, site_meta, operator_ids):
    rentals, checkin_events, rental_handovers = [], [], []
    rental_meta: dict[int, dict] = {}
    site_ids = list(site_meta.keys())
    rental_id_seq = 1
    ce_id_seq = 1
    ho_id_seq = 1

    for eq in equipment:
        equipment_id = eq["equipment_id"]
        type_name = eq_meta[equipment_id]["type_name"]
        meta = type_meta[type_name]
        phase = meta["phase"]
        dur_lo, dur_hi = _PHASE_DURATION_RANGE[phase]

        cursor = HISTORY_START + timedelta(days=int(rng.integers(0, 60)))
        first = True
        while cursor < SIM_NOW:
            if not first:
                cursor = cursor + timedelta(days=rnd.randint(3, 40))
            first = False
            if cursor >= SIM_NOW:
                break

            start_dt = cursor
            duration = rnd.randint(dur_lo, dur_hi)
            expected_return = start_dt + timedelta(days=duration)

            weights = [_site_weight(sid, site_meta, phase, start_dt) for sid in site_ids]
            site_id = rnd.choices(site_ids, weights=weights, k=1)[0]
            if rnd.random() < 0.04:
                site_id = None

            operator_id = rnd.choice(operator_ids) if rnd.random() < 0.85 else None

            days_past_expected = (SIM_NOW - expected_return).days
            if days_past_expected <= 0:
                status, actual_return = "ACTIVE", None
            else:
                roll = rnd.random()
                if days_past_expected > 90:
                    roll = min(roll, 0.85)  # force into a returned bucket for very old rentals
                if roll < 0.70:
                    actual_return = expected_return - timedelta(days=rnd.randint(0, 2))
                    status = "RETURNED"
                elif roll < 0.90:
                    actual_return = expected_return + timedelta(days=rnd.randint(1, 15))
                    status = "RETURNED"
                else:
                    actual_return, status = None, "OVERDUE"

            rate = meta["rate"] * rnd.uniform(0.97, 1.03)
            daily_rate = rate * 10
            planned_cost = round(duration * daily_rate, 2)
            actual_cost = None
            if actual_return is not None:
                actual_days = max((actual_return - start_dt).days, 1)
                actual_cost = round(actual_days * daily_rate, 2)

            rid = rental_id_seq
            rental_id_seq += 1
            rentals.append(
                dict(
                    rental_id=rid,
                    equipment_id=equipment_id,
                    site_id=site_id,
                    operator_id=operator_id,
                    rental_start_date=start_dt,
                    expected_return_date=expected_return,
                    actual_return_date=actual_return,
                    rental_days=duration,
                    hourly_rental_rate=round(rate, 2),
                    planned_cost=planned_cost,
                    actual_cost=actual_cost,
                    status=status,
                )
            )

            handover_date, handover_to = None, None
            if operator_id and duration >= 10 and rnd.random() < 0.2:
                other_operators = [o for o in operator_ids if o != operator_id]
                handover_to = rnd.choice(other_operators)
                handover_offset = rnd.randint(duration // 3, max(2 * duration // 3, duration // 3 + 1))
                handover_date = start_dt + timedelta(days=handover_offset)
                rental_handovers.append(
                    dict(
                        id=ho_id_seq,
                        rental_id=rid,
                        from_operator_id=operator_id,
                        to_operator_id=handover_to,
                        handover_at=datetime.combine(handover_date, time(13, 0), tzinfo=timezone.utc),
                    )
                )
                ho_id_seq += 1
                checkin_events.append(
                    dict(
                        id=ce_id_seq,
                        equipment_id=equipment_id,
                        rental_id=rid,
                        event_type="HANDOVER",
                        method="QR",
                        code_scanned=f"QR-{equipment_id}",
                        operator_id=handover_to,
                        site_id=site_id,
                        timestamp=datetime.combine(handover_date, time(13, 0), tzinfo=timezone.utc),
                    )
                )
                ce_id_seq += 1

            checkin_events.append(
                dict(
                    id=ce_id_seq,
                    equipment_id=equipment_id,
                    rental_id=rid,
                    event_type="CHECKOUT",
                    method=rnd.choice(["QR", "QR", "QR", "RFID", "MANUAL"]),
                    code_scanned=f"QR-{equipment_id}",
                    operator_id=operator_id,
                    site_id=site_id,
                    timestamp=datetime.combine(start_dt, time(8, 0), tzinfo=timezone.utc),
                )
            )
            ce_id_seq += 1
            if actual_return is not None:
                checkin_events.append(
                    dict(
                        id=ce_id_seq,
                        equipment_id=equipment_id,
                        rental_id=rid,
                        event_type="CHECKIN",
                        method=rnd.choice(["QR", "QR", "QR", "RFID", "MANUAL"]),
                        code_scanned=f"QR-{equipment_id}",
                        operator_id=handover_to or operator_id,
                        site_id=site_id,
                        timestamp=datetime.combine(actual_return, time(17, 0), tzinfo=timezone.utc),
                    )
                )
                ce_id_seq += 1

            rental_meta[rid] = dict(
                equipment_id=equipment_id,
                phase=phase,
                type_name=type_name,
                site_id=site_id,
                operator_id=operator_id,
                handover_date=handover_date,
                handover_to=handover_to,
                start=start_dt,
                expected_return=expected_return,
                actual_return=actual_return,
                status=status,
            )

            if status != "RETURNED":
                # Equipment is currently out (ACTIVE, not yet due, or OVERDUE
                # and never returned) — it can't start another rental before
                # this one closes, and this one never closes within the sim.
                break

            cursor = actual_return

    return rentals, checkin_events, rental_handovers, rental_meta


# --------------------------------------------------------------------------
# Scenario selection — decided before usage/telemetry so both the daily
# rollups (idle-heavy) and the raw feed (theft/jitter/fuel-drain/off-hours)
# can be shaped consistently.
# --------------------------------------------------------------------------


def _pick_scenarios(rnd, rental_meta, site_meta):
    open_rentals = [
        rid for rid, rm in rental_meta.items()
        if rm["status"] in ("ACTIVE", "OVERDUE") and rm["site_id"] is not None
    ]
    non_mining = [rid for rid in open_rentals if not site_meta[rental_meta[rid]["site_id"]]["is_mining"]]
    rnd.shuffle(non_mining)
    pool = list(open_rentals)
    rnd.shuffle(pool)

    used: set[int] = set()

    def take(source, n):
        out = []
        for rid in source:
            if rid not in used:
                used.add(rid)
                out.append(rid)
                if len(out) == n:
                    break
        return out

    theft = take(non_mining, 1)
    jitter = take(non_mining, 1)
    off_hours = take(non_mining, 1)
    fuel_drain = take(pool, 1)
    idle_heavy = take(pool, 2)

    scenarios: dict = {"idle_heavy_rental_ids": set(idle_heavy)}
    if theft:
        scenarios["theft"] = {"rental_id": theft[0]}
    if jitter:
        scenarios["jitter"] = {"rental_id": jitter[0]}
    if off_hours:
        scenarios["off_hours"] = {"rental_id": off_hours[0]}
    if fuel_drain:
        scenarios["fuel_drain"] = {"rental_id": fuel_drain[0]}
    scenarios["idle_heavy"] = idle_heavy
    return scenarios


_STATIONARY_TYPES = {"Draglines", "Electric Rope Shovels", "Hydraulic Mining Shovels"}


def _build_daily_usage(rnd, rng, rental_meta, eq_meta, type_meta, scenarios):
    usage_logs, usage_index = [], {}
    idle_heavy_ids = scenarios.get("idle_heavy_rental_ids", set())
    log_id = 1

    for rid, rm in rental_meta.items():
        end = rm["actual_return"] if rm["status"] == "RETURNED" else SIM_NOW
        start = rm["start"]
        if end <= start:
            continue

        meta = type_meta[rm["type_name"]]
        forced_idle_heavy = rid in idle_heavy_ids
        equipment_id = rm["equipment_id"]

        day = start
        while day < end:
            weekend_factor = rnd.uniform(0.2, 0.5) if day.weekday() == 6 else 1.0

            if forced_idle_heavy:
                engine_hours = round(rnd.uniform(0.3, 2.0) * weekend_factor, 2)
                idle_hours = round(rnd.uniform(9.0, 11.0) * weekend_factor, 2)
            else:
                normal_idle_ratio = meta["idle_max"] * 0.5
                engine_hours = max(0.0, float(rng.normal(8 * (1 - normal_idle_ratio), 1.0))) * weekend_factor
                idle_hours = max(0.0, float(rng.normal(8 * normal_idle_ratio, 0.8))) * weekend_factor
                engine_hours, idle_hours = round(min(engine_hours, 14), 2), round(min(idle_hours, 10), 2)

            burn_rate = meta["tank"] / 9.0
            idle_burn_rate = burn_rate * 0.15
            fuel_used_l = round(
                engine_hours * burn_rate + idle_hours * idle_burn_rate + rnd.uniform(-3, 3), 1
            )
            fuel_used_l = max(fuel_used_l, 0.0)

            distance_km = 0.0 if rm["type_name"] in _STATIONARY_TYPES else round(engine_hours * rnd.uniform(0.5, 3), 1)

            operator_id = rm["operator_id"]
            if rm["handover_date"] and day >= rm["handover_date"]:
                operator_id = rm["handover_to"]

            site_id = rm["site_id"]
            fault_codes = "E-204 Coolant Temp" if rnd.random() < 0.03 else None

            row = dict(
                id=log_id,
                equipment_id=equipment_id,
                date=day,
                site_id=site_id,
                operator_id=operator_id,
                engine_hours=engine_hours,
                idle_hours=idle_hours,
                fuel_used_l=fuel_used_l,
                distance_km=distance_km,
                latitude=None,
                longitude=None,
                fault_codes=fault_codes,
            )
            log_id += 1
            usage_logs.append(row)
            usage_index[(equipment_id, day)] = row

            meta_state = eq_meta[equipment_id]
            meta_state["cumulative_engine_hours"] += engine_hours
            meta_state["hours_since_service"] += engine_hours
            if (
                not meta_state["overshoot_service"]
                and meta_state["hours_since_service"] >= meta["service_hr"] * rnd.uniform(1.0, 1.1)
            ):
                # Serviced shortly after crossing the interval — resets the
                # clock. Units flagged overshoot_service never get serviced
                # in-sim, so they stay a clear MAINTENANCE_DUE signal today.
                meta_state["hours_since_service"] = rnd.uniform(0, 15)

            day += timedelta(days=1)

    return usage_logs, usage_index


def _finalize_equipment_state(rnd, equipment, eq_meta, rental_meta):
    open_by_equipment: dict[str, dict] = {}
    for rm in rental_meta.values():
        if rm["status"] in ("ACTIVE", "OVERDUE"):
            open_by_equipment[rm["equipment_id"]] = rm

    for eq in equipment:
        equipment_id = eq["equipment_id"]
        rm = open_by_equipment.get(equipment_id)
        if rm:
            eq["status"] = "RENTED" if rm["status"] == "ACTIVE" else rm["status"]
            eq["current_site_id"] = rm["site_id"]
            operator_id = rm["operator_id"]
            if rm["handover_date"] and SIM_NOW >= rm["handover_date"]:
                operator_id = rm["handover_to"]
            eq["current_operator_id"] = operator_id
        else:
            eq["status"] = "MAINTENANCE" if rnd.random() < 0.05 else "AVAILABLE"
            eq["current_site_id"] = None
            eq["current_operator_id"] = None

        state = eq_meta[equipment_id]
        eq["cumulative_engine_hours"] = round(state["cumulative_engine_hours"], 1)
        eq["hours_since_service"] = round(state["hours_since_service"], 1)


# --------------------------------------------------------------------------
# Recent granular window (last 30 days): hourly usage + raw GPS telemetry.
# This is where the theft / GPS-jitter / off-hours / fuel-drain scenarios
# get overlaid on top of otherwise-normal per-day patterns.
# --------------------------------------------------------------------------


def _jitter_point(smeta, rnd, frac_of_radius=0.3):
    dist_m = rnd.uniform(0, smeta["radius_m"] * frac_of_radius)
    bearing = radians(rnd.uniform(0, 360))
    dlat = dist_m * cos(bearing) * DEG_PER_METER_LAT
    dlon = dist_m * sin(bearing) * _deg_per_meter_lon(smeta["lat"])
    return round(smeta["lat"] + dlat, 6), round(smeta["lon"] + dlon, 6)


def _offset_point(smeta, rnd, dist_m, bearing_deg=None):
    bearing = radians(bearing_deg if bearing_deg is not None else rnd.uniform(0, 360))
    dlat = dist_m * cos(bearing) * DEG_PER_METER_LAT
    dlon = dist_m * sin(bearing) * _deg_per_meter_lon(smeta["lat"])
    return round(smeta["lat"] + dlat, 6), round(smeta["lon"] + dlon, 6)


def _build_recent_granular(rnd, rng, rental_meta, usage_index, type_meta, site_meta, scenarios):
    telemetry_raw: list[dict] = []
    usage_logs_hourly: list[dict] = []
    counters = {"tid": 1, "hid": 1}
    fuel_state: dict[str, float] = {}

    def window_for(rid):
        rm = rental_meta[rid]
        lo = max(rm["start"], RECENT_START)
        hi = min(rm["actual_return"] or SIM_NOW, SIM_NOW) - timedelta(days=1)
        return lo, hi

    scenario_day: dict[tuple, str] = {}
    for key in ("theft", "jitter", "off_hours", "fuel_drain"):
        if key in scenarios:
            rid = scenarios[key]["rental_id"]
            lo, hi = window_for(rid)
            span = max((hi - lo).days, 0)
            pick = lo + timedelta(days=rnd.randint(0, span)) if span > 0 else lo
            scenarios[key]["day"] = pick
            scenario_day[(rid, pick)] = key

    def add_telemetry(equipment_id, ts, lat, lon, speed, fuel_pct, engine_on):
        telemetry_raw.append(
            dict(
                id=counters["tid"], equipment_id=equipment_id, timestamp=ts,
                latitude=lat, longitude=lon, speed_kmh=round(speed, 1),
                fuel_level_pct=round(max(min(fuel_pct, 100), 0), 1), engine_on=engine_on,
            )
        )
        counters["tid"] += 1

    def _normal_speed(max_speed):
        # Keep normal on-site maneuvering speed comfortably below the
        # SPEED_PROFILE_ANOMALY threshold (max_speed * 1.15) even for slow
        # mining shovels/draglines that barely self-propel at all.
        cap = max(1.5, min(8.0, max_speed * 0.6))
        return rnd.uniform(0.5, cap)

    def emit_normal_day(equipment_id, day, smeta, engine_slots, idle_slots, row, tank, max_speed):
        active = engine_slots | idle_slots
        per_ping_pct = (float(row["fuel_used_l"]) / max(tank, 1) * 100) / 12
        for h in range(0, 24, 2):
            fuel_state[equipment_id] -= per_ping_pct
            if fuel_state[equipment_id] < 15:
                fuel_state[equipment_id] = rnd.uniform(85, 100)
            lat, lon = _jitter_point(smeta, rnd)
            speed = _normal_speed(max_speed) if h in engine_slots else 0.0
            add_telemetry(
                equipment_id, datetime.combine(day, time(h, 0), tzinfo=timezone.utc),
                lat, lon, speed, fuel_state[equipment_id], h in active,
            )

    def emit_theft_day(equipment_id, day, smeta, engine_slots, idle_slots, row, tank, max_speed):
        active = engine_slots | idle_slots
        close_hour = smeta["h_end"].hour if smeta["h_end"].hour < 23 else 20
        for h in range(6, close_hour, 2):
            fuel_state[equipment_id] -= 0.5
            lat, lon = _jitter_point(smeta, rnd)
            speed = _normal_speed(max_speed) if h in engine_slots else 0.0
            add_telemetry(
                equipment_id, datetime.combine(day, time(h, 0), tzinfo=timezone.utc),
                lat, lon, speed, fuel_state[equipment_id], h in active,
            )
        base = datetime.combine(day, time(close_hour + 1, 0), tzinfo=timezone.utc)
        departure = [
            (0, smeta["radius_m"] * 0.9, 5, True),
            (25, smeta["radius_m"] * 1.3, 40, True),
            (55, smeta["radius_m"] * 3.0, 65, True),
            (100, smeta["radius_m"] * 6.0, 75, True),
        ]
        bearing = rnd.uniform(0, 360)
        for minutes, dist_m, speed, engine_on in departure:
            lat, lon = _offset_point(smeta, rnd, dist_m, bearing)
            fuel_state[equipment_id] -= 1.0
            add_telemetry(
                equipment_id, base + timedelta(minutes=minutes), lat, lon, speed,
                fuel_state[equipment_id], engine_on,
            )

    def emit_jitter_day(equipment_id, day, smeta, engine_slots, idle_slots, row, tank, max_speed):
        emit_normal_day(equipment_id, day, smeta, engine_slots, idle_slots, row, tank, max_speed)
        jitter_hour = 11
        lat, lon = _offset_point(smeta, rnd, smeta["radius_m"] * 1.05)
        add_telemetry(
            equipment_id, datetime.combine(day, time(jitter_hour, 30), tzinfo=timezone.utc),
            lat, lon, _normal_speed(max_speed), fuel_state[equipment_id], True,
        )

    def emit_off_hours_day(equipment_id, day, smeta, engine_slots, idle_slots, row, tank, max_speed):
        emit_normal_day(equipment_id, day, smeta, engine_slots, idle_slots, row, tank, max_speed)
        close_hour = smeta["h_end"].hour if smeta["h_end"].hour < 23 else 21
        after_hour = min(close_hour + 2, 23)
        lat, lon = _jitter_point(smeta, rnd, frac_of_radius=0.4)
        fuel_state[equipment_id] -= 1.5
        add_telemetry(
            equipment_id, datetime.combine(day, time(after_hour, 0), tzinfo=timezone.utc),
            lat, lon, _normal_speed(max_speed), fuel_state[equipment_id], True,
        )

    def emit_fuel_drain_day(equipment_id, day, smeta, engine_slots, idle_slots, row, tank, max_speed):
        emit_normal_day(equipment_id, day, smeta, engine_slots, idle_slots, row, tank, max_speed)
        close_hour = smeta["h_end"].hour if smeta["h_end"].hour < 23 else 20
        lat, lon = _jitter_point(smeta, rnd, frac_of_radius=0.1)
        evening_ts = datetime.combine(day, time(close_hour + 1, 0), tzinfo=timezone.utc)
        add_telemetry(equipment_id, evening_ts, lat, lon, 0.0, fuel_state[equipment_id], False)
        fuel_state[equipment_id] -= rnd.uniform(28, 38)
        add_telemetry(equipment_id, evening_ts + timedelta(hours=4), lat, lon, 0.0, fuel_state[equipment_id], False)
        row["fuel_used_l"] = round(float(row["fuel_used_l"]) + 30, 1)

    by_equipment: dict[str, list[int]] = {}
    for rid, rm in rental_meta.items():
        by_equipment.setdefault(rm["equipment_id"], []).append(rid)

    for equipment_id, rids in by_equipment.items():
        fuel_state[equipment_id] = rnd.uniform(60, 95)
        for day_offset in range(RECENT_WINDOW_DAYS):
            day = RECENT_START + timedelta(days=day_offset)
            if day >= SIM_NOW:
                break

            rid_today = next(
                (
                    rid for rid in rids
                    if rental_meta[rid]["start"] <= day < (rental_meta[rid]["actual_return"] or SIM_NOW)
                ),
                None,
            )
            row = usage_index.get((equipment_id, day))
            if rid_today is None or row is None or row["site_id"] is None:
                continue

            rm = rental_meta[rid_today]
            site_id = row["site_id"]
            smeta = site_meta[site_id]
            tank = type_meta[rm["type_name"]]["tank"]
            max_speed = type_meta[rm["type_name"]]["max_speed"]

            # Round inward to whole hours so an hour-slot ping (placed at
            # HH:00) never lands before/after a non-whole-hour boundary
            # like 06:30-18:30 — that would falsely read as off-hours.
            work_start = smeta["h_start"].hour + (1 if smeta["h_start"].minute else 0)
            work_end = smeta["h_end"].hour + (1 if smeta["h_end"].minute else 0)
            if work_end <= work_start:
                work_end = 23 if work_start < 23 else work_start + 1
            work_hours = list(range(work_start, work_end))

            engine_hours, idle_hours = float(row["engine_hours"]), float(row["idle_hours"])
            n_engine = min(len(work_hours), max(1, round(engine_hours)) if engine_hours > 0.05 else 0)
            n_idle = min(len(work_hours) - n_engine, max(1, round(idle_hours)) if idle_hours > 0.05 else 0)
            shuffled = work_hours[:]
            rnd.shuffle(shuffled)
            engine_slots = sorted(shuffled[:n_engine])
            idle_slots = sorted(shuffled[n_engine:n_engine + n_idle])

            remaining_e, remaining_i = engine_hours, idle_hours
            for idx, h in enumerate(engine_slots):
                amt = 1.0 if idx < len(engine_slots) - 1 else max(round(remaining_e - (len(engine_slots) - 1), 3), 0)
                remaining_e -= amt
                denom = engine_hours + idle_hours * 0.15 + 1e-6
                usage_logs_hourly.append(
                    dict(
                        id=counters["hid"], equipment_id=equipment_id,
                        hour_timestamp=datetime.combine(day, time(h, 0), tzinfo=timezone.utc),
                        engine_hours=round(min(amt, 1.0), 3), idle_hours=0.0,
                        fuel_used_l=round(float(row["fuel_used_l"]) * (amt / denom), 2),
                        fault_codes=row["fault_codes"] if idx == 0 else None,
                    )
                )
                counters["hid"] += 1
            for idx, h in enumerate(idle_slots):
                amt = 1.0 if idx < len(idle_slots) - 1 else max(round(remaining_i - (len(idle_slots) - 1), 3), 0)
                remaining_i -= amt
                denom = engine_hours + idle_hours * 0.15 + 1e-6
                usage_logs_hourly.append(
                    dict(
                        id=counters["hid"], equipment_id=equipment_id,
                        hour_timestamp=datetime.combine(day, time(h, 0), tzinfo=timezone.utc),
                        engine_hours=0.0, idle_hours=round(min(amt, 1.0), 3),
                        fuel_used_l=round(float(row["fuel_used_l"]) * 0.15 * (amt / denom), 2),
                        fault_codes=None,
                    )
                )
                counters["hid"] += 1

            engine_set, idle_set = set(engine_slots), set(idle_slots)
            scenario_key = scenario_day.get((rid_today, day))
            if scenario_key == "theft":
                emit_theft_day(equipment_id, day, smeta, engine_set, idle_set, row, tank, max_speed)
            elif scenario_key == "jitter":
                emit_jitter_day(equipment_id, day, smeta, engine_set, idle_set, row, tank, max_speed)
            elif scenario_key == "off_hours":
                emit_off_hours_day(equipment_id, day, smeta, engine_set, idle_set, row, tank, max_speed)
            elif scenario_key == "fuel_drain":
                emit_fuel_drain_day(equipment_id, day, smeta, engine_set, idle_set, row, tank, max_speed)
            else:
                emit_normal_day(equipment_id, day, smeta, engine_set, idle_set, row, tank, max_speed)

    return usage_logs_hourly, telemetry_raw


if __name__ == "__main__":
    data = build_dataset()
    for table, rows in data.items():
        if table.startswith("_"):
            continue
        print(f"{table}: {len(rows)} rows")
    print("scenarios:", {k: v for k, v in data["_scenarios"].items() if k != "idle_heavy_rental_ids"})
