from datetime import datetime

from pydantic import BaseModel


class AlertOut(BaseModel):
    id: int
    equipment_id: str
    equipment_type_name: str | None = None
    rental_id: int | None
    site_id: str | None
    site_name: str | None = None
    alert_type: str
    severity: str
    status: str
    detected_at: datetime
    resolved_at: datetime | None
    resolution_note: str | None
    description: str
    evidence: dict


class ResolveAlertRequest(BaseModel):
    note: str | None = None
