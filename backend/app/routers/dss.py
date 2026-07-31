from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_manager
from app.models import DssRecommendation, Equipment, EquipmentType, Site
from app.schemas.forecast import DssRecommendationOut

router = APIRouter(prefix="/api/dss", tags=["dss"])


def _to_out(db: Session, r: DssRecommendation) -> DssRecommendationOut:
    equipment = db.get(Equipment, r.equipment_id)
    eq_type = db.get(EquipmentType, equipment.equipment_type_id) if equipment else None
    target_site = db.get(Site, r.target_site_id) if r.target_site_id else None
    return DssRecommendationOut(
        id=r.id, type=r.type.value, equipment_id=r.equipment_id,
        equipment_type_name=eq_type.name if eq_type else None,
        target_site_id=r.target_site_id, target_site_name=target_site.name if target_site else None,
        rank=r.rank, dollar_value=float(r.dollar_value), reasoning=r.reasoning,
        status=r.status.value, created_at=r.created_at,
    )


@router.get("/recommendations", response_model=list[DssRecommendationOut])
def list_recommendations(
    type: str | None = None,
    status: str | None = None,
    db: Session = Depends(get_db),
    _=Depends(require_manager),
) -> list[DssRecommendationOut]:
    query = select(DssRecommendation)
    if type:
        query = query.where(DssRecommendation.type == type)
    if status:
        query = query.where(DssRecommendation.status == status)
    rows = list(db.scalars(query.order_by(DssRecommendation.type, DssRecommendation.rank)))
    return [_to_out(db, r) for r in rows]
