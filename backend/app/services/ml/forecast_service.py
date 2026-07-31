"""Demand forecasting: a moving-average / seasonal-naive baseline, run
per (site, equipment_type) pair — never one fleet-wide model, since duty
cycles and demand patterns differ hugely across categories and sites.
"""

import statistics
from collections import defaultdict
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import DemandForecast, Equipment, Rental

DEFAULT_HORIZON_DAYS = 30
MODEL_VERSION = "baseline-moving-avg-v1"


def _last_n_months(today: date, n: int) -> list[tuple[int, int]]:
    months = []
    y, m = today.year, today.month
    for _ in range(n):
        months.append((y, m))
        m -= 1
        if m == 0:
            m, y = 12, y - 1
    months.reverse()
    return months


def predict_demand(db: Session, horizon_days: int = DEFAULT_HORIZON_DAYS, today: date | None = None) -> dict:
    # === MODEL SEAM: swap this moving-average/seasonal-naive baseline for
    # statsmodels/Prophet or a regressor trained on site + season + past
    # utilization features. predict_demand()'s signature and the
    # DemandForecast row shape it writes are the contract the API/UI
    # already depend on — a real model drops in here with no other changes.
    today = today or date.today()

    rows = db.execute(
        select(Rental.site_id, Equipment.equipment_type_id, Rental.rental_start_date)
        .join(Equipment, Equipment.equipment_id == Rental.equipment_id)
        .where(Rental.site_id.is_not(None))
    ).all()

    by_pair: dict[tuple[str, int], list[date]] = defaultdict(list)
    for site_id, type_id, start in rows:
        by_pair[(site_id, type_id)].append(start)

    months = _last_n_months(today, 13)  # oldest..newest, last one is the current (partial) month
    created = 0

    for (site_id, type_id), dates_list in by_pair.items():
        monthly_counts: dict[tuple[int, int], int] = defaultdict(int)
        for d in dates_list:
            monthly_counts[(d.year, d.month)] += 1
        history = [monthly_counts.get(ym, 0) for ym in months[:-1]]  # exclude current partial month
        if sum(history) == 0:
            continue

        recent3 = history[-3:]
        prior3 = history[-6:-3] if len(history) >= 6 else recent3
        recent_avg = statistics.mean(recent3)
        prior_avg = statistics.mean(prior3) if prior3 else recent_avg

        trend_factor = 1.0
        if prior_avg > 0:
            trend_factor = max(0.5, min(1.8, recent_avg / prior_avg))
        elif recent_avg > 0:
            trend_factor = 1.2

        predicted_units = round(recent_avg * trend_factor * (horizon_days / 30.0), 2)

        nonzero_months = sum(1 for v in history if v > 0)
        stdev = statistics.pstdev(history) if len(history) > 1 else 0.0
        stability = 1 - min(stdev / (recent_avg + 1e-6), 1.0)
        confidence = round(max(0.35, min(0.92, 0.4 + 0.3 * (nonzero_months / len(history)) + 0.3 * stability)), 3)

        db.add(
            DemandForecast(
                site_id=site_id, equipment_type_id=type_id, forecast_date=today,
                horizon_days=horizon_days, predicted_units=predicted_units,
                confidence=confidence, basis_days=len(history) * 30,
                model_version=MODEL_VERSION,
            )
        )
        created += 1

    db.commit()
    return {"forecasts_created": created}
