from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import (
    alerts, auth, chat, dashboard, dss, equipment, forecasts, ml, operators,
    rentals, sites, telemetry, usage, waitlist,
)

app = FastAPI(
    title="Smart Asset Rental Tracking System",
    description=(
        "VisionLink-style rental console for heavy construction/mining equipment. "
        "Independent hackathon project — not affiliated with or endorsed by Caterpillar Inc."
    ),
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth.router)
app.include_router(sites.router)
app.include_router(operators.router)
app.include_router(equipment.router)
app.include_router(rentals.router)
app.include_router(telemetry.router)
app.include_router(usage.router)
app.include_router(alerts.router)
app.include_router(chat.router)
app.include_router(forecasts.router)
app.include_router(dss.router)
app.include_router(dashboard.router)
app.include_router(ml.router)
app.include_router(waitlist.router)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}
