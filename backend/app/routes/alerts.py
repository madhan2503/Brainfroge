import asyncio
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models import Alert, Taluk
from app.services.risk import classify_temperature
from app.services.weather import get_forecast

router = APIRouter(prefix="/api/alerts", tags=["alerts"])

ALERT_TEXT = {
    "low": ("Normal monitoring", "Normal monitoring; review local forecasts."),
    "moderate": (
        "Stay weather-aware",
        "Stay aware of changing conditions and keep water available.",
    ),
    "high": (
        "Heat-safety precautions",
        "Take shade and rest breaks; avoid strenuous work during hotter hours.",
    ),
    "extreme": (
        "Follow official advisories",
        "Follow official IMD and local-authority guidance for safety decisions.",
    ),
}


@router.get("")
async def alerts(db: Session = Depends(get_db)) -> dict:
    taluks = list(db.scalars(select(Taluk).order_by(Taluk.name)))
    forecasts = await asyncio.gather(
        *(get_forecast(db, taluk) for taluk in taluks), return_exceptions=True
    )
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    expires = now + timedelta(hours=6)
    generated = []
    unavailable = []
    for taluk, result in zip(taluks, forecasts):
        if isinstance(result, Exception):
            unavailable.append(taluk.name)
            continue
        daily = result["daily"]
        hottest_index = max(
            range(len(daily["temperature_2m_max"])),
            key=lambda index: daily["temperature_2m_max"][index],
        )
        temperature = float(daily["temperature_2m_max"][hottest_index])
        target_date = date.fromisoformat(daily["time"][hottest_index])
        category = classify_temperature(temperature)
        title, precaution = ALERT_TEXT[category]
        reason = (
            f"Seven-day forecast peak {temperature:.1f}°C on {target_date.isoformat()}; "
            "category uses documented application thresholds."
        )
        previous = db.scalar(
            select(Alert)
            .where(Alert.taluk_id == taluk.id, Alert.expires_at > now)
            .order_by(Alert.created_at.desc())
        )
        if previous and previous.category == category and previous.valid_for == target_date:
            previous.temperature = temperature
            previous.reason = reason
            previous.expires_at = expires
            alert = previous
        else:
            if previous:
                previous.expires_at = now
            alert = Alert(
                taluk_id=taluk.id,
                category=category,
                title=title,
                reason=reason,
                temperature=temperature,
                valid_for=target_date,
                created_at=now,
                expires_at=expires,
            )
            db.add(alert)
        generated.append(
            {
                "taluk": {
                    "slug": taluk.slug,
                    "name": taluk.name,
                    "name_ta": taluk.name_ta,
                },
                "level": category,
                "title": title,
                "reason": reason,
                "temperature_c": temperature,
                "valid_for": target_date.isoformat(),
                "created_at": now.isoformat() + "Z",
                "expires_at": expires.isoformat() + "Z",
                "precautions": precaution,
                "source": "Application-generated risk notification; not an official warning.",
                "is_official_warning": False,
            }
        )
    db.commit()
    return {
        "generated_at": now.isoformat() + "Z",
        "data_source": "Open-Meteo seven-day forecast",
        "unavailable_taluks": unavailable,
        "alerts": generated,
    }
