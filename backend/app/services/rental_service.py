"""Check-out / check-in / shift-handover state transitions for rentals.

Terminology note: rentals use unambiguous field names (rental_start_date /
expected_return_date / actual_return_date) — the QR "CHECKOUT" event marks
the same moment as rental_start_date (equipment leaves the yard) and
"CHECKIN" marks actual_return_date (equipment returns), so the two
vocabularies stay in sync by construction rather than by convention.
"""

from datetime import date, datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    CheckinEvent, Equipment, EquipmentStatus, EventType, Operator, Rental,
    RentalHandover, RentalStatus, ScanMethod, Site,
)


class RentalServiceError(ValueError):
    pass


def current_operator_for(db: Session, rental: Rental) -> str | None:
    latest = db.scalar(
        select(RentalHandover)
        .where(RentalHandover.rental_id == rental.rental_id)
        .order_by(RentalHandover.handover_at.desc())
    )
    return latest.to_operator_id if latest else rental.operator_id


def get_open_rental(db: Session, equipment_id: str) -> Rental | None:
    return db.scalar(
        select(Rental)
        .where(Rental.equipment_id == equipment_id, Rental.status.in_([RentalStatus.ACTIVE, RentalStatus.OVERDUE]))
        .order_by(Rental.rental_start_date.desc())
    )


def checkout(
    db: Session,
    *,
    equipment_id: str,
    expected_return_date: date,
    operator_id: str | None = None,
    site_id: str | None = None,
    method: ScanMethod = "QR",
    code_scanned: str | None = None,
    when: datetime | None = None,
) -> Rental:
    equipment = db.get(Equipment, equipment_id)
    if equipment is None:
        raise RentalServiceError(f"Unknown equipment_id {equipment_id}")
    if get_open_rental(db, equipment_id) is not None:
        raise RentalServiceError(f"{equipment_id} already has an open rental — check it in first")
    if operator_id and db.get(Operator, operator_id) is None:
        raise RentalServiceError(f"Unknown operator_id {operator_id}")
    if site_id and db.get(Site, site_id) is None:
        raise RentalServiceError(f"Unknown site_id {site_id}")

    when = when or datetime.now(timezone.utc)
    eq_type = equipment.equipment_type
    rate = float(eq_type.hourly_rental_rate)
    duration = (expected_return_date - when.date()).days
    if duration <= 0:
        raise RentalServiceError("expected_return_date must be after today")

    rental = Rental(
        equipment_id=equipment_id,
        site_id=site_id,
        operator_id=operator_id,
        rental_start_date=when.date(),
        expected_return_date=expected_return_date,
        rental_days=duration,
        hourly_rental_rate=rate,
        planned_cost=round(duration * rate * 10, 2),
        status=RentalStatus.ACTIVE,
    )
    db.add(rental)
    db.flush()

    db.add(
        CheckinEvent(
            equipment_id=equipment_id, rental_id=rental.rental_id, event_type="CHECKOUT",
            method=method, code_scanned=code_scanned or equipment.qr_code,
            operator_id=operator_id, site_id=site_id, timestamp=when,
        )
    )

    equipment.status = EquipmentStatus.RENTED
    equipment.current_site_id = site_id
    equipment.current_operator_id = operator_id

    db.commit()
    return rental


def checkin(
    db: Session,
    *,
    equipment_id: str,
    method: ScanMethod = "QR",
    code_scanned: str | None = None,
    when: datetime | None = None,
    send_to_maintenance: bool = False,
) -> Rental:
    equipment = db.get(Equipment, equipment_id)
    if equipment is None:
        raise RentalServiceError(f"Unknown equipment_id {equipment_id}")
    rental = get_open_rental(db, equipment_id)
    if rental is None:
        raise RentalServiceError(f"{equipment_id} has no open rental to check in")

    when = when or datetime.now(timezone.utc)
    rental.actual_return_date = when.date()
    actual_days = max((rental.actual_return_date - rental.rental_start_date).days, 1)
    rental.actual_cost = round(actual_days * float(rental.hourly_rental_rate) * 10, 2)
    rental.status = RentalStatus.RETURNED

    current_operator = current_operator_for(db, rental)
    db.add(
        CheckinEvent(
            equipment_id=equipment_id, rental_id=rental.rental_id, event_type="CHECKIN",
            method=method, code_scanned=code_scanned or equipment.qr_code,
            operator_id=current_operator, site_id=rental.site_id, timestamp=when,
        )
    )

    equipment.status = EquipmentStatus.MAINTENANCE if send_to_maintenance else EquipmentStatus.AVAILABLE
    equipment.current_site_id = None
    equipment.current_operator_id = None

    db.commit()
    return rental


def handover(
    db: Session,
    *,
    equipment_id: str,
    to_operator_id: str,
    method: ScanMethod = "QR",
    when: datetime | None = None,
) -> RentalHandover:
    equipment = db.get(Equipment, equipment_id)
    if equipment is None:
        raise RentalServiceError(f"Unknown equipment_id {equipment_id}")
    rental = get_open_rental(db, equipment_id)
    if rental is None:
        raise RentalServiceError(f"{equipment_id} has no open rental to hand over")
    if db.get(Operator, to_operator_id) is None:
        raise RentalServiceError(f"Unknown operator_id {to_operator_id}")

    when = when or datetime.now(timezone.utc)
    from_operator = current_operator_for(db, rental)

    ho = RentalHandover(
        rental_id=rental.rental_id, from_operator_id=from_operator,
        to_operator_id=to_operator_id, handover_at=when,
    )
    db.add(ho)
    db.add(
        CheckinEvent(
            equipment_id=equipment_id, rental_id=rental.rental_id, event_type="HANDOVER",
            method=method, code_scanned=equipment.qr_code,
            operator_id=to_operator_id, site_id=rental.site_id, timestamp=when,
        )
    )
    equipment.current_operator_id = to_operator_id
    db.commit()
    return ho


def mark_overdue(db: Session, today: date | None = None) -> int:
    """Flip ACTIVE rentals whose expected_return_date has passed into
    OVERDUE (equipment status follows). Idempotent — safe to call on a
    schedule."""
    today = today or datetime.now(timezone.utc).date()
    rentals = db.scalars(
        select(Rental).where(Rental.status == RentalStatus.ACTIVE, Rental.expected_return_date < today)
    ).all()
    for rental in rentals:
        rental.status = RentalStatus.OVERDUE
        equipment = db.get(Equipment, rental.equipment_id)
        if equipment is not None:
            equipment.status = EquipmentStatus.OVERDUE
    db.commit()
    return len(rentals)
