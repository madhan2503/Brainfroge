import asyncio
import time
from datetime import date, datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

import httpx
import pandas as pd
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.config import ARCHIVE_URL, FORECAST_URL
from app.models import HistoricalWeather, Taluk, WeatherRecord

SOURCE_CURRENT = "Open-Meteo forecast grid"
SOURCE_ARCHIVE = "Open-Meteo Historical Weather API"
CACHE_TTL_SECONDS = 10 * 60
ARCHIVE_CACHE_TTL_SECONDS = 24 * 60 * 60

_response_cache: dict[tuple, tuple[float, dict[str, Any]]] = {}
_inflight: dict[tuple, asyncio.Task] = {}
_cache_lock = asyncio.Lock()


async def _download(url: str, params: dict[str, Any]) -> dict[str, Any]:
    async with httpx.AsyncClient(
        timeout=httpx.Timeout(20.0), headers={"User-Agent": "VeyilGuardErode/1.0"}
    ) as client:
        response = await client.get(url, params=params)
        response.raise_for_status()
        payload = response.json()
    if not isinstance(payload, dict) or payload.get("error"):
        reason = payload.get("reason", "weather provider returned an invalid response")
        raise ValueError(str(reason))
    payload["_provider_retrieved_at"] = datetime.now(timezone.utc).isoformat()
    return payload


async def request_json(
    url: str, params: dict[str, Any], ttl_seconds: int
) -> tuple[dict[str, Any], bool]:
    key = (url, tuple(sorted((name, str(value)) for name, value in params.items())))
    now = time.monotonic()
    cached = _response_cache.get(key)
    if cached and now < cached[0]:
        return cached[1], False

    async with _cache_lock:
        cached = _response_cache.get(key)
        if cached and time.monotonic() < cached[0]:
            return cached[1], False
        task = _inflight.get(key)
        if task is None:
            task = asyncio.create_task(_download(url, params))
            _inflight[key] = task

    try:
        payload = await asyncio.shield(task)
    except (httpx.HTTPError, ValueError, TimeoutError) as error:
        async with _cache_lock:
            _inflight.pop(key, None)
            stale = _response_cache.get(key)
        if stale:
            return stale[1], True
        raise HTTPException(
            status_code=502,
            detail=f"Open-Meteo weather data is unavailable: {error}",
        ) from error

    async with _cache_lock:
        _response_cache[key] = (time.monotonic() + ttl_seconds, payload)
        _inflight.pop(key, None)
    return payload, False


def _validate_forecast(payload: dict[str, Any]) -> None:
    required_current = {
        "time",
        "temperature_2m",
        "relative_humidity_2m",
        "apparent_temperature",
        "weather_code",
        "wind_speed_10m",
    }
    required_daily = {
        "time",
        "weather_code",
        "temperature_2m_max",
        "temperature_2m_min",
        "precipitation_sum",
    }
    if not required_current.issubset(payload.get("current", {})):
        raise HTTPException(
            status_code=502, detail="Weather provider returned incomplete current conditions."
        )
    daily = payload.get("daily", {})
    if (
        not required_daily.issubset(daily)
        or not daily["time"]
        or len(daily["time"]) != len(daily["temperature_2m_max"])
    ):
        raise HTTPException(
            status_code=502, detail="Weather provider returned an incomplete forecast."
        )


def _record_current(
    db: Session, taluk: Taluk, current: dict[str, Any], source: str
) -> None:
    observed_at = datetime.fromisoformat(current["time"].replace("Z", "+00:00"))
    if observed_at.tzinfo is None:
        observed_at = observed_at.replace(tzinfo=ZoneInfo("Asia/Kolkata"))
    observed_at = observed_at.astimezone(timezone.utc).replace(tzinfo=None)
    statement = sqlite_insert(WeatherRecord).values(
        taluk_id=taluk.id,
        observed_at=observed_at,
        record_type="current",
        source=source,
        payload=current,
    )
    db.execute(
        statement.on_conflict_do_update(
            index_elements=["taluk_id", "observed_at", "record_type"],
            set_={"source": source, "payload": current},
        )
    )
    db.commit()


