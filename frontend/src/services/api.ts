import type {
  AlertsResponse,
  CurrentWeatherResponse,
  ForecastResponse,
  PredictionResponse,
  RiskDistribution,
  RiskResponse,
  Taluk,
  TemperatureAnalytics,
} from '../types'

const API_BASE = '/api'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
      signal: init?.signal ?? AbortSignal.timeout(45_000),
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new Error('The server took too long to respond. Please retry.')
    }
    throw new Error('Cannot reach the API. Start the FastAPI backend and try again.')
  }

  const body = await response.json().catch(() => null) as
    | { detail?: string | Array<{ msg?: string }>; error?: string }
    | null
  if (!response.ok) {
    const detail = Array.isArray(body?.detail)
      ? body.detail.map((item) => item.msg).filter(Boolean).join('; ')
      : body?.detail ?? body?.error
    throw new Error(detail || `Request failed (${response.status}).`)
  }
  if (body === null) throw new Error('The API returned an invalid response.')
  return body as T
}

export const api = {
  health: () => request<{ status: string; database: string }>('/health'),
  taluks: () => request<Taluk[]>('/taluks'),
  current: (slug: string) =>
    request<CurrentWeatherResponse>(
      `/weather/current?taluk=${encodeURIComponent(slug)}`,
    ),
  forecast: (slug: string) =>
    request<ForecastResponse>(`/weather/forecast?taluk=${encodeURIComponent(slug)}`),
  talukWeather: (slug: string) =>
    request<ForecastResponse>(`/taluks/${encodeURIComponent(slug)}/weather`),
  heatRisk: () => request<RiskResponse>('/heat-risk/current'),
  selectedRisk: (slug: string) =>
    request<{ taluk: Pick<Taluk, 'slug' | 'name' | 'name_ta'>; risk: RiskResponse['taluks'][number]['risk']; weather: ForecastResponse['current']; generated_at: string; is_official_warning: false }>(
      `/heat-risk/taluk/${encodeURIComponent(slug)}`,
    ),
  historical: (slug: string, start: string, end: string) =>
    request<TemperatureAnalytics>(
      `/analytics/temperature?taluk=${encodeURIComponent(slug)}&start=${start}&end=${end}`,
      { signal: AbortSignal.timeout(90_000) },
    ),
  riskDistribution: () => request<RiskDistribution>('/analytics/risk-distribution'),
  alerts: () => request<AlertsResponse>('/alerts'),
  predict: (slug: string, horizon: 1 | 3 | 7) =>
    request<PredictionResponse>('/prediction', {
      method: 'POST',
      body: JSON.stringify({ taluk: slug, horizon_days: horizon }),
      signal: AbortSignal.timeout(120_000),
    }),
  predictionHistory: (slug: string) =>
    request<{ count: number; predictions: Array<Record<string, unknown>> }>(
      `/prediction/history?taluk=${encodeURIComponent(slug)}`,
    ),
}
