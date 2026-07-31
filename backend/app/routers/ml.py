from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_manager
from app.services import rental_service
from app.services.geofence_service import run_geofence_scan
from app.services.ml.anomaly_service import score_anomalies
from app.services.ml.dss_service import score_dss
from app.services.ml.forecast_service import predict_demand

router = APIRouter(prefix="/api/ml", tags=["ml"])


@router.post("/recompute")
def recompute(db: Session = Depends(get_db), _=Depends(require_manager)) -> dict:
    """Regenerates everything the Forecast, Anomaly, and DSS panels read.
    Runs synchronously (dataset is small enough for a hackathon demo) —
    a production version would push this to a scheduled/background job."""
    newly_overdue = rental_service.mark_overdue(db)
    geofence_counts = run_geofence_scan(db)
    anomaly_counts = score_anomalies(db)
    forecast_counts = predict_demand(db)
    dss_counts = score_dss(db)
    return {
        "newly_overdue": newly_overdue,
        "geofence": geofence_counts,
        "anomalies": anomaly_counts,
        "forecast": forecast_counts,
        "dss": dss_counts,
    }
