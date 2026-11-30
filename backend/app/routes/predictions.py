from datetime import date, datetime, timedelta
from statistics import mean
from typing import Any
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import MODEL_MIN_TRAINING_SAMPLES
from app.database.session import get_db
from app.ml.pipeline import (
    MODEL_VERSION,
    class_vote,
    make_features,
    top_factors,
    train_model,
    training_records,
)
from app.models import HeatRiskPrediction, HistoricalWeather, Taluk
from app.schemas.prediction import PredictionRequest
from app.services.risk import classify_temperature, risk_details
from app.services.taluks import get_taluk
from app.services.weather import get_forecast, get_historical

router = APIRouter(prefix="/api/prediction", tags=["predictions"])
ERODE_TZ = ZoneInfo("Asia/Kolkata")


def _hourly_value_for_date(
    hourly: dict[str, Any], date_string: str, key: str
) -> float | None:
    times = hourly.get("time", [])
    values = hourly.get(key, [])
    selected = [
        float(value)
        for timestamp, value in zip(times, values)
        if timestamp[:10] == date_string and value is not None
    ]
    return mean(selected) if selected else None


def _history_context(db: Session, taluk: Taluk) -> tuple[dict[str, Any], list[float]]:
    rows = list(
        db.scalars(
            select(HistoricalWeather)
            .where(HistoricalWeather.taluk_id == taluk.id)
            .order_by(HistoricalWeather.observed_date.desc())
            .limit(3)
        )
    )
    rows.reverse()
    rolling = [
        float(row.temperature_max)
        for row in rows
        if row.temperature_max is not None
    ]
    latest = rows[-1] if rows else None
    return (
        {
            "temperature_max": latest.temperature_max if latest else None,
            "temperature_min": latest.temperature_min if latest else None,
            "relative_humidity": latest.relative_humidity if latest else None,
            "apparent_temperature": latest.apparent_temperature if latest else None,
            "wind_speed": latest.wind_speed if latest else None,
            "precipitation": latest.precipitation if latest else None,
        },
        rolling,
    )


