from datetime import date
from math import cos, isfinite, pi, sin
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
)
from sklearn.pipeline import Pipeline
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import (
    ARTIFACT_DIR,
    MODEL_MIN_TRAINING_SAMPLES,
    RISK_EXTREME_C,
    RISK_HIGH_C,
    RISK_MODERATE_C,
)
from app.models import HistoricalWeather, ModelEvaluation, Taluk
from app.services.risk import RISK_LEVELS, classify_temperature

MODEL_VERSION = "erode-rf-v2"
FEATURES = [
    "lag_temperature_max",
    "lag_temperature_min",
    "lag_relative_humidity",
    "lag_apparent_temperature",
    "lag_wind_speed",
    "lag_precipitation",
    "rolling_3day_temperature_max",
    "day_of_year_sin",
    "day_of_year_cos",
    "latitude",
    "longitude",
]
_model_cache: dict[str, tuple[int, dict[str, Any]]] = {}


def _feature_frame(records: list[dict[str, Any]]) -> pd.DataFrame:
    frame = pd.DataFrame(records)
    if frame.empty:
        return frame
    frame["observed_date"] = pd.to_datetime(frame["observed_date"])
    frame = frame.sort_values(["taluk_id", "observed_date"]).reset_index(drop=True)
    groups = frame.groupby("taluk_id", sort=False)
    for source, target in (
        ("temperature_max", "lag_temperature_max"),
        ("temperature_min", "lag_temperature_min"),
        ("relative_humidity", "lag_relative_humidity"),
        ("apparent_temperature", "lag_apparent_temperature"),
        ("wind_speed", "lag_wind_speed"),
        ("precipitation", "lag_precipitation"),
    ):
        frame[target] = groups[source].shift(1)
    frame["rolling_3day_temperature_max"] = groups["temperature_max"].transform(
        lambda values: values.shift(1).rolling(window=3, min_periods=3).max()
    )
    day_of_year = frame["observed_date"].dt.day_of_year
    frame["day_of_year_sin"] = np.sin(2 * pi * day_of_year / 365.25)
    frame["day_of_year_cos"] = np.cos(2 * pi * day_of_year / 365.25)
    frame["target_temperature"] = frame["temperature_max"]
    frame["target_risk"] = frame["target_temperature"].map(classify_temperature)
    frame = frame.dropna(
        subset=["target_temperature", "lag_temperature_max", "rolling_3day_temperature_max"]
    )
    return frame


def training_records(db: Session, taluk: Taluk) -> list[dict[str, Any]]:
    rows = list(
        db.scalars(
            select(HistoricalWeather)
            .where(HistoricalWeather.taluk_id == taluk.id)
            .order_by(HistoricalWeather.observed_date)
        )
    )
    return [
        {
            "taluk_id": taluk.id,
            "observed_date": row.observed_date,
            "temperature_max": row.temperature_max,
            "temperature_min": row.temperature_min,
            "relative_humidity": row.relative_humidity,
            "apparent_temperature": row.apparent_temperature,
            "wind_speed": row.wind_speed,
            "precipitation": row.precipitation,
            "latitude": taluk.latitude,
            "longitude": taluk.longitude,
        }
        for row in rows
        if row.temperature_max is not None
    ]


