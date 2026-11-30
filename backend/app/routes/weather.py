from datetime import date, timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.services.taluks import get_taluk
from app.services.weather import get_current, get_forecast, get_historical

router = APIRouter(prefix="/api/weather", tags=["weather"])


@router.get("/current")
async def current_weather(
    taluk: str = Query(default="erode"),
    db: Session = Depends(get_db),
) -> dict:
    return await get_current(db, get_taluk(db, taluk))


@router.get("/forecast")
async def forecast_weather(
    taluk: str = Query(default="erode"),
    db: Session = Depends(get_db),
) -> dict:
    return await get_forecast(db, get_taluk(db, taluk))


@router.get("/historical")
async def historical_weather(
    taluk: str = Query(default="erode"),
    start: date = Query(default_factory=lambda: date.today() - timedelta(days=365)),
    end: date = Query(default_factory=lambda: date.today() - timedelta(days=5)),
    db: Session = Depends(get_db),
) -> dict:
    return await get_historical(db, get_taluk(db, taluk), start, end)