def _forecast_params(taluk: Taluk) -> dict[str, Any]:
    return {
        "latitude": taluk.latitude,
        "longitude": taluk.longitude,
        "current": (
            "temperature_2m,relative_humidity_2m,apparent_temperature,"
            "weather_code,wind_speed_10m"
        ),
        "hourly": (
            "temperature_2m,relative_humidity_2m,apparent_temperature,"
            "wind_speed_10m,precipitation"
        ),
        "daily": (
            "weather_code,temperature_2m_max,temperature_2m_min,"
            "precipitation_sum,apparent_temperature_max"
        ),
        "forecast_days": 7,
        "timezone": "Asia/Kolkata",
    }


async def get_forecast(db: Session, taluk: Taluk) -> dict[str, Any]:
    payload, stale = await request_json(
        FORECAST_URL, _forecast_params(taluk), CACHE_TTL_SECONDS
    )
    _validate_forecast(payload)
    _record_current(db, taluk, payload["current"], SOURCE_CURRENT)
    return {
        "taluk": {"slug": taluk.slug, "name": taluk.name, "name_ta": taluk.name_ta},
        "location": {
            "latitude": payload.get("latitude", taluk.latitude),
            "longitude": payload.get("longitude", taluk.longitude),
        },
        "current": payload["current"],
        "hourly": payload.get("hourly", {}),
        "daily": payload["daily"],
        "timezone": payload.get("timezone", "Asia/Kolkata"),
        "last_updated": payload.get(
            "_provider_retrieved_at", datetime.now(timezone.utc).isoformat()
        ),
        "source": SOURCE_CURRENT,
        "stale": stale,
    }


async def get_current(db: Session, taluk: Taluk) -> dict[str, Any]:
    forecast = await get_forecast(db, taluk)
    return {
        "taluk": forecast["taluk"],
        "location": forecast["location"],
        "current": forecast["current"],
        "last_updated": forecast["last_updated"],
        "source": forecast["source"],
        "stale": forecast["stale"],
    }


def _history_request_dates(start: date, end: date) -> None:
    today = datetime.now(timezone.utc).date()
    if start > end:
        raise HTTPException(status_code=422, detail="start must be on or before end.")
    if end > today - timedelta(days=5):
        raise HTTPException(
            status_code=422,
            detail="Historical weather is available through five days ago.",
        )
    if start < today - timedelta(days=365 * 10):
        raise HTTPException(
            status_code=422,
            detail="Historical requests are limited to the most recent ten years.",
        )


async def get_historical(
    db: Session, taluk: Taluk, start: date, end: date
) -> dict[str, Any]:
    _history_request_dates(start, end)
    stored = list(
        db.scalars(
            select(HistoricalWeather)
            .where(
                HistoricalWeather.taluk_id == taluk.id,
                HistoricalWeather.observed_date.between(start, end),
            )
            .order_by(HistoricalWeather.observed_date)
        )
    )
    expected_days = (end - start).days + 1
    if len(stored) < expected_days * 0.9:
        params = {
            "latitude": taluk.latitude,
            "longitude": taluk.longitude,
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "hourly": (
                "relative_humidity_2m,apparent_temperature,wind_speed_10m,"
                "precipitation"
            ),
            "daily": (
                "temperature_2m_max,temperature_2m_min,precipitation_sum,"
                "wind_speed_10m_max"
            ),
            "timezone": "Asia/Kolkata",
        }
        try:
            payload, stale = await request_json(
                ARCHIVE_URL, params, ARCHIVE_CACHE_TTL_SECONDS
            )
        except HTTPException:
            if not stored:
                raise
            stale = True
        else:
            rows = _aggregate_archive(payload)
            _upsert_history(db, taluk.id, rows)
            stored = list(
                db.scalars(
                    select(HistoricalWeather)
                    .where(
                        HistoricalWeather.taluk_id == taluk.id,
                        HistoricalWeather.observed_date.between(start, end),
                    )
                    .order_by(HistoricalWeather.observed_date)
                )
            )
    else:
        stale = False

    return {
        "taluk": {"slug": taluk.slug, "name": taluk.name, "name_ta": taluk.name_ta},
        "period": {"start": start.isoformat(), "end": end.isoformat()},
        "available_days": len(stored),
        "requested_days": expected_days,
        "data": [
            {
                "date": row.observed_date.isoformat(),
                "temperature_max": row.temperature_max,
                "temperature_min": row.temperature_min,
                "relative_humidity": row.relative_humidity,
                "apparent_temperature": row.apparent_temperature,
                "wind_speed": row.wind_speed,
                "precipitation": row.precipitation,
                "source": row.source,
                "record_type": "observed",
            }
            for row in stored
        ],
        "count": len(stored),
        "source": SOURCE_ARCHIVE,
        "stale": stale,
    }