def train_model(
    db: Session, taluk: Taluk, records: list[dict[str, Any]]
) -> dict[str, Any] | None:
    frame = _feature_frame(records)
    samples = len(frame)
    if samples < MODEL_MIN_TRAINING_SAMPLES:
        return None

    cached = _model_cache.get(taluk.slug)
    if cached and cached[0] == samples:
        return cached[1]

    artifact_path = ARTIFACT_DIR / f"heat-risk-{taluk.slug}.joblib"
    if artifact_path.is_file():
        saved_model = joblib.load(artifact_path)
        if (
            saved_model.get("version") == MODEL_VERSION
            and saved_model.get("sample_count") == samples
        ):
            _model_cache[taluk.slug] = (samples, saved_model)
            return saved_model

    unique_dates = np.sort(frame["observed_date"].unique())
    split_index = max(1, min(len(unique_dates) - 1, int(len(unique_dates) * 0.8)))
    split_date = unique_dates[split_index]
    train_mask = frame["observed_date"] < split_date
    test_mask = ~train_mask
    if train_mask.sum() < MODEL_MIN_TRAINING_SAMPLES * 0.7 or not test_mask.any():
        return None

    x_train = frame.loc[train_mask, FEATURES]
    x_test = frame.loc[test_mask, FEATURES]
    y_train = frame.loc[train_mask, "target_temperature"]
    y_test = frame.loc[test_mask, "target_temperature"]
    risk_train = frame.loc[train_mask, "target_risk"]
    risk_test = frame.loc[test_mask, "target_risk"]

    regressor = Pipeline(
        [
            ("imputer", SimpleImputer(strategy="median")),
            (
                "model",
                RandomForestRegressor(
                    n_estimators=160,
                    min_samples_leaf=2,
                    max_features=0.85,
                    random_state=42,
                    n_jobs=-1,
                ),
            ),
        ]
    )
    classifier = Pipeline(
        [
            ("imputer", SimpleImputer(strategy="median")),
            (
                "model",
                RandomForestClassifier(
                    n_estimators=160,
                    min_samples_leaf=2,
                    max_features=0.85,
                    class_weight="balanced_subsample",
                    random_state=42,
                    n_jobs=-1,
                ),
            ),
        ]
    )
    regressor.fit(x_train, y_train)
    classifier.fit(x_train, risk_train)
    predicted_temperature = regressor.predict(x_test)
    predicted_risk = classifier.predict(x_test)

    regression_metrics = {
        "mae": float(mean_absolute_error(y_test, predicted_temperature)),
        "rmse": float(np.sqrt(mean_squared_error(y_test, predicted_temperature))),
        "r2": _finite_metric(r2_score(y_test, predicted_temperature)),
    }
    classification_metrics = {
        "accuracy": float(accuracy_score(risk_test, predicted_risk)),
        "precision_macro": float(
            precision_score(risk_test, predicted_risk, average="macro", zero_division=0)
        ),
        "recall_macro": float(
            recall_score(risk_test, predicted_risk, average="macro", zero_division=0)
        ),
        "f1_macro": float(
            f1_score(risk_test, predicted_risk, average="macro", zero_division=0)
        ),
        "labels": list(RISK_LEVELS),
        "confusion_matrix": confusion_matrix(
            risk_test, predicted_risk, labels=list(RISK_LEVELS)
        ).tolist(),
    }
    feature_importances = dict(
        zip(FEATURES, classifier.named_steps["model"].feature_importances_)
    )
    evaluation = {
        "regression": regression_metrics,
        "classification": classification_metrics,
        "test_period_start": str(split_date)[:10],
        "test_samples": int(test_mask.sum()),
        "train_samples": int(train_mask.sum()),
        "risk_thresholds_c": {
            "moderate": RISK_MODERATE_C,
            "high": RISK_HIGH_C,
            "extreme": RISK_EXTREME_C,
        },
        "method": "Chronological 80/20 hold-out; labels use configurable app thresholds.",
    }
    model_data = {
        "regressor": regressor,
        "classifier": classifier,
        "features": FEATURES,
        "feature_importances": feature_importances,
        "evaluation": evaluation,
        "sample_count": samples,
        "version": MODEL_VERSION,
    }
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(model_data, artifact_path)
    db.add(
        ModelEvaluation(
            taluk_id=taluk.id,
            sample_count=samples,
            model_version=MODEL_VERSION,
            metrics=evaluation,
            training_source="Open-Meteo Historical Weather API",
        )
    )
    db.commit()
    _model_cache[taluk.slug] = (samples, model_data)
    return model_data


def make_features(
    target_date: date,
    taluk: Taluk,
    previous: dict[str, Any],
    rolling_maxima: list[float],
) -> pd.DataFrame:
    day = target_date.timetuple().tm_yday
    values = {
        "lag_temperature_max": previous.get("temperature_max"),
        "lag_temperature_min": previous.get("temperature_min"),
        "lag_relative_humidity": previous.get("relative_humidity"),
        "lag_apparent_temperature": previous.get("apparent_temperature"),
        "lag_wind_speed": previous.get("wind_speed"),
        "lag_precipitation": previous.get("precipitation"),
        "rolling_3day_temperature_max": (
            float(np.max(rolling_maxima[-3:])) if len(rolling_maxima) >= 3 else None
        ),
        "day_of_year_sin": sin(2 * pi * day / 365.25),
        "day_of_year_cos": cos(2 * pi * day / 365.25),
        "latitude": taluk.latitude,
        "longitude": taluk.longitude,
    }
    return pd.DataFrame([values], columns=FEATURES)


def top_factors(model_data: dict[str, Any], features: pd.DataFrame) -> list[dict[str, Any]]:
    ranked = sorted(
        model_data["feature_importances"].items(), key=lambda item: item[1], reverse=True
    )[:4]
    row = features.iloc[0].to_dict()
    return [
        {
            "name": name.replace("_", " "),
            "value": round(float(row[name]), 2) if pd.notna(row[name]) else None,
            "importance": round(float(importance), 4),
        }
        for name, importance in ranked
    ]


def class_vote(model_data: dict[str, Any], features: pd.DataFrame) -> dict[str, Any]:
    classifier = model_data["classifier"]
    probabilities = classifier.predict_proba(features)[0]
    classes = classifier.classes_
    index = int(np.argmax(probabilities))
    return {
        "category": str(classes[index]),
        "tree_vote_share": round(float(probabilities[index]), 4),
        "note": "Uncalibrated random-forest tree vote share; not a calibrated probability.",
    }


def _finite_metric(value: float) -> float | None:
    result = float(value)
    return result if isfinite(result) else None
