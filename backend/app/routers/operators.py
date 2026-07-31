from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user, require_manager
from app.models import Operator
from app.schemas.reference import OperatorOut

router = APIRouter(prefix="/api/operators", tags=["operators"])


@router.get("", response_model=list[OperatorOut])
def list_operators(db: Session = Depends(get_db), _=Depends(require_manager)) -> list[Operator]:
    return list(db.scalars(select(Operator).order_by(Operator.operator_id)))


@router.get("/directory", response_model=list[OperatorOut])
def operator_directory(db: Session = Depends(get_db), _=Depends(get_current_user)) -> list[Operator]:
    """Any-authenticated-user name lookup — the field-operator tool needs to
    show 'OP103 - Carlos Mendez' style labels without the manager-only
    full-fleet-adjacent access `` (list) grants."""
    return list(db.scalars(select(Operator).order_by(Operator.operator_id)))


@router.get("/{operator_id}", response_model=OperatorOut)
def get_operator(operator_id: str, db: Session = Depends(get_db), _=Depends(require_manager)) -> Operator:
    operator = db.get(Operator, operator_id)
    if operator is None:
        raise HTTPException(404, "Operator not found")
    return operator
