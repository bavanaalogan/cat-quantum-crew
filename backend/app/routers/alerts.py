from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import CurrentUser, get_current_user, require_manager
from app.models import Alert, Equipment, EquipmentType, Site, UserRole
from app.schemas.alert import AlertOut, ResolveAlertRequest
from app.services.alert_service import ack_alert, resolve_alert

router = APIRouter(prefix="/api/alerts", tags=["alerts"])


def _to_out(db: Session, a: Alert) -> AlertOut:
    equipment = db.get(Equipment, a.equipment_id)
    eq_type = db.get(EquipmentType, equipment.equipment_type_id) if equipment else None
    site = db.get(Site, a.site_id) if a.site_id else None
    return AlertOut(
        id=a.id, equipment_id=a.equipment_id, equipment_type_name=eq_type.name if eq_type else None,
        rental_id=a.rental_id, site_id=a.site_id, site_name=site.name if site else None,
        alert_type=a.alert_type.value, severity=a.severity.value, status=a.status.value,
        detected_at=a.detected_at, resolved_at=a.resolved_at, resolution_note=a.resolution_note,
        description=a.description, evidence=a.evidence,
    )


@router.get("", response_model=list[AlertOut])
def list_alerts(
    equipment_id: str | None = None,
    alert_type: str | None = None,
    severity: str | None = None,
    status: str | None = None,
    site_id: str | None = None,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
) -> list[AlertOut]:
    query = select(Alert)
    if equipment_id:
        query = query.where(Alert.equipment_id == equipment_id)
    if alert_type:
        query = query.where(Alert.alert_type == alert_type)
    if severity:
        query = query.where(Alert.severity == severity)
    if status:
        query = query.where(Alert.status == status)
    if site_id:
        query = query.where(Alert.site_id == site_id)
    if user.role == UserRole.OPERATOR:
        equipment_ids = select(Equipment.equipment_id).where(Equipment.current_operator_id == user.operator_id)
        query = query.where(Alert.equipment_id.in_(equipment_ids))
    rows = list(db.scalars(query.order_by(Alert.detected_at.desc())))
    return [_to_out(db, a) for a in rows]


@router.get("/{alert_id}", response_model=AlertOut)
def get_alert(alert_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)) -> AlertOut:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise HTTPException(404, "Alert not found")
    return _to_out(db, alert)


@router.post("/{alert_id}/resolve", response_model=AlertOut)
def resolve(alert_id: int, payload: ResolveAlertRequest, db: Session = Depends(get_db), _=Depends(require_manager)) -> AlertOut:
    alert = resolve_alert(db, alert_id, payload.note)
    if alert is None:
        raise HTTPException(404, "Alert not found")
    return _to_out(db, alert)


@router.post("/{alert_id}/ack", response_model=AlertOut)
def ack(alert_id: int, db: Session = Depends(get_db), _=Depends(require_manager)) -> AlertOut:
    alert = ack_alert(db, alert_id)
    if alert is None:
        raise HTTPException(404, "Alert not found")
    return _to_out(db, alert)
