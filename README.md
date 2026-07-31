# Smart Asset Rental Tracking & Intelligence Platform

> **Independent hackathon project — not affiliated with, endorsed by, or sponsored by
> Caterpillar Inc.** "Cat"-class equipment names/specs are used for realism only.

A rental console for heavy construction/mining equipment (Caterpillar-class assets)
that tracks live status, logs usage, catches theft/misuse in near-real-time, forecasts
demand, and layers a dollar-quantified decision-support system on top — so a manager
gets a ranked action list instead of a chart to interpret alone.

## Contents

- [Architecture](#architecture)
- [Data model](#data-model)
- [Running it](#running-it)
- [The field-operator companion app](#the-field-operator-companion-app)
- [Demo credentials](#demo-credentials)
- [What's simulated vs. real](#whats-simulated-vs-real)
- [The seven features / seven success metrics](#the-seven-features--success-metrics)
- [ML & DSS — the model-swap points](#ml--dss--the-model-swap-points)
- [Design decisions worth knowing about](#design-decisions-worth-knowing-about)

## Architecture

```
/backend                Python 3.12, FastAPI, SQLAlchemy 2.x, Alembic, PostgreSQL
  /app
    main.py             FastAPI app + router registration
    db.py, config.py    engine/session, settings (.env)
    security.py, deps.py  password hashing, JWT, role-guard dependencies
    models/             SQLAlchemy models (14 tables)
    schemas/             Pydantic response/request schemas
    routers/             one module per feature area (see API surface below)
    services/
      rental_service.py    checkout / checkin / handover / overdue transitions
      cost_service.py       idle-cost + utilization math (shared by reports & DSS)
      alert_service.py      alert create-with-dedup / resolve / ack
      geofence_service.py    theft/off-hours/fuel-drain/speed-profile rule engine
      ml/
        forecast_service.py  demand forecasting baseline    (MODEL SEAM)
        anomaly_service.py   rule + statistical anomaly baseline (MODEL SEAM)
        dss_service.py       dollar-quantified DSS scoring
  /seed
    reference_data.py    the 19-category CAT equipment taxonomy + 10 sites
    generate.py          deterministic synthetic-data generator (pure, no DB import)
    load.py              truncates + bulk-loads into Postgres, prints a summary

/frontend               React 19 + Vite + TypeScript, Tailwind v4, Recharts, Leaflet
  /src
    api/                 axios client, typed API hooks (TanStack Query)
    context/AuthContext.tsx
    components/          Layout (role-based nav), DrillDownPanel, KpiCard, Badges
    pages/
      LoginPage.tsx
      manager/           Dashboard, AssetSummary, EquipmentDetail, Usage,
                          ForecastAnomalies, Dss, Alerts
      operator/          OperatorDashboard, CheckInOut

/operator-app            A second, standalone field-operator PWA-style tool — a fork
                          of an external reference project (github.com/lakshug23/
                          quantum_crew_cat), rewired to read/write the same backend
                          instead of localStorage/mock data. See its own section below.

docker-compose.yml       postgres + backend + frontend (see caveat below)
```

Every read the frontend does is a live query against Postgres through FastAPI — there
is no mocked chart data anywhere. Auto-generated interactive API docs are at
`/docs` once the backend is running.

### Why role-based auth, when many hackathon builds skip it

The brief's operator flow ("their assigned assets, not the full fleet") and manager
flow (fleet-wide) are different information architectures, not the same dashboard
with something hidden — so a real login + JWT + route-tree split was worth the time
here, unlike auth-for-its-own-sake.

## Data model

14 tables. The two that need a word of explanation:

- **`equipment_types`** — the taxonomy the brief lists (19 categories, not 18 despite
  the brief's own count — Articulated Trucks, Asphalt Pavers, Backhoe Loaders,
  Compactors, Dozers, Draglines, Drills, Electric Rope Shovels, Excavators, Hydraulic
  Mining Shovels, Motor Graders, Off-Highway Trucks, Pipelayers, Road Reclaimers, Skid
  Steer & Compact Track Loaders, Track Loaders, Underground Hard Rock, Wheel Loaders,
  Wheel Tractor-Scrapers). Each row carries its own idle-ratio threshold, fuel tank,
  hourly rate, service interval, and **max plausible self-propelled speed** — the last
  one is what lets `SPEED_PROFILE_ANOMALY` tell "an excavator crawling at 15 km/h" apart
  from "a truck cruising a highway at 50 km/h" instead of using one fleet-wide limit.
  A few of these (Draglines, Electric Rope Shovels, Hydraulic Mining Shovels) aren't
  common in Caterpillar's *current* catalog in the same volume as the earthmoving line
  — they're included because the brief's taxonomy explicitly lists them; treat their
  specs as representative-of-class rather than a specific current SKU.
- **`alerts`** is the single table for *everything* — real-time rule triggers
  (geofence breach, off-hours movement, fuel drain, speed profile) and batch
  statistical/rule anomalies (idle-ratio outliers, unassigned operator/site,
  maintenance-due, cost overrun, overdue) land in the same table with a typed
  `alert_type` + `severity`, exactly as the brief's architecture section specifies —
  there's no separate "anomalies" table to keep in sync.

Full column list is in `backend/app/models/`; the migration history is in
`backend/alembic/versions/`.

Rentals use unambiguous date fields (`rental_start_date` / `expected_return_date` /
`actual_return_date`) — the QR "CHECKOUT" event corresponds to `rental_start_date`
and "CHECKIN" to `actual_return_date`, kept in sync by `rental_service.py` rather than
by naming convention.

## Running it

### Option A — Docker

```bash
docker compose up --build
```

This brings up Postgres, runs the Alembic migration, reseeds the database, and starts
both the API (`:8000`) and the frontend (`:5173`).

> **Caveat:** Docker wasn't available in the sandbox this was built in, so the
> `docker-compose.yml`/Dockerfiles above are written to spec but not run end-to-end.
> Everything **was** run and verified locally (Option B) — that's the path to trust
> if something in the Docker path needs a tweak.

### Option B — local (verified)

Prerequisites: Python 3.12+, Node 20+, a running PostgreSQL instance.

```bash
# 1. Database
createdb rental_tracker         # or: create a role+db matching backend/.env

# 2. Backend
cd backend
python -m venv .venv && .venv/Scripts/activate   # (or source .venv/bin/activate on macOS/Linux)
pip install -r requirements.txt
cp .env.example .env            # edit DATABASE_URL if needed
alembic upgrade head
python -m seed.load             # generates + loads the synthetic dataset, prints a summary
uvicorn app.main:app --reload --port 8000

# 3. Frontend (new terminal)
cd frontend
npm install
cp .env.example .env
npm run dev                     # http://localhost:5173
```

Once both are up, log in and, as a manager, click **Fleet Overview → any KPI**, or
just hit the **ML recompute** step so the anomaly/forecast/DSS panels have fresh data:

```bash
TOKEN=$(curl -s -X POST localhost:8000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"manager1","password":"manager123"}' | python -c "import sys,json;print(json.load(sys.stdin)['access_token'])")
curl -X POST localhost:8000/api/ml/recompute -H "Authorization: Bearer $TOKEN"
```

`seed/load.py` is a full reseed (truncate + regenerate) — safe to rerun any time; the
generator is seeded (`SEED = 42`) so the dataset (including which units get the
injected theft/jitter/fuel-drain/idle-heavy scenarios) is identical every run.

## The field-operator companion app

`/operator-app` is a second frontend — a mobile-friendly, camera-QR-first tool for
operators in the field, separate from the manager console's `/operator/*` pages. It
started as a clone of [quantum_crew_cat](https://github.com/lakshug23/quantum_crew_cat)
(an operator-facing check-in/out mockup built on local mock data + `html5-qrcode`) and
was rewired end-to-end to read and write the **same backend and Postgres database** as
the rest of this project, rather than its own localStorage. Concretely:

- **Real login** — the original app just let you click your name from a roster; login
  is now a real operator-ID + password form against `POST /api/auth/login`, rejecting
  manager credentials (this app is operator-only).
- **"Instant Hackathon Demo Triggers" removed** — the one-click "simulate a scan"
  shortcut buttons are gone; every scan now goes through the real QR camera (or the
  QR-directory / manual-entry fallbacks), matching what the equipment actually is.
- **Waitlist + reallocation, for real** — if an operator scans equipment that's already
  checked out, they join a real waiting queue (`waiting_list_entries` table) instead of
  a mocked one. The Anomaly Monitor's existing "Run Full Fleet Scan" and "Reallocate
  Now" buttons now call the real backend: a scan triggers `POST /api/ml/recompute`
  (the same anomaly/DSS pipeline the manager console uses) plus a lighter
  `POST /api/usage/live-check` for instant single-reading rules (zero productive
  hours, high idle ratio, abnormal fuel burn); confirming a reallocation calls
  `POST /api/alerts/{id}/reallocate`, which atomically checks the current operator's
  rental **in**, checks the next-queued operator's rental **out** at the same site, and
  logs a `reallocation_records` row — a real, auditable custody transfer, not a
  client-side object swap.
- **Bidirectional sync, verified** — because both frontends hit the same FastAPI
  backend, a check-out/check-in/reallocation done here shows up in the manager
  dashboard's KPIs and Asset Summary (confirmed directly: checking a unit in "damaged"
  from this app flips its status to `MAINTENANCE` and the manager dashboard's
  idle/maintenance count immediately reflects it), and vice versa — an equipment's
  status set from the manager side is exactly what this app sees on its next poll
  (a 15-second interval, since there's no websocket layer here).

Two small backend additions exist specifically because this app's UX (built assuming
full-roster visibility) doesn't fit the brief's operator-scoped model used elsewhere:
`GET /api/equipment/roster` and `GET /api/operators/directory` are deliberately
any-authenticated-user endpoints (unlike the manager-only `GET /api/equipment`) so an
operator can look up *any* unit by ID/QR code, not just their own — that's a genuine,
intentional widening of what operators can read, scoped narrowly to this tool's needs.

Run it alongside the other two (`docker compose` doesn't build this one yet — run it
manually):

```bash
cd operator-app
npm install
cp .env.example .env
npm run dev            # http://localhost:5174
```

Demo credentials are the same operator accounts as the main app (see below).

## Demo credentials

| Role | Username | Password |
|---|---|---|
| Manager | `manager1`, `manager2`, or `manager3` | `manager123` |
| Operator | `op101` … `op140` | `operator123` |

## What's simulated vs. real

- **Real, live, queried from Postgres on every page load:** every chart, table, KPI,
  map marker, alert, forecast, and DSS number in the UI.
- **Simulated (by design, per the brief):** the GPS/engine/fuel telemetry feed itself
  — there's no physical hardware, so `seed/generate.py` produces 15 months of history
  (~45k daily usage rows, ~2,000 rentals) plus a granular last-30-days window
  (~25k hourly usage rows, ~41k raw GPS pings) with five scenarios deliberately
  baked in so the detection logic has something real to catch:
  - a **theft path**: exit-without-checkout, off-hours, sustained >10 min outside the
    geofence, speed profile inconsistent with a self-propelled unit
  - a **GPS-jitter false positive**: one single ping just outside the boundary,
    immediately back inside — must **not** raise a theft alert (this is the brief's
    own false-positive control, see below)
  - an **off-hours-movement** case that stays *inside* the geofence (not theft, just
    suspicious after-hours activity)
  - a **fuel-drain-while-stationary** event (parked, engine off, tank drops sharply)
  - two **idle-heavy** rentals (~10% utilization) for the Return-Early DSS panel
  - ~23 units pushed past their service interval for `MAINTENANCE_DUE`
  - ~5% of open rentals missing a site, ~10-15% missing an operator
  - 10 sites tagged `growing` / `winding_down` / `stable`, with earthmoving →
    compaction/grading → finishing phase sequencing per construction site, so the
    forecast has a real seasonal/site signal to recover (see the verification below).
- **QR/RFID scanning** is simulated per the brief's own suggested fallback: a
  searchable dropdown of equipment codes on the Check-In/Check-Out page stands in for
  a camera scan, with manual code entry as an alternative.

## The seven features / success metrics

The brief's §9 success metrics, each independently verified against the running
system (not just asserted):

| Metric | Result |
|---|---|
| Theft alert fires on exit-without-checkout past the dwell threshold | ✅ `GEOFENCE_BREACH` raised on the seeded theft unit, with the full GPS breadcrumb trail in `evidence` |
| …and does **not** fire on a momentary GPS-jitter ping | ✅ the seeded jitter unit produced **zero** alerts — dwell threshold correctly absorbs single-ping noise |
| Idle-cost recommendation ranks the highest-idle-cost asset first, dollar figure traceable to engine/idle-hour data | ✅ Return-Early DSS panel ranked the two seeded idle-heavy units (₹453k, ₹245k) #1/#2, each reasoning block cites the exact engine/idle hours and days logged behind the number |
| Forecast direction is directionally consistent with the simulated seasonal/site pattern | ✅ compared a `growing` site (S001) against a `winding_down` site (S007): predicted demand for earthmoving-phase equipment types (Excavators, Dozers, Backhoe Loaders, …) is markedly higher at S001 across the board (e.g. Excavators 5.4 vs 0.5 predicted units) |
| Every alert opens to specific underlying evidence, not repeated text | ✅ every alert carries an `evidence` JSON blob (telemetry IDs, before/after readings, thresholds crossed); the Alerts page's evidence modal and every chart's `DrillDownPanel` render the real backing rows |
| Full checkout → usage → checkin cycle produces correct `rental_days` | ✅ exercised via the API: checkout computed `rental_days` from the requested return date, checkin computed `actual_cost` from the real elapsed days |

All seven feature areas from the brief are implemented as distinct, navigable pages
(manager: Fleet Overview, Asset Summary + Equipment Detail, Usage & Utilization,
Forecast & Anomalies, Decision Support, Alerts; operator: My Equipment, Check-In/Out).

## ML & DSS — the model-swap points

Per the brief, **explainability over deep learning** — everything is a deterministic
statistical/rule baseline today, structured so a trained model can drop in later
without touching the API or the UI:

- **`forecast_service.predict_demand`** — moving average of the last 3 months with a
  trend factor against the prior quarter, run **per (site, equipment_type) pair**
  (never one fleet-wide model, since a Dragline's demand curve isn't a Skid Steer's).
  The `# === MODEL SEAM ===` comment marks where a `statsmodels`/Prophet/regressor
  would go — the function signature and the `demand_forecasts` row shape it writes
  are the contract the API already depends on.
- **`anomaly_service`** — rule-based flags (unassigned operator/site, maintenance-due,
  cost overrun, overdue) layered with a **z-score check on idle-to-engine ratio
  computed within each equipment_type category** (not globally), and a simple
  sudden-jump-vs-gradual-rise heuristic to tell misuse apart from mechanical
  degradation. Comment marks where `IsolationForest`/`RandomForest` over the same
  feature vector (recent idle ratio, trend, fault-code frequency) would slot in.
- **`dss_service`** — pure dollar math, not a model-swap candidate by design: idle
  cost accumulated since checkout vs. an estimated re-rental overhead, and predicted
  target-site revenue minus transport + downtime cost. Both scorers only surface a
  recommendation when the number is **clearly positive** and — for reallocation —
  each physical unit is greedily assigned to its single highest-value move so the
  same truck never gets recommended to three different sites at once.

`POST /api/ml/recompute` (manager-only) reruns the overdue check, the geofence scan,
both anomaly passes, the forecast, and the DSS scorer in sequence.

## Design decisions worth knowing about

- **Currency is INR (₹)** — the dataset's sites are in India and the brief's own DSS
  example uses `₹X`.
- **Hourly→daily cost conversion** assumes 10 billable hours/day (`daily_rate =
  hourly_rate × 10`) as a simplifying baseline for `planned_cost`/`actual_cost`.
- **`hours_since_service` resets** periodically in the generator (simulating routine
  servicing) *except* for the ~11% of units deliberately left overshooting, so
  `MAINTENANCE_DUE` is a selective signal rather than firing on the entire fleet.
- **Hourly usage/raw telemetry is retained for a rolling 30-day window**, not the
  full 15-month history — daily rollups (`usage_logs`) cover the full history for
  long-range charts/forecasting; this mirrors how real telematics platforms
  (Caterpillar's own Product Link → VisionLink pipeline is the closest real analog)
  typically don't keep raw per-ping data forever.
- **A piece of equipment currently mid-rental keeps its rental open** — the generator
  will not schedule a second rental for a unit that's still checked out, which is
  what makes "currently RENTED/OVERDUE" and "currently AVAILABLE" mutually exclusive
  and correct in the seeded data.
