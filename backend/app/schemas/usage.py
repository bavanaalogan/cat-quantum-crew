from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class UsageLogDailyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    equipment_id: str
    date: date
    site_id: str | None
    operator_id: str | None
    engine_hours: float
    idle_hours: float
    fuel_used_l: float
    distance_km: float
    latitude: float | None
    longitude: float | None
    fault_codes: str | None


class TelemetryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    equipment_id: str
    timestamp: datetime
    latitude: float
    longitude: float
    speed_kmh: float
    fuel_level_pct: float
    engine_on: bool


class TelemetryIngestRequest(BaseModel):
    equipment_id: str
    timestamp: datetime | None = None
    latitude: float
    longitude: float
    speed_kmh: float = 0
    fuel_level_pct: float
    engine_on: bool = False


class UsageHourlyIngestRequest(BaseModel):
    equipment_id: str
    hour_timestamp: datetime | None = None
    engine_hours: float
    idle_hours: float
    fuel_used_l: float
    fault_codes: str | None = None


class LiveCheckRequest(BaseModel):
    """A single live meter reading submitted from the field — ingests it
    for real and immediately runs instant single-reading rules (distinct
    from the batch weekly-outlier IDLE_ANOMALY check)."""

    equipment_id: str
    engine_hours: float
    idle_hours: float
    fuel_used_l: float | None = None


class LiveCheckResponse(BaseModel):
    new_alert_ids: list[int]
