import os
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
FORECAST_URL = os.getenv(
    "OPEN_METEO_FORECAST_URL",
    "https://api.open-meteo.com/v1/forecast",
)
ARCHIVE_URL = os.getenv(
    "OPEN_METEO_ARCHIVE_URL",
    "https://archive-api.open-meteo.com/v1/archive",
)
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./erode_heatwave.db")
ARTIFACT_DIR = PROJECT_ROOT / "artifacts"
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]

RISK_MODERATE_C = float(os.getenv("HEAT_RISK_MODERATE_C", "34"))
RISK_HIGH_C = float(os.getenv("HEAT_RISK_HIGH_C", "37"))
RISK_EXTREME_C = float(os.getenv("HEAT_RISK_EXTREME_C", "40"))
MODEL_MIN_TRAINING_SAMPLES = int(
    os.getenv("MODEL_MIN_TRAINING_SAMPLES", "365")
)

if not RISK_MODERATE_C < RISK_HIGH_C < RISK_EXTREME_C:
    raise ValueError(
        "Heat-risk thresholds must satisfy moderate < high < extreme."
    )
