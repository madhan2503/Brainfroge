import asyncio

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Taluk
from app.services.risk import risk_details
from app.services.weather import get_current


async def current_risks(db: Session) -> list[dict]:
    taluks = list(db.scalars(select(Taluk).order_by(Taluk.name)))
    results = await asyncio.gather(
        *(get_current(db, taluk) for taluk in taluks), return_exceptions=True
    )
    output = []
    failures = []
    for taluk, result in zip(taluks, results):
        if isinstance(result, Exception):
            failures.append(taluk.name)
            continue
        current = result["current"]
        details = risk_details(
            float(current["temperature_2m"]),
            float(current["apparent_temperature"]),
            float(current["relative_humidity_2m"]),
        )
        output.append(
            {
                "taluk": result["taluk"],
                "location": result["location"],
                "current": current,
                "risk": details,
                "last_updated": result["last_updated"],
                "weather_source": result["source"],
                "stale": result["stale"],
            }
        )
    if not output:
        raise HTTPException(
            status_code=502,
            detail=f"Current weather is unavailable for Erode taluks: {', '.join(failures)}.",
        )
    output.sort(key=lambda item: item["taluk"]["name"])
    for item in output:
        item["unavailable_taluks"] = failures
    return output
