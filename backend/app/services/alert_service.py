from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Alert, AlertSeverity, AlertStatus, AlertType


def create_alert_if_new(
    db: Session,
    *,
    equipment_id: str,
    alert_type: AlertType,
    severity: AlertSeverity,
    description: str,
    evidence: dict,
    dedup_key: str,
    rental_id: int | None = None,
    site_id: str | None = None,
) -> Alert | None:
    """Insert a new OPEN alert unless one with the same dedup_key already
    exists and hasn't been resolved — prevents re-scans from spamming
    duplicate alerts for the same ongoing condition."""
    existing = db.scalar(
        select(Alert).where(Alert.dedup_key == dedup_key, Alert.status != AlertStatus.RESOLVED)
    )
    if existing is not None:
        return None

    alert = Alert(
        equipment_id=equipment_id,
        rental_id=rental_id,
        site_id=site_id,
        alert_type=alert_type,
        severity=severity,
        status=AlertStatus.OPEN,
        description=description,
        evidence=evidence,
        dedup_key=dedup_key,
    )
    db.add(alert)
    db.flush()
    return alert


def resolve_alert(db: Session, alert_id: int, note: str | None = None) -> Alert | None:
    alert = db.get(Alert, alert_id)
    if alert is None:
        return None
    alert.status = AlertStatus.RESOLVED
    alert.resolved_at = datetime.now(timezone.utc)
    alert.resolution_note = note
    db.commit()
    return alert


def ack_alert(db: Session, alert_id: int) -> Alert | None:
    alert = db.get(Alert, alert_id)
    if alert is None:
        return None
    alert.status = AlertStatus.ACK
    db.commit()
    return alert
