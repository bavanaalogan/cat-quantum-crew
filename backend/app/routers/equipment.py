from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import CurrentUser, get_current_user, require_manager, require_operator
from app.models import Equipment, EquipmentType, Operator, Rental, RentalStatus, Site, TelemetryRaw, UserRole
from app.schemas.equipment import EquipmentOut

router = APIRouter(prefix="/api/equipment", tags=["equipment"])


def _to_out(
    eq: Equipment, type_name: str, site_name: str | None, operator_name: str | None,
    open_rental: Rental | None, latest_telemetry: TelemetryRaw | None,
) -> EquipmentOut:
    return EquipmentOut(
        equipment_id=eq.equipment_id, equipment_type_id=eq.equipment_type_id,
        equipment_type_name=type_name, cat_model=eq.cat_model, serial_no=eq.serial_no,
        qr_code=eq.qr_code, fuel_tank_capacity_l=float(eq.fuel_tank_capacity_l),
        operating_weight_kg=float(eq.operating_weight_kg), status=eq.status.value,
        current_site_id=eq.current_site_id, current_site_name=site_name,
        current_operator_id=eq.current_operator_id, current_operator_name=operator_name,
        cumulative_engine_hours=float(eq.cumulative_engine_hours),
        hours_since_service=float(eq.hours_since_service), acquired_on=eq.acquired_on,
        open_rental_id=open_rental.rental_id if open_rental else None,
        rental_start_date=open_rental.rental_start_date if open_rental else None,
        expected_return_date=open_rental.expected_return_date if open_rental else None,
        latest_fuel_level_pct=float(latest_telemetry.fuel_level_pct) if latest_telemetry else None,
        last_updated=latest_telemetry.timestamp if latest_telemetry else None,
    )


def _enrich(db: Session, rows: list[Equipment]) -> list[EquipmentOut]:
    types = {t.id: t.name for t in db.scalars(select(EquipmentType))}
    sites = {s.site_id: s.name for s in db.scalars(select(Site))}
    operators = {o.operator_id: o.name for o in db.scalars(select(Operator))}
    open_rentals = {
        r.equipment_id: r
        for r in db.scalars(select(Rental).where(Rental.status.in_([RentalStatus.ACTIVE, RentalStatus.OVERDUE])))
    }

    equipment_ids = [eq.equipment_id for eq in rows]
    latest_telemetry: dict[str, TelemetryRaw] = {}
    if equipment_ids:
        latest_ts = (
            select(TelemetryRaw.equipment_id, func.max(TelemetryRaw.timestamp).label("max_ts"))
            .where(TelemetryRaw.equipment_id.in_(equipment_ids))
            .group_by(TelemetryRaw.equipment_id)
            .subquery()
        )
        for row in db.scalars(
            select(TelemetryRaw).join(
                latest_ts,
                (TelemetryRaw.equipment_id == latest_ts.c.equipment_id) & (TelemetryRaw.timestamp == latest_ts.c.max_ts),
            )
        ):
            latest_telemetry[row.equipment_id] = row

    return [
        _to_out(
            eq, types.get(eq.equipment_type_id, "?"),
            sites.get(eq.current_site_id) if eq.current_site_id else None,
            operators.get(eq.current_operator_id) if eq.current_operator_id else None,
            open_rentals.get(eq.equipment_id),
            latest_telemetry.get(eq.equipment_id),
        )
        for eq in rows
    ]


@router.get("", response_model=list[EquipmentOut])
def list_equipment(
    type: str | None = None,
    site_id: str | None = None,
    status: str | None = None,
    operator_id: str | None = None,
    db: Session = Depends(get_db),
    _=Depends(require_manager),
) -> list[EquipmentOut]:
    query = select(Equipment)
    if type:
        type_id = db.scalar(select(EquipmentType.id).where(EquipmentType.name == type))
        query = query.where(Equipment.equipment_type_id == type_id)
    if site_id:
        query = query.where(Equipment.current_site_id == site_id)
    if status:
        query = query.where(Equipment.status == status)
    if operator_id:
        query = query.where(Equipment.current_operator_id == operator_id)
    rows = list(db.scalars(query.order_by(Equipment.equipment_id)))
    return _enrich(db, rows)


@router.get("/available", response_model=list[EquipmentOut])
def available_equipment(
    type: str | None = None, db: Session = Depends(get_db), _=Depends(get_current_user)
) -> list[EquipmentOut]:
    """Lightweight, any-authenticated-user list of AVAILABLE units — this is
    what the QR check-out picker uses. Operators can't see the full fleet
    (that's manager-only), but they need to find something to check out."""
    query = select(Equipment).where(Equipment.status == "AVAILABLE")
    if type:
        type_id = db.scalar(select(EquipmentType.id).where(EquipmentType.name == type))
        query = query.where(Equipment.equipment_type_id == type_id)
    rows = list(db.scalars(query.order_by(Equipment.equipment_id)))
    return _enrich(db, rows)


@router.get("/roster", response_model=list[EquipmentOut])
def equipment_roster(db: Session = Depends(get_db), _=Depends(get_current_user)) -> list[EquipmentOut]:
    """Any-authenticated-user view of the *entire* fleet regardless of
    status — deliberately separate from the manager-only `` (list) route.
    The field-operator tool (a companion app to the manager console) needs
    to look up ANY equipment by id/QR code to check its status, join a
    waiting list, etc., which the brief's operator-scoped model doesn't
    otherwise allow."""
    rows = list(db.scalars(select(Equipment).order_by(Equipment.equipment_id)))
    return _enrich(db, rows)


def _operator_can_access(db: Session, user: CurrentUser, equipment_id: str) -> bool:
    if user.role == UserRole.MANAGER:
        return True
    equipment = db.get(Equipment, equipment_id)
    if equipment and equipment.current_operator_id == user.operator_id:
        return True
    return db.scalar(select(Rental).where(Rental.equipment_id == equipment_id, Rental.operator_id == user.operator_id)) is not None


@router.get("/{equipment_id}", response_model=EquipmentOut)
def get_equipment(
    equipment_id: str, db: Session = Depends(get_db), user: CurrentUser = Depends(get_current_user)
) -> EquipmentOut:
    equipment = db.get(Equipment, equipment_id)
    if equipment is None:
        raise HTTPException(404, "Equipment not found")
    if not _operator_can_access(db, user, equipment_id):
        raise HTTPException(403, "Not assigned to this equipment")
    return _enrich(db, [equipment])[0]


@router.get("/me/assigned", response_model=list[EquipmentOut])
def my_equipment(db: Session = Depends(get_db), user: CurrentUser = Depends(require_operator)) -> list[EquipmentOut]:
    rows = list(db.scalars(select(Equipment).where(Equipment.current_operator_id == user.operator_id)))
    return _enrich(db, rows)
