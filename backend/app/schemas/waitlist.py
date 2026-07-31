from datetime import datetime

from pydantic import BaseModel


class JoinWaitlistRequest(BaseModel):
    equipment_id: str
    reason: str


class WaitingListEntryOut(BaseModel):
    id: int
    equipment_id: str
    operator_id: str
    operator_name: str | None = None
    reason: str
    requested_at: datetime
    priority: int
    status: str


class ReallocateRequest(BaseModel):
    note: str | None = None


class ReallocationRecordOut(BaseModel):
    id: int
    equipment_id: str
    from_operator_id: str | None
    to_operator_id: str
    reallocated_at: datetime
    reason: str
    alert_id: int | None
    triggered_by_operator_id: str | None
