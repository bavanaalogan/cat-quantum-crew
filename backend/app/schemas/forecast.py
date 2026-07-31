from datetime import date, datetime

from pydantic import BaseModel


class ForecastOut(BaseModel):
    id: int
    site_id: str
    site_name: str | None = None
    equipment_type_id: int
    equipment_type_name: str | None = None
    forecast_date: date
    horizon_days: int
    predicted_units: float
    confidence: float
    basis_days: int
    model_version: str
    created_at: datetime


class DssRecommendationOut(BaseModel):
    id: int
    type: str
    equipment_id: str
    equipment_type_name: str | None = None
    target_site_id: str | None
    target_site_name: str | None = None
    rank: int
    dollar_value: float
    reasoning: dict
    status: str
    created_at: datetime
