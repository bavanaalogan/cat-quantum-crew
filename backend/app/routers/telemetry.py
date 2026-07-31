from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import TelemetryRaw
from app.schemas.usage import TelemetryIngestRequest, TelemetryOut

router = APIRouter(prefix="/api/telemetry", tags=["telemetry"])


@router.get("", response_model=list[TelemetryOut])
def list_telemetry(
    equipment_id: str,
    since: datetime | None = None,
    until: datetime | None = None,
    limit: int = 500,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
) -> list[TelemetryRaw]:
    query = select(TelemetryRaw).where(TelemetryRaw.equipment_id == equipment_id)
    if since:
        query = query.where(TelemetryRaw.timestamp >= since)
    if until:
        query = query.where(TelemetryRaw.timestamp <= until)
    query = query.order_by(TelemetryRaw.timestamp.desc()).limit(min(limit, 2000))
    rows = list(db.scalars(query))
    rows.reverse()
    return rows


@router.post("", status_code=201)
def ingest_telemetry(payload: TelemetryIngestRequest, db: Session = Depends(get_db), _=Depends(get_current_user)) -> dict:
    row = TelemetryRaw(
        equipment_id=payload.equipment_id, timestamp=payload.timestamp or datetime.now(timezone.utc),
        latitude=payload.latitude, longitude=payload.longitude, speed_kmh=payload.speed_kmh,
        fuel_level_pct=payload.fuel_level_pct, engine_on=payload.engine_on,
    )
    db.add(row)
    db.commit()
    return {"id": row.id}


@router.post("/batch", status_code=201)
def ingest_telemetry_batch(
    payload: list[TelemetryIngestRequest], db: Session = Depends(get_db), _=Depends(get_current_user)
) -> dict:
    rows = [
        TelemetryRaw(
            equipment_id=p.equipment_id, timestamp=p.timestamp or datetime.now(timezone.utc),
            latitude=p.latitude, longitude=p.longitude, speed_kmh=p.speed_kmh,
            fuel_level_pct=p.fuel_level_pct, engine_on=p.engine_on,
        )
        for p in payload
    ]
    db.add_all(rows)
    db.commit()
    return {"ingested": len(rows)}
