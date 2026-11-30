from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.services.heat_risk import current_risks
from app.services.risk import risk_details
from app.services.taluks import get_taluk
from app.services.weather import get_current

router = APIRouter(prefix="/api/heat-risk", tags=["heat risk"])


@router.get("/current")
async def current_heat_risk(db: Session = Depends(get_db)) -> dict:
    locations = await current_risks(db)
    order = {"low": 0, "moderate": 1, "high": 2, "extreme": 3}
    highest = max(locations, key=lambda item: order[item["risk"]["category"]])
    return {
        "generated_at": locations[0]["last_updated"],
        "source": "Application-generated risk bands using live Open-Meteo weather.",
        "is_official_warning": False,
        "highest_risk_taluk": highest["taluk"]["name"],
        "unavailable_taluks": highest["unavailable_taluks"],
        "taluks": locations,
    }


@router.get("/taluk/{taluk_name}")
async def taluk_heat_risk(
    taluk_name: str,
    db: Session = Depends(get_db),
) -> dict:
    taluk = get_taluk(db, taluk_name)
    weather = await get_current(db, taluk)
    current = weather["current"]
    return {
        "taluk": weather["taluk"],
        "location": weather["location"],
        "risk": risk_details(
            float(current["temperature_2m"]),
            float(current["apparent_temperature"]),
            float(current["relative_humidity_2m"]),
        ),
        "weather": current,
        "generated_at": weather["last_updated"],
        "weather_source": weather["source"],
        "is_official_warning": False,
    }
