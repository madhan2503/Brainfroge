from contextlib import asynccontextmanager
import logging
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import CORS_ORIGINS
from app.database.base import Base
from app.database.session import SessionLocal, engine
from app.models import Alert, HeatRiskPrediction, HistoricalWeather, ModelEvaluation, Taluk, WeatherRecord
from app.routes import alerts, analytics, health, predictions, risk, taluks, weather
from app.services.taluks import seed_taluks

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("veyilguard")
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    try:
        seed_taluks(session)
    finally:
        session.close()
    logger.info("SQLite database ready; ten verified Erode taluks loaded.")
    yield


app = FastAPI(
    title="Erode Heat Wave Risk API",
    description=(
        "Weather, historical analysis and explicitly non-official "
        "heat-risk estimates for Erode District, Tamil Nadu."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

for router in (
    health.router,
    weather.router,
    taluks.router,
    risk.router,
    predictions.router,
    analytics.router,
    alerts.router,
):
    app.include_router(router)


@app.get("/", response_model=None)
def root() -> dict | FileResponse:
    index_file = FRONTEND_DIST / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)
    return {
        "name": "Erode Heat Wave Risk API",
        "docs": "/docs",
        "health": "/api/health",
    }


if FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")