@router.post("")
async def create_prediction(
    request: PredictionRequest,
    db: Session = Depends(get_db),
) -> dict:
    taluk = get_taluk(db, request.taluk)
    today = datetime.now(ERODE_TZ).date()
    archive_end = today - timedelta(days=5)
    archive_start = archive_end - timedelta(days=5 * 365)
    await get_historical(db, taluk, archive_start, archive_end)

    records = training_records(db, taluk)
    model_data = train_model(db, taluk, records)
    forecast = await get_forecast(db, taluk)
    daily = forecast["daily"]
    dates = daily["time"][: request.horizon_days]
    predictions = []

    if model_data is None:
        for index, forecast_date in enumerate(dates):
            temperature = float(daily["temperature_2m_max"][index])
            risk = risk_details(
                temperature,
                float(daily.get("apparent_temperature_max", [temperature] * len(dates))[index]),
            )
            prediction = {
                "date": forecast_date,
                "predicted_temperature_c": round(temperature, 1),
                "risk_category": classify_temperature(temperature),
                "tree_vote_share": None,
                "probability_note": None,
                "factors": risk["factors"],
                "source": "Open-Meteo forecast used for a labelled demonstration fallback.",
            }
            predictions.append(prediction)
            db.add(
                HeatRiskPrediction(
                    taluk_id=taluk.id,
                    predicted_for=date.fromisoformat(forecast_date),
                    predicted_temperature=temperature,
                    category=prediction["risk_category"],
                    probability=None,
                    model_version="demo-open-meteo-fallback",
                    factors=prediction["factors"],
                    source=prediction["source"],
                )
            )
        db.commit()
        return {
            "taluk": {"slug": taluk.slug, "name": taluk.name},
            "horizon_days": request.horizon_days,
            "prediction_type": "demonstration",
            "is_demonstration": True,
            "training_samples": len(records),
            "required_training_samples": MODEL_MIN_TRAINING_SAMPLES,
            "model_evaluation": None,
            "prediction_note": (
                "Insufficient historical samples for a validated model. "
                "Temperatures below are Open-Meteo forecast values, not ML predictions."
            ),
            "predictions": predictions,
        }

    current = forecast["current"]
    previous, rolling_maxima = _history_context(db, taluk)
    if not rolling_maxima:
        rolling_maxima = [float(current["temperature_2m"])] * 3
    previous.update(
        {
            "temperature_max": float(current["temperature_2m"]),
            "temperature_min": previous.get("temperature_min")
            or float(current["temperature_2m"]),
            "relative_humidity": float(current["relative_humidity_2m"]),
            "apparent_temperature": float(current["apparent_temperature"]),
            "wind_speed": float(current["wind_speed_10m"]),
        }
    )

    for index, forecast_date in enumerate(dates):
        features = make_features(date.fromisoformat(forecast_date), taluk, previous, rolling_maxima)
        temperature = float(model_data["regressor"].predict(features)[0])
        class_prediction = class_vote(model_data, features)
        category = class_prediction["category"]
        factors = top_factors(model_data, features)
        prediction = {
            "date": forecast_date,
            "predicted_temperature_c": round(temperature, 1),
            "risk_category": category,
            "tree_vote_share": class_prediction["tree_vote_share"],
            "probability_note": class_prediction["note"],
            "factors": factors,
            "source": "Random Forest trained on observed Open-Meteo archive records.",
        }
        predictions.append(prediction)
        db.add(
            HeatRiskPrediction(
                taluk_id=taluk.id,
                predicted_for=date.fromisoformat(forecast_date),
                predicted_temperature=temperature,
                category=category,
                probability=class_prediction["tree_vote_share"],
                model_version=MODEL_VERSION,
                factors=factors,
                source=prediction["source"],
            )
        )

        day_min = float(daily["temperature_2m_min"][index])
        day_max = float(daily["temperature_2m_max"][index])
        previous = {
            "temperature_max": temperature,
            "temperature_min": day_min,
            "relative_humidity": _hourly_value_for_date(
                forecast["hourly"], forecast_date, "relative_humidity_2m"
            )
            or float(current["relative_humidity_2m"]),
            "apparent_temperature": _hourly_value_for_date(
                forecast["hourly"], forecast_date, "apparent_temperature"
            )
            or day_max,
            "wind_speed": _hourly_value_for_date(
                forecast["hourly"], forecast_date, "wind_speed_10m"
            )
            or float(current["wind_speed_10m"]),
            "precipitation": float(daily["precipitation_sum"][index]),
        }
        rolling_maxima.append(temperature)
    db.commit()
    return {
        "taluk": {"slug": taluk.slug, "name": taluk.name},
        "horizon_days": request.horizon_days,
        "prediction_type": "random_forest",
        "is_demonstration": False,
        "training_samples": model_data["sample_count"],
        "required_training_samples": MODEL_MIN_TRAINING_SAMPLES,
        "model_version": MODEL_VERSION,
        "model_evaluation": model_data["evaluation"],
        "prediction_note": (
            "Predicted temperatures are model outputs. Risk labels use configurable "
            "application thresholds, not official IMD warnings."
        ),
        "predictions": predictions,
    }


@router.get("/history")
def prediction_history(
    taluk: str | None = Query(default=None),
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
) -> dict:
    statement = select(HeatRiskPrediction).order_by(
        HeatRiskPrediction.generated_at.desc()
    )
    if taluk:
        selected = get_taluk(db, taluk)
        statement = statement.where(HeatRiskPrediction.taluk_id == selected.id)
    rows = list(db.scalars(statement.limit(limit)))
    names = {
        item.id: item.name
        for item in db.scalars(select(Taluk))
    }
    return {
        "count": len(rows),
        "predictions": [
            {
                "taluk": names.get(row.taluk_id, "Unknown"),
                "predicted_for": row.predicted_for.isoformat(),
                "generated_at": row.generated_at.isoformat() + "Z",
                "temperature_c": row.predicted_temperature,
                "risk_category": row.category,
                "tree_vote_share": row.probability,
                "model_version": row.model_version,
                "factors": row.factors,
                "source": row.source,
            }
            for row in rows
        ],
    }
