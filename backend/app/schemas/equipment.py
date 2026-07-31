from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class EquipmentTypeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    typical_idle_ratio_max: float
    fuel_tank_capacity_l: float
    operating_weight_kg: float
    hourly_rental_rate: float
    service_interval_hours: int
    cat_model_hint: str | None
    max_plausible_speed_kmh: float


class EquipmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    equipment_id: str
    equipment_type_id: int
    equipment_type_name: str
    cat_model: str
    serial_no: str
    qr_code: str
    fuel_tank_capacity_l: float
    operating_weight_kg: float
    status: str
    current_site_id: str | None
    current_site_name: str | None = None
    current_operator_id: str | None
    current_operator_name: str | None = None
    cumulative_engine_hours: float
    hours_since_service: float
    acquired_on: date
    open_rental_id: int | None = None
    rental_start_date: date | None = None
    expected_return_date: date | None = None
    latest_fuel_level_pct: float | None = None
    last_updated: datetime | None = None


class EquipmentSpecOut(BaseModel):
    equipment: EquipmentOut
    equipment_type: EquipmentTypeOut
