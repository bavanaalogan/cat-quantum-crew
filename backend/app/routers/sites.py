from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import Site
from app.schemas.reference import SiteOut

router = APIRouter(prefix="/api/sites", tags=["sites"])


@router.get("", response_model=list[SiteOut])
def list_sites(db: Session = Depends(get_db), _=Depends(get_current_user)) -> list[Site]:
    return list(db.scalars(select(Site).order_by(Site.site_id)))


@router.get("/{site_id}", response_model=SiteOut)
def get_site(site_id: str, db: Session = Depends(get_db), _=Depends(get_current_user)) -> Site:
    site = db.get(Site, site_id)
    if site is None:
        from fastapi import HTTPException
        raise HTTPException(404, "Site not found")
    return site
