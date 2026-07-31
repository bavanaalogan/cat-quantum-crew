from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import CurrentUser, get_current_user
from app.models import CheckinEvent, Equipment, EquipmentType, Operator, Rental, Site, UserRole
from app.schemas.rental import CheckinEventOut, CheckinRequest, CheckoutRequest, HandoverRequest, RentalOut
from app.services import rental_service
from app.services.rental_service import RentalServiceError

router = APIRouter(prefix="/api/rentals", tags=["rentals"])


@router.get("/events/log", response_model=list[CheckinEventOut])
def list_checkin_events(
    equipment_id: str | None = None,
    limit: int = 50,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
) -> list[CheckinEvent]:
    query = select(CheckinEvent)
    if equipment_id:
        query = query.where(CheckinEvent.equipment_id == equipment_id)
    if user.role == UserRole.OPERATOR:
        query = query.where(CheckinEvent.operator_id == user.operator_id)
    return list(db.scalars(query.order_by(CheckinEvent.timestamp.desc()).limit(min(limit, 200))))


def _to_out(db: Session, r: Rental) -> RentalOut:
    equipment = db.get(Equipment, r.equipment_id)
    eq_type = db.get(EquipmentType, equipment.equipment_type_id) if equipment else None
    site = db.get(Site, r.site_id) if r.site_id else None
    operator = db.get(Operator, r.operator_id) if r.operator_id else None
    return RentalOut(
        rental_id=r.rental_id, equipment_id=r.equipment_id,
        equipment_type_name=eq_type.name if eq_type else None,
        site_id=r.site_id, site_name=site.name if site else None,
        operator_id=r.operator_id, operator_name=operator.name if operator else None,
        rental_start_date=r.rental_start_date, expected_return_date=r.expected_return_date,
        actual_return_date=r.actual_return_date, rental_days=r.rental_days,
        hourly_rental_rate=float(r.hourly_rental_rate), planned_cost=float(r.planned_cost),
        actual_cost=float(r.actual_cost) if r.actual_cost is not None else None,
        status=r.status.value,
    )


@router.get("", response_model=list[RentalOut])
def list_rentals(
    equipment_id: str | None = None,
    site_id: str | None = None,
    operator_id: str | None = None,
    status: str | None = None,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
) -> list[RentalOut]:
    query = select(Rental)
    if equipment_id:
        query = query.where(Rental.equipment_id == equipment_id)
    if site_id:
        query = query.where(Rental.site_id == site_id)
    if status:
        query = query.where(Rental.status == status)
    if user.role == UserRole.OPERATOR:
        query = query.where(Rental.operator_id == user.operator_id)
    elif operator_id:
        query = query.where(Rental.operator_id == operator_id)
    rows = list(db.scalars(query.order_by(Rental.rental_start_date.desc())))
    return [_to_out(db, r) for r in rows]


@router.get("/{rental_id}", response_model=RentalOut)
def get_rental(rental_id: int, db: Session = Depends(get_db), user: CurrentUser = Depends(get_current_user)) -> RentalOut:
    rental = db.get(Rental, rental_id)
    if rental is None:
        raise HTTPException(404, "Rental not found")
    if user.role == UserRole.OPERATOR and rental.operator_id != user.operator_id:
        raise HTTPException(403, "Not your rental")
    return _to_out(db, rental)


@router.post("/checkout", response_model=RentalOut)
def checkout(payload: CheckoutRequest, db: Session = Depends(get_db), user: CurrentUser = Depends(get_current_user)) -> RentalOut:
    # Operators self-check-out via QR scan (binding themselves, not
    # whoever the client claims) — managers can assign any operator/site.
    operator_id = user.operator_id if user.role == UserRole.OPERATOR else payload.operator_id
    try:
        rental = rental_service.checkout(
            db, equipment_id=payload.equipment_id, expected_return_date=payload.expected_return_date,
            operator_id=operator_id, site_id=payload.site_id,
            method=payload.method, code_scanned=payload.code_scanned,
        )
    except RentalServiceError as e:
        raise HTTPException(400, str(e))
    return _to_out(db, rental)


@router.post("/checkin", response_model=RentalOut)
def checkin(payload: CheckinRequest, db: Session = Depends(get_db), user: CurrentUser = Depends(get_current_user)) -> RentalOut:
    if user.role == UserRole.OPERATOR:
        open_rental = rental_service.get_open_rental(db, payload.equipment_id)
        if open_rental is None or rental_service.current_operator_for(db, open_rental) != user.operator_id:
            raise HTTPException(403, "Not assigned to this equipment")
    try:
        rental = rental_service.checkin(
            db, equipment_id=payload.equipment_id, method=payload.method, code_scanned=payload.code_scanned,
            send_to_maintenance=payload.send_to_maintenance,
        )
    except RentalServiceError as e:
        raise HTTPException(400, str(e))
    return _to_out(db, rental)


@router.post("/handover")
def handover(payload: HandoverRequest, db: Session = Depends(get_db), user: CurrentUser = Depends(get_current_user)) -> dict:
    if user.role == UserRole.OPERATOR:
        open_rental = rental_service.get_open_rental(db, payload.equipment_id)
        if open_rental is None or rental_service.current_operator_for(db, open_rental) != user.operator_id:
            raise HTTPException(403, "Not assigned to this equipment")
    try:
        ho = rental_service.handover(
            db, equipment_id=payload.equipment_id, to_operator_id=payload.to_operator_id, method=payload.method,
        )
    except RentalServiceError as e:
        raise HTTPException(400, str(e))
    return {"rental_id": ho.rental_id, "from_operator_id": ho.from_operator_id, "to_operator_id": ho.to_operator_id, "handover_at": ho.handover_at}
