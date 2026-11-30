# Erode Heat Wave Impact Analysis and Risk Prediction

Academic full-stack prototype for Erode District, Tamil Nadu. The application
combines live forecast-grid data, observed weather history, verified taluk
boundaries, application-generated risk bands and an evaluated Random Forest
experiment.

## Run locally

Use two terminals from `erode-heatwave-ai`.

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --env-file .env
```

The API and interactive OpenAPI docs run at `http://127.0.0.1:8000` and
`http://127.0.0.1:8000/docs`. SQLite is created locally as
`backend/erode_heatwave.db`; no credentials or private keys are required.

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. Vite proxies `/api` requests to the FastAPI
server. Keep both terminals running and allow internet access for Open-Meteo,
OpenStreetMap tiles and web fonts.

Run checks:

```powershell
# backend terminal, from backend\
python -m pytest -q

# frontend terminal, from frontend\
npm run lint
npm run build
```

## Public demo deployment

The root `Dockerfile` builds the Vite frontend and serves it with the FastAPI
backend from one Render web service. Push this directory to a GitHub repository,
then create a Render Blueprint from its `render.yaml`. The service needs no
secret environment variables.

The Blueprint uses Render's free instance for a hackathon demo. It can sleep
when idle, so the first request may take about a minute. Its filesystem is
ephemeral: SQLite history and saved model artifacts can be lost when the
service sleeps, restarts or redeploys. Use persistent storage before relying
on this deployment for durable data.

## Features

- Current conditions and seven-day/hourly Open-Meteo forecast for the selected
  taluk, with data source, update time, stale-data disclosure and retry states.
- The visible dashboard refreshes forecast and risk data every 15 minutes.
  The update-age counter shows time since the API response, not a sensor
  measurement; Open-Meteo may update its forecast grid less often.
- Ten interactive taluks with searchable/selectable OSM administrative
  polygons, map labels, risk-colored boundaries, zoom, drag, reset and
  taluk-specific model-grid weather.
- Historical daily observations from the Open-Meteo Historical Weather API.
  The selected date range is stored in SQLite and charts distinguish observed
  history from forecast and model output.
- Application-generated heat-risk notifications and a current risk summary.
- A Random Forest regressor and classifier trained per taluk on retrieved,
  observed daily weather. The model predicts daily maximum temperature and an
  application risk band for 1, 3 or 7 forecast days.
- Chronological 80/20 hold-out evaluation: MAE, RMSE, R², accuracy, macro
  precision, macro recall, macro F1 and a four-class confusion matrix.
- Trained estimators are saved and reloaded with Joblib under `artifacts/`.
- Responsive, single-scroll React/TypeScript dashboard with anchored section
  navigation, Recharts analytics and a Tamil/English interface.

## Data sources and map accuracy

District and all ten taluk polygons are stored in
`frontend/public/geojson/`. They were retrieved from OpenStreetMap
administrative relations and are attributed under ODbL 1.0; source IDs and
attribution are in `frontend/public/geojson/SOURCES.md`. The map does not
invent polygons. Taluk weather uses the verified relation's geocoded reference
point; Open-Meteo may resolve it to a nearby forecast grid cell, not a local
weather station. Map tiles are © OpenStreetMap contributors.

Current, forecast and historical data are served by Open-Meteo. Historical
archive requests are limited to ten years and the most recent five days are
excluded because finalized observations may not yet be available. Responses
are cached in process to reduce upstream traffic; historical observations,
current weather records, predictions, alerts and model evaluations are stored
in SQLite.

## Prediction and risk limitations

Risk bands are **application-generated**, not official alerts or IMD heat-wave
classifications. Defaults are configurable with `HEAT_RISK_MODERATE_C=34`,
`HEAT_RISK_HIGH_C=37` and `HEAT_RISK_EXTREME_C=40` in `backend/.env`; they
mean low `<34°C`, moderate `34–<37°C`, high `37–<40°C` and extreme `≥40°C`.
Thresholds must remain strictly increasing.

For each taluk, the model uses lagged observed maximum/minimum temperature,
humidity, apparent temperature, wind and rainfall; a rolling three-day maximum;
day of year; and geographic coordinates. It predicts one day ahead and rolls
the predictions forward across the requested forecast window. Classification
targets are derived from the configurable application bands. Model metrics are
chronological hold-out scores, not proof of operational or scientific
validation. Random Forest class vote shares are explicitly uncalibrated.

If sufficient archive data cannot be retrieved, the prediction endpoint marks
the response as a **demonstration** and returns Open-Meteo forecast values;
these values are never presented as machine-learning predictions. If live
weather is also unavailable, the API returns an error rather than fabricated
readings. Follow official IMD and district-administration guidance for safety
decisions.

## API

- `GET /api/health`
- `GET /api/weather/current?taluk=erode`
- `GET /api/weather/forecast?taluk=erode`
- `GET /api/weather/historical?taluk=erode&start=2023-01-01&end=2025-11-25`
- `GET /api/taluks`
- `GET /api/taluks/{taluk_name}/weather`
- `GET /api/heat-risk/current`
- `GET /api/heat-risk/taluk/{taluk_name}`
- `POST /api/prediction` with `{"taluk":"erode","horizon_days":3}`
- `GET /api/prediction/history?taluk=erode`
- `GET /api/analytics/temperature?taluk=erode`
- `GET /api/analytics/risk-distribution`
- `GET /api/alerts`

