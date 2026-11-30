from datetime import date, datetime, timezone

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


def utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Taluk(Base):
    __tablename__ = "taluks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(60), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)
    name_ta: Mapped[str] = mapped_column(String(100))
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    osm_relation: Mapped[int] = mapped_column(Integer, unique=True)
    boundary_verified: Mapped[bool] = mapped_column(Boolean, default=True)
    boundary_source: Mapped[str] = mapped_column(String(120), default="OpenStreetMap")


class WeatherRecord(Base):
    __tablename__ = "weather_records"
    __table_args__ = (
        UniqueConstraint(
            "taluk_id", "observed_at", "record_type", name="uq_weather_record"
        ),
        Index("ix_weather_taluk_time", "taluk_id", "observed_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    taluk_id: Mapped[int] = mapped_column(ForeignKey("taluks.id"), index=True)
    observed_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    record_type: Mapped[str] = mapped_column(String(20), default="current")
    source: Mapped[str] = mapped_column(String(80), default="Open-Meteo")
    payload: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now_naive)


class HistoricalWeather(Base):
    __tablename__ = "historical_weather"
    __table_args__ = (
        UniqueConstraint("taluk_id", "observed_date", name="uq_historical_taluk_date"),
        Index("ix_historical_taluk_date", "taluk_id", "observed_date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    taluk_id: Mapped[int] = mapped_column(ForeignKey("taluks.id"), index=True)
    observed_date: Mapped[date] = mapped_column(Date, index=True)
    temperature_max: Mapped[float | None] = mapped_column(Float)
    temperature_min: Mapped[float | None] = mapped_column(Float)
    relative_humidity: Mapped[float | None] = mapped_column(Float)
    apparent_temperature: Mapped[float | None] = mapped_column(Float)
    wind_speed: Mapped[float | None] = mapped_column(Float)
    precipitation: Mapped[float | None] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(80), default="Open-Meteo Archive")
    retrieved_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now_naive)


class HeatRiskPrediction(Base):
    __tablename__ = "heat_risk_predictions"
    __table_args__ = (
        Index("ix_prediction_taluk_date", "taluk_id", "predicted_for"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    taluk_id: Mapped[int] = mapped_column(ForeignKey("taluks.id"), index=True)
    predicted_for: Mapped[date] = mapped_column(Date, index=True)
    generated_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now_naive)
    predicted_temperature: Mapped[float] = mapped_column(Float)
    category: Mapped[str] = mapped_column(String(20))
    probability: Mapped[float | None] = mapped_column(Float)
    model_version: Mapped[str] = mapped_column(String(80))
    factors: Mapped[list] = mapped_column(JSON, default=list)
    source: Mapped[str] = mapped_column(String(100))


class Alert(Base):
    __tablename__ = "alerts"
    __table_args__ = (Index("ix_alert_taluk_created", "taluk_id", "created_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    taluk_id: Mapped[int] = mapped_column(ForeignKey("taluks.id"), index=True)
    category: Mapped[str] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(String(160))
    reason: Mapped[str] = mapped_column(String(500))
    temperature: Mapped[float] = mapped_column(Float)
    valid_for: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now_naive)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    source: Mapped[str] = mapped_column(
        String(100), default="Application-generated risk notification"
    )


class ModelEvaluation(Base):
    __tablename__ = "model_evaluations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    taluk_id: Mapped[int | None] = mapped_column(ForeignKey("taluks.id"), index=True)
    trained_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now_naive)
    sample_count: Mapped[int] = mapped_column(Integer)
    model_version: Mapped[str] = mapped_column(String(80))
    metrics: Mapped[dict] = mapped_column(JSON)
    training_source: Mapped[str] = mapped_column(String(120))
