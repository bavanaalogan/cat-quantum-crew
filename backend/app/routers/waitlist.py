from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import CurrentUser, get_current_user
from app.models import Operator, UserRole
from app.schemas.waitlist import (
    JoinWaitlistRequest, ReallocateRequest, ReallocationRecordOut, WaitingListEntryOut,
)
from app.services import waitlist_service
from app.services.waitlist_service import WaitlistError

router = APIRouter(prefix="/api", tags=["waitlist"])


def _entry_out(db: Session, e) -> WaitingListEntryOut:
    operator = db.get(Operator, e.operator_id)
    return WaitingListEntryOut(
        id=e.id, equipment_id=e.equipment_id, operator_id=e.operator_id,
        operator_name=operator.name if operator else None,
        reason=e.reason, requested_at=e.requested_at, priority=e.priority, status=e.status.value,
    )


@router.post("/waitlist", response_model=WaitingListEntryOut)
def join_waitlist(
    payload: JoinWaitlistRequest, db: Session = Depends(get_db), user: CurrentUser = Depends(get_current_user)
) -> WaitingListEntryOut:
    if user.role != UserRole.OPERATOR:
        raise HTTPException(400, "Only operators can join an equipment waiting list")
    try:
        entry = waitlist_service.join_queue(
            db, equipment_id=payload.equipment_id, operator_id=user.operator_id, reason=payload.reason
        )
    except WaitlistError as e:
        raise HTTPException(400, str(e))
    return _entry_out(db, entry)


@router.get("/waitlist", response_model=list[WaitingListEntryOut])
def list_waitlist(
    equipment_id: str, db: Session = Depends(get_db), _=Depends(get_current_user)
) -> list[WaitingListEntryOut]:
    return [_entry_out(db, e) for e in waitlist_service.get_queue(db, equipment_id)]


@router.get("/reallocations", response_model=list[ReallocationRecordOut])
def list_reallocations(
    equipment_id: str | None = None, db: Session = Depends(get_db), _=Depends(get_current_user)
) -> list[ReallocationRecordOut]:
    rows = waitlist_service.list_reallocations(db, equipment_id)
    return [
        ReallocationRecordOut(
            id=r.id, equipment_id=r.equipment_id, from_operator_id=r.from_operator_id,
            to_operator_id=r.to_operator_id, reallocated_at=r.reallocated_at, reason=r.reason,
            alert_id=r.alert_id, triggered_by_operator_id=r.triggered_by_operator_id,
        )
        for r in rows
    ]


@router.post("/alerts/{alert_id}/reallocate", response_model=ReallocationRecordOut)
def reallocate(
    alert_id: int, payload: ReallocateRequest, db: Session = Depends(get_db), user: CurrentUser = Depends(get_current_user)
) -> ReallocationRecordOut:
    try:
        record = waitlist_service.reallocate(
            db, alert_id=alert_id, triggered_by_operator_id=user.operator_id, note=payload.note
        )
    except WaitlistError as e:
        raise HTTPException(400, str(e))
    return ReallocationRecordOut(
        id=record.id, equipment_id=record.equipment_id, from_operator_id=record.from_operator_id,
        to_operator_id=record.to_operator_id, reallocated_at=record.reallocated_at, reason=record.reason,
        alert_id=record.alert_id, triggered_by_operator_id=record.triggered_by_operator_id,
    )
