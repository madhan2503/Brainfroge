from app.config import RISK_EXTREME_C, RISK_HIGH_C, RISK_MODERATE_C

RISK_LEVELS = ("low", "moderate", "high", "extreme")


def classify_temperature(temperature: float) -> str:
    if temperature >= RISK_EXTREME_C:
        return "extreme"
    if temperature >= RISK_HIGH_C:
        return "high"
    if temperature >= RISK_MODERATE_C:
        return "moderate"
    return "low"


def risk_details(
    temperature: float,
    apparent_temperature: float | None = None,
    humidity: float | None = None,
    rainfall: float | None = None,
) -> dict:
    category = classify_temperature(temperature)
    if category == "extreme":
        precautions = "Follow official weather and local-authority advisories."
    elif category == "high":
        precautions = "Plan outdoor activity carefully; seek shade and take regular breaks."
    elif category == "moderate":
        precautions = "Stay aware of changing weather and keep water available."
    else:
        precautions = "Continue normal monitoring and check local forecasts."

    factors = [
        {
            "name": "Air temperature",
            "value": round(temperature, 1),
            "unit": "°C",
            "contribution": "primary threshold input",
        }
    ]
    if apparent_temperature is not None:
        factors.append(
            {
                "name": "Apparent temperature",
                "value": round(apparent_temperature, 1),
                "unit": "°C",
                "contribution": (
                    "higher than air temperature"
                    if apparent_temperature > temperature
                    else "context"
                ),
            }
        )
    if humidity is not None:
        factors.append(
            {
                "name": "Relative humidity",
                "value": round(humidity, 1),
                "unit": "%",
                "contribution": "context",
            }
        )
    if rainfall is not None:
        factors.append(
            {
                "name": "Forecast precipitation",
                "value": round(rainfall, 1),
                "unit": "mm",
                "contribution": "context",
            }
        )
    return {
        "category": category,
        "temperature_c": round(temperature, 1),
        "thresholds_c": {
            "moderate": RISK_MODERATE_C,
            "high": RISK_HIGH_C,
            "extreme": RISK_EXTREME_C,
        },
        "explanation": (
            f"{category.title()} application risk band from the configured "
            f"temperature threshold and available weather context."
        ),
        "precautions": precautions,
        "factors": factors,
        "source": "Application-generated estimate; not an official warning.",
    }
