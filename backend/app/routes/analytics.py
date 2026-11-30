from collections import defaultdict
from datetime import date, timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.services.risk import classify_temperature
from app.services.heat_risk import current_risks
from app.services.weather import get_historical
from app.services.taluks import get_taluk

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/temperature")
async def temperature_analytics(
    taluk: str = Query(default="erode"),
    start: date = Query(default_factory=lambda: date.today() - timedelta(days=365)),
    end: date = Query(default_factory=lambda: date.today() - timedelta(days=5)),
    db: Session = Depends(get_db),
) -> dict:
    history = await get_historical(db, get_taluk(db, taluk), start, end)
    monthly: dict[str, dict[str, float]] = defaultdict(
        lambda: {"temperature_sum": 0.0, "temperature_count": 0.0, "rainfall_mm": 0.0}
    )
    yearly: dict[str, dict[str, float]] = defaultdict(
        lambda: {"temperature_sum": 0.0, "temperature_count": 0.0, "max_temperature": float("-inf")}
    )
    historical_risks = {"low": 0, "moderate": 0, "high": 0, "extreme": 0}
    for row in history["data"]:
        temperature = row["temperature_max"]
        if temperature is None:
            continue
        historical_risks[classify_temperature(temperature)] += 1
        month = row["date"][:7]
        year = row["date"][:4]
        monthly[month]["temperature_sum"] += temperature
        monthly[month]["temperature_count"] += 1
        monthly[month]["rainfall_mm"] += row["precipitation"] or 0
        yearly[year]["temperature_sum"] += temperature
        yearly[year]["temperature_count"] += 1
        yearly[year]["max_temperature"] = max(
            yearly[year]["max_temperature"], temperature
        )

    return {
        **history,
        "monthly": [
            {
                "month": month,
                "average_max_temperature": round(
                    values["temperature_sum"] / values["temperature_count"], 2
                ),
                "rainfall_mm": round(values["rainfall_mm"], 2),
            }
            for month, values in sorted(monthly.items())
            if values["temperature_count"]
        ],
        "yearly": [
            {
                "year": year,
                "average_max_temperature": round(
                    values["temperature_sum"] / values["temperature_count"], 2
                ),
                "maximum_temperature": round(values["max_temperature"], 2),
            }
            for year, values in sorted(yearly.items())
            if values["temperature_count"]
        ],
        "historical_risk_distribution": [
            {"category": category, "count": count}
            for category, count in historical_risks.items()
        ],
    }


@router.get("/risk-distribution")
async def risk_distribution(db: Session = Depends(get_db)) -> dict:
    locations = await current_risks(db)
    levels = ("low", "moderate", "high", "extreme")
    counts = {level: 0 for level in levels}
    for item in locations:
        counts[item["risk"]["category"]] += 1
    return {
        "generated_at": locations[0]["last_updated"],
        "source": "Application-generated risk bands using live Open-Meteo weather.",
        "is_official_warning": False,
        "total_taluks": len(locations),
        "unavailable_taluks": locations[0]["unavailable_taluks"],
        "distribution": [
            {"category": category, "count": counts[category]}
            for category in levels
        ],
    }
