from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class RentalOut(BaseModel):
    rental_id: int
    equipment_id: str
    equipment_type_name: str | None = None
    site_id: str | None
    site_name: str | None = None
    operator_id: str | None
    operator_name: str | None = None
    rental_start_date: date
    expected_return_date: date
    actual_return_date: date | None
    rental_days: int | None
    hourly_rental_rate: float
    planned_cost: float
    actual_cost: float | None
    status: str


class CheckoutRequest(BaseModel):
    equipment_id: str
    expected_return_date: date
    operator_id: str | None = None
    site_id: str | None = None
    method: str = "QR"
    code_scanned: str | None = None


class CheckinRequest(BaseModel):
    equipment_id: str
    method: str = "QR"
    code_scanned: str | None = None
    send_to_maintenance: bool = False


class HandoverRequest(BaseModel):
    equipment_id: str
    to_operator_id: str
    method: str = "QR"


class CheckinEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    equipment_id: str
    rental_id: int | None
    event_type: str
    method: str
    code_scanned: str
    operator_id: str | None
    site_id: str | None
    timestamp: datetime
