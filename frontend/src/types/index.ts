export type Language = 'en' | 'ta'

export type RiskCategory = 'low' | 'moderate' | 'high' | 'extreme'

export interface Taluk {
  id: number
  slug: string
  name: string
  name_ta: string
  latitude: number
  longitude: number
  osm_relation: number
  boundary_available: boolean
  boundary_source: string
}

export interface CurrentWeather {
  time: string
  temperature_2m: number
  relative_humidity_2m: number
  apparent_temperature: number
  weather_code: number
  wind_speed_10m: number
}

export interface DailyForecast {
  time: string[]
  weather_code: number[]
  temperature_2m_max: number[]
  temperature_2m_min: number[]
  precipitation_sum: number[]
  apparent_temperature_max?: number[]
}

export interface HourlyForecast {
  time: string[]
  temperature_2m: number[]
  relative_humidity_2m: number[]
  apparent_temperature: number[]
  wind_speed_10m: number[]
  precipitation: number[]
}

export interface ForecastResponse {
  taluk: Pick<Taluk, 'slug' | 'name' | 'name_ta'>
  location: { latitude: number; longitude: number }
  current: CurrentWeather
  hourly: HourlyForecast
  daily: DailyForecast
  timezone: string
  last_updated: string
  source: string
  stale: boolean
}

export interface CurrentWeatherResponse {
  taluk: Pick<Taluk, 'slug' | 'name' | 'name_ta'>
  location: { latitude: number; longitude: number }
  current: CurrentWeather
  last_updated: string
  source: string
  stale: boolean
}

export interface RiskSummary {
  category: RiskCategory
  temperature_c: number
  thresholds_c: { moderate: number; high: number; extreme: number }
  explanation: string
  precautions: string
  factors: Array<{ name: string; value: number; unit?: string; contribution?: string }>
  source: string
}

export interface TalukRisk {
  taluk: Pick<Taluk, 'slug' | 'name' | 'name_ta'>
  location: { latitude: number; longitude: number }
  current: CurrentWeather
  risk: RiskSummary
  last_updated: string
  weather_source: string
  stale: boolean
  unavailable_taluks: string[]
}

export interface RiskResponse {
  generated_at: string
  source: string
  is_official_warning: false
  highest_risk_taluk: string
  unavailable_taluks: string[]
  taluks: TalukRisk[]
}

export interface HistoricalRow {
  date: string
  temperature_max: number | null
  temperature_min: number | null
  relative_humidity: number | null
  apparent_temperature: number | null
  wind_speed: number | null
  precipitation: number | null
  source: string
  record_type: 'observed'
}

export interface TemperatureAnalytics {
  taluk: Pick<Taluk, 'slug' | 'name' | 'name_ta'>
  period: { start: string; end: string }
  data: HistoricalRow[]
  count: number
  available_days: number
  requested_days: number
  source: string
  stale: boolean
  monthly: Array<{ month: string; average_max_temperature: number; rainfall_mm: number }>
  yearly: Array<{ year: string; average_max_temperature: number; maximum_temperature: number }>
  historical_risk_distribution: Array<{ category: RiskCategory; count: number }>
}

export interface HeatAlert {
  taluk: Pick<Taluk, 'slug' | 'name' | 'name_ta'>
  level: RiskCategory
  title: string
  reason: string
  temperature_c: number
  valid_for: string
  created_at: string
  expires_at: string
  precautions: string
  source: string
  is_official_warning: false
}

export interface PredictionDay {
  date: string
  predicted_temperature_c: number
  risk_category: RiskCategory
  tree_vote_share: number | null
  probability_note: string | null
  factors: Array<{ name: string; value: number | null; importance?: number; unit?: string }>
  source: string
}

export interface PredictionResponse {
  taluk: Pick<Taluk, 'slug' | 'name'>
  horizon_days: 1 | 3 | 7
  prediction_type: 'demonstration' | 'random_forest'
  is_demonstration: boolean
  training_samples: number
  required_training_samples: number
  model_version?: string
  model_evaluation: {
    regression: { mae: number; rmse: number; r2: number | null }
    classification: {
      accuracy: number
      precision_macro: number
      recall_macro: number
      f1_macro: number
      labels: string[]
      confusion_matrix: number[][]
    }
    test_period_start: string
    test_samples: number
    train_samples: number
    method: string
  } | null
  prediction_note: string
  predictions: PredictionDay[]
}

export interface AlertsResponse {
  generated_at: string
  data_source: string
  unavailable_taluks: string[]
  alerts: HeatAlert[]
}

export interface RiskDistribution {
  generated_at: string
  source: string
  is_official_warning: false
  total_taluks: number
  unavailable_taluks: string[]
  distribution: Array<{ category: RiskCategory; count: number }>
}

export interface BoundaryFeature {
  type: 'Feature'
  properties: { slug: string; name: string; name_ta?: string; latitude?: number; longitude?: number }
  geometry: GeoJSON.Geometry
}

export interface BoundaryCollection {
  type: 'FeatureCollection'
  features: BoundaryFeature[]
}
