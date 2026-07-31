"""Truncates all app tables and bulk-inserts a freshly generated dataset.
Safe to rerun any time — this is a full reseed, not an incremental load.
"""

import sys
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parents[1]))

from sqlalchemy import text  # noqa: E402

from app.db import SessionLocal, engine  # noqa: E402
from app.models import (  # noqa: E402
    Alert, CheckinEvent, DemandForecast, DssRecommendation, Equipment,
    EquipmentType, Operator, Rental, RentalHandover, Site, TelemetryRaw,
    UsageLogDaily, UsageLogHourly, User,
)
from seed.generate import build_dataset  # noqa: E402

# Order matters: children before parents for TRUNCATE ... RESTART IDENTITY
# (using CASCADE anyway, but this keeps intent obvious), and parents before
# children for INSERT.
TABLES_FOR_TRUNCATE = [
    DssRecommendation, DemandForecast, Alert, TelemetryRaw, UsageLogHourly,
    UsageLogDaily, RentalHandover, CheckinEvent, Rental, User, Equipment,
    Operator, EquipmentType, Site,
]

INSERT_ORDER = [
    ("equipment_types", EquipmentType),
    ("sites", Site),
    ("operators", Operator),
    ("users", User),
    ("equipment", Equipment),
    ("rentals", Rental),
    ("rental_handovers", RentalHandover),
    ("checkin_events", CheckinEvent),
    ("usage_logs", UsageLogDaily),
    ("usage_logs_hourly", UsageLogHourly),
    ("telemetry_raw", TelemetryRaw),
]

# (table, pk column) for every table with a SERIAL pk that gets loaded with
# explicit id values above — bulk_insert_mappings writes those ids directly
# without advancing the underlying sequence, so the next ORM-generated
# insert (e.g. a live checkout) would collide with an already-used id
# unless the sequence is resynced after loading.
SEQUENCES_TO_RESYNC = [
    ("equipment_types", "id"),
    ("users", "id"),
    ("rentals", "rental_id"),
    ("rental_handovers", "id"),
    ("checkin_events", "id"),
    ("usage_logs", "id"),
    ("usage_logs_hourly", "id"),
    ("telemetry_raw", "id"),
]


def reseed(seed: int | None = None) -> None:
    data = build_dataset() if seed is None else build_dataset(seed)

    with engine.begin() as conn:
        table_names = ", ".join(m.__table__.name for m in TABLES_FOR_TRUNCATE)
        conn.execute(text(f"TRUNCATE TABLE {table_names} RESTART IDENTITY CASCADE"))

    db = SessionLocal()
    try:
        for key, model in INSERT_ORDER:
            rows = data[key]
            if rows:
                db.bulk_insert_mappings(model, rows)
            db.commit()
            print(f"loaded {key}: {len(rows)} rows")
    finally:
        db.close()

    with engine.begin() as conn:
        for table, column in SEQUENCES_TO_RESYNC:
            conn.execute(
                text(
                    f"SELECT setval(pg_get_serial_sequence('{table}', '{column}'), "
                    f"COALESCE((SELECT MAX({column}) FROM {table}), 1))"
                )
            )

    _print_scenario_summary(data)


def _print_scenario_summary(data: dict) -> None:
    scenarios = data["_scenarios"]
    print("\n--- injected scenarios (for demo / success-metric checks) ---")
    rentals_by_id = {r["rental_id"]: r for r in data["rentals"]}
    for key in ("theft", "jitter", "off_hours", "fuel_drain"):
        if key in scenarios:
            rid = scenarios[key]["rental_id"]
            r = rentals_by_id[rid]
            print(f"  {key:12s} rental #{rid} equipment={r['equipment_id']} day={scenarios[key]['day']}")
    for rid in scenarios.get("idle_heavy", []):
        r = rentals_by_id[rid]
        print(f"  idle_heavy   rental #{rid} equipment={r['equipment_id']}")

    from collections import Counter

    print("\n--- equipment status distribution ---")
    print(dict(Counter(e["status"] for e in data["equipment"])))
    print("\n--- rental status distribution ---")
    print(dict(Counter(r["status"] for r in data["rentals"])))
    unassigned_operator = sum(
        1 for r in data["rentals"] if r["operator_id"] is None and r["status"] in ("ACTIVE", "OVERDUE")
    )
    unassigned_site = sum(
        1 for r in data["rentals"] if r["site_id"] is None and r["status"] in ("ACTIVE", "OVERDUE")
    )
    print(f"\nopen rentals with unassigned operator: {unassigned_operator}")
    print(f"open rentals with unassigned site: {unassigned_site}")


if __name__ == "__main__":
    reseed()
