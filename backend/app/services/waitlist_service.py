"""Waiting-list + reallocation: an operator who finds a needed unit already
RENTED can queue for it; when an anomaly/DSS signal (or a normal check-in)
frees that unit, custody transfers straight to the next queued operator
instead of going back to AVAILABLE.
"""

from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    Alert, AlertStatus, Equipment, EquipmentStatus, Operator,
    WaitingListEntry, WaitingListStatus, ReallocationRecord,
)
from app.services import rental_service
from app.services.rental_service import RentalServiceError

DEFAULT_REASSIGN_DAYS = 14


class WaitlistError(ValueError):
    pass


def join_queue(db: Session, *, equipment_id: str, operator_id: str, reason: str) -> WaitingListEntry:
    equipment = db.get(Equipment, equipment_id)
    if equipment is None:
        raise WaitlistError(f"Unknown equipment_id {equipment_id}")
    if equipment.status not in (EquipmentStatus.RENTED, EquipmentStatus.OVERDUE):
        raise WaitlistError(f"{equipment_id} isn't currently checked out — check it out directly instead.")
    if db.get(Operator, operator_id) is None:
        raise WaitlistError(f"Unknown operator_id {operator_id}")

    already = db.scalar(
        select(WaitingListEntry).where(
            WaitingListEntry.equipment_id == equipment_id,
            WaitingListEntry.operator_id == operator_id,
            WaitingListEntry.status == WaitingListStatus.WAITING,
        )
    )
    if already is not None:
        return already

    priority = len(
        list(
            db.scalars(
                select(WaitingListEntry).where(
                    WaitingListEntry.equipment_id == equipment_id, WaitingListEntry.status == WaitingListStatus.WAITING
                )
            )
        )
    )

    entry = WaitingListEntry(equipment_id=equipment_id, operator_id=operator_id, reason=reason, priority=priority)
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


def get_queue(db: Session, equipment_id: str) -> list[WaitingListEntry]:
    return list(
        db.scalars(
            select(WaitingListEntry)
            .where(WaitingListEntry.equipment_id == equipment_id, WaitingListEntry.status == WaitingListStatus.WAITING)
            .order_by(WaitingListEntry.priority)
        )
    )


def _next_in_queue(db: Session, equipment_id: str) -> WaitingListEntry | None:
    queue = get_queue(db, equipment_id)
    return queue[0] if queue else None


def _default_reason(alert: Alert, from_operator_id: str | None, to_operator_id: str) -> str:
    return (
        f"Reallocated from {from_operator_id or 'unassigned'} to {to_operator_id}: "
        f"{alert.alert_type.value.replace('_', ' ').title()} detected — {alert.description}"
    )


def reallocate(
    db: Session, *, alert_id: int, triggered_by_operator_id: str | None, note: str | None = None
) -> ReallocationRecord:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise WaitlistError(f"Unknown alert_id {alert_id}")

    equipment = db.get(Equipment, alert.equipment_id)
    if equipment is None:
        raise WaitlistError(f"Unknown equipment_id {alert.equipment_id}")
    if equipment.status not in (EquipmentStatus.RENTED, EquipmentStatus.OVERDUE):
        raise WaitlistError(f"{equipment.equipment_id} is not currently checked out.")

    next_entry = _next_in_queue(db, equipment.equipment_id)
    if next_entry is None:
        raise WaitlistError(f"No one is waiting for {equipment.equipment_id}.")

    from_operator_id = equipment.current_operator_id
    current_site_id = equipment.current_site_id

    reason = note.strip() if note and note.strip() else _default_reason(alert, from_operator_id, next_entry.operator_id)

    try:
        rental_service.checkin(db, equipment_id=equipment.equipment_id, method="MANUAL", code_scanned="AUTO-REALLOCATION")
    except RentalServiceError as e:
        raise WaitlistError(str(e))

    try:
        rental_service.checkout(
            db,
            equipment_id=equipment.equipment_id,
            expected_return_date=date.today() + timedelta(days=DEFAULT_REASSIGN_DAYS),
            operator_id=next_entry.operator_id,
            site_id=current_site_id,
            method="MANUAL",
            code_scanned="AUTO-REALLOCATION",
        )
    except RentalServiceError as e:
        raise WaitlistError(str(e))

    next_entry.status = WaitingListStatus.FULFILLED
    remaining = get_queue(db, equipment.equipment_id)
    for i, entry in enumerate(remaining):
        entry.priority = i

    alert.status = AlertStatus.RESOLVED
    alert.resolved_at = datetime.now(timezone.utc)
    alert.resolution_note = reason

    record = ReallocationRecord(
        equipment_id=equipment.equipment_id,
        from_operator_id=from_operator_id,
        to_operator_id=next_entry.operator_id,
        reason=reason,
        alert_id=alert.id,
        triggered_by_operator_id=triggered_by_operator_id,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def list_reallocations(db: Session, equipment_id: str | None = None) -> list[ReallocationRecord]:
    query = select(ReallocationRecord).order_by(ReallocationRecord.reallocated_at.desc())
    if equipment_id:
        query = query.where(ReallocationRecord.equipment_id == equipment_id)
    return list(db.scalars(query))