def _aggregate_archive(payload: dict[str, Any]) -> list[dict[str, Any]]:
    daily = payload.get("daily", {})
    hourly = payload.get("hourly", {})
    dates = daily.get("time", [])
    if not dates or "temperature_2m_max" not in daily:
        raise HTTPException(
            status_code=502, detail="Historical provider returned no daily observations."
        )

    hourly_times = hourly.get("time", [])
    hourly_frame = pd.DataFrame({"time": hourly_times})
    for key in (
        "relative_humidity_2m",
        "apparent_temperature",
        "wind_speed_10m",
        "precipitation",
    ):
        values = hourly.get(key, [])
        if len(values) == len(hourly_times):
            hourly_frame[key] = values
    if not hourly_frame.empty:
        hourly_frame["date"] = hourly_frame["time"].str[:10]
        for key in (
            "relative_humidity_2m",
            "apparent_temperature",
            "wind_speed_10m",
            "precipitation",
        ):
            if key not in hourly_frame:
                hourly_frame[key] = float("nan")
        aggregates = hourly_frame.groupby("date", as_index=True).agg(
            relative_humidity_2m=("relative_humidity_2m", "mean"),
            apparent_temperature=("apparent_temperature", "max"),
            wind_speed_10m=("wind_speed_10m", "max"),
            precipitation_hourly=("precipitation", "sum"),
        )
    else:
        aggregates = pd.DataFrame()

    output = []
    for index, observed_date in enumerate(dates):
        hourly_values = (
            aggregates.loc[observed_date].to_dict()
            if not aggregates.empty and observed_date in aggregates.index
            else {}
        )
        output.append(
            {
                "observed_date": date.fromisoformat(observed_date),
                "temperature_max": _at(daily, "temperature_2m_max", index),
                "temperature_min": _at(daily, "temperature_2m_min", index),
                "relative_humidity": _number(hourly_values.get("relative_humidity_2m")),
                "apparent_temperature": _number(
                    hourly_values.get("apparent_temperature")
                ),
                "wind_speed": _number(
                    _at(daily, "wind_speed_10m_max", index)
                    or hourly_values.get("wind_speed_10m")
                ),
                "precipitation": _number(
                    _at(daily, "precipitation_sum", index)
                    if _at(daily, "precipitation_sum", index) is not None
                    else hourly_values.get("precipitation_hourly")
                ),
                "source": SOURCE_ARCHIVE,
            }
        )
    return output


def _at(data: dict[str, Any], key: str, index: int) -> float | None:
    values = data.get(key, [])
    return _number(values[index]) if index < len(values) else None


def _number(value: Any) -> float | None:
    if value is None or pd.isna(value):
        return None
    return float(value)


def _upsert_history(db: Session, taluk_id: int, rows: list[dict[str, Any]]) -> None:
    if not rows:
        raise HTTPException(
            status_code=502, detail="No historical observations are available for this period."
        )
    values = [{"taluk_id": taluk_id, **row} for row in rows]
    statement = sqlite_insert(HistoricalWeather).values(values)
    update_fields = {
        key: getattr(statement.excluded, key)
        for key in (
            "temperature_max",
            "temperature_min",
            "relative_humidity",
            "apparent_temperature",
            "wind_speed",
            "precipitation",
            "source",
            "retrieved_at",
        )
    }
    db.execute(
        statement.on_conflict_do_update(
            index_elements=["taluk_id", "observed_date"], set_=update_fields
        )
    )
    db.commit()
