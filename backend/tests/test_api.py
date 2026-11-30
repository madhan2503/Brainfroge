import os
from datetime import date, datetime, timedelta, timezone
from unittest.mock import AsyncMock

os.environ["DATABASE_URL"] = "sqlite://"

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.database.session import SessionLocal
from app.main import app
from app.ml import pipeline
from app.models import HistoricalWeather, Taluk, WeatherRecord
from app.services.risk import classify_temperature
from app.services import weather as weather_service


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


def forecast_fixture():
    current_time = "2026-11-25T12:00"
    days = [f"2026-11-{day:02d}" for day in range(25, 30)] + [
        "2026-11-30",
        "2026-12-01",
    ]
    hours = [f"2026-11-25T{hour:02d}:00" for hour in range(24)]
    return {
        "latitude": 11.353,
        "longitude": 77.738,
        "timezone": "Asia/Kolkata",
        "current": {
            "time": current_time,
            "temperature_2m": 32.0,
            "relative_humidity_2m": 52,
            "apparent_temperature": 34.0,
            "weather_code": 2,
            "wind_speed_10m": 8.0,
        },
        "hourly": {
            "time": hours,
            "temperature_2m": [30.0] * 24,
            "relative_humidity_2m": [52] * 24,
            "apparent_temperature": [32.0] * 24,
            "wind_speed_10m": [8.0] * 24,
            "precipitation": [0.0] * 24,
        },
        "daily": {
            "time": days,
            "weather_code": [2] * 7,
            "temperature_2m_max": [34.0] * 7,
            "temperature_2m_min": [22.0] * 7,
            "precipitation_sum": [0.0] * 7,
            "apparent_temperature_max": [35.0] * 7,
            "wind_speed_10m_max": [12.0] * 7,
        },
    }


def test_health_and_seeded_taluk_list(client):
    health = client.get("/api/health")
    response = client.get("/api/taluks")

    assert health.status_code == 200
    assert health.json()["database"] == "connected"
    assert response.status_code == 200
    assert len(response.json()) == 10
    assert {item["slug"] for item in response.json()} >= {
        "erode",
        "modakkurichi",
        "kodumudi",
        "perundurai",
        "bhavani",
        "anthiyur",
        "gobichettipalayam",
        "sathyamangalam",
        "thalavadi",
        "nambiyur",
    }
    assert all(item["boundary_available"] for item in response.json())


def test_forecast_endpoint_returns_provider_data_for_selected_taluk(client, monkeypatch):
    monkeypatch.setattr(
        weather_service,
        "request_json",
        AsyncMock(return_value=(forecast_fixture(), False)),
    )
    response = client.get("/api/weather/forecast?taluk=perundurai")

    assert response.status_code == 200
    result = response.json()
    assert result["taluk"]["slug"] == "perundurai"
    assert result["current"]["temperature_2m"] == 32
    assert len(result["daily"]["time"]) == 7
    assert result["source"] == "Open-Meteo forecast grid"
    with SessionLocal() as db:
        record = db.query(WeatherRecord).filter_by(record_type="current").one()
        assert record.observed_at == datetime(2026, 11, 25, 6, 30)


def test_rolling_temperature_feature_uses_previous_three_day_maximum(client):
    with SessionLocal() as db:
        taluk = db.query(Taluk).filter_by(slug="erode").one()
        features = pipeline.make_features(
            date(2026, 11, 30),
            taluk,
            {},
            [28.0, 41.5, 33.0],
        )
    training_frame = pipeline._feature_frame([
        {
            "taluk_id": 1,
            "observed_date": date(2026, 11, 25) + timedelta(days=offset),
            "temperature_max": temperature,
            "temperature_min": temperature - 10,
            "relative_humidity": 55.0,
            "apparent_temperature": temperature + 1,
            "wind_speed": 9.0,
            "precipitation": 0.0,
            "latitude": 11.35,
            "longitude": 77.74,
        }
        for offset, temperature in enumerate([28.0, 41.5, 33.0, 30.0])
    ])

    assert features.iloc[0]["rolling_3day_temperature_max"] == 41.5
    assert training_frame.iloc[-1]["rolling_3day_temperature_max"] == 41.5


def test_unknown_taluk_and_invalid_prediction_horizon_are_rejected(client):
    unknown = client.get("/api/heat-risk/taluk/not-a-taluk")
    invalid_prediction = client.post(
        "/api/prediction", json={"taluk": "erode", "horizon_days": 2}
    )

    assert unknown.status_code == 404
    assert invalid_prediction.status_code == 422


def test_risk_thresholds_are_explicit_application_bands():
    assert classify_temperature(33.9) == "low"
    assert classify_temperature(34.0) == "moderate"
    assert classify_temperature(37.0) == "high"
    assert classify_temperature(40.0) == "extreme"


def test_random_forest_trains_on_historical_records_and_saves_joblib(client, monkeypatch, tmp_path):
    monkeypatch.setattr(pipeline, "ARTIFACT_DIR", tmp_path)
    with SessionLocal() as db:
        taluk = db.query(Taluk).filter_by(slug="erode").one()
        start = date.today() - timedelta(days=760)
        records = []
        for offset in range(760):
            observed = start + timedelta(days=offset)
            maximum = 30 + 6 * np.sin(2 * np.pi * observed.timetuple().tm_yday / 365.25)
            records.append(
                HistoricalWeather(
                    taluk_id=taluk.id,
                    observed_date=observed,
                    temperature_max=float(maximum),
                    temperature_min=float(maximum - 10),
                    relative_humidity=58.0,
                    apparent_temperature=float(maximum + 1),
                    wind_speed=9.0,
                    precipitation=0.5,
                    source="test observed-history fixture",
                )
            )
        db.add_all(records)
        db.commit()
        training_records = pipeline.training_records(db, taluk)
        model = pipeline.train_model(db, taluk, training_records)

        assert model is not None
        assert model["sample_count"] >= 365
        assert model["evaluation"]["regression"]["mae"] >= 0
        assert model["evaluation"]["classification"]["confusion_matrix"]
        assert (tmp_path / "heat-risk-erode.joblib").is_file()
