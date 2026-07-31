from datetime import time

from pydantic import BaseModel, ConfigDict


class SiteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    site_id: str
    name: str
    region: str
    latitude: float
    longitude: float
    geofence_radius_m: int
    operating_hours_start: time
    operating_hours_end: time
    active: bool


class OperatorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    operator_id: str
    name: str
    certification: str | None
    phone: str | None
    active: bool
