import {
  CloudDrizzle,
  CloudSun,
  Droplets,
  Gauge,
  Wind,
} from 'lucide-react'

import { t } from '../i18n'
import type { CurrentWeather, DailyForecast, Language, RiskCategory, RiskSummary, Taluk } from '../types'

function condition(code: number, language: Language) {
  if (code === 0) return language === 'ta' ? 'தெளிவான வானம்' : 'Clear sky'
  if (code <= 2) return language === 'ta' ? 'ஓரளவு மேகமூட்டம்' : 'Partly cloudy'
  if (code === 3) return language === 'ta' ? 'மேகமூட்டம்' : 'Overcast'
  if (code === 45 || code === 48) return language === 'ta' ? 'மூடுபனி' : 'Fog'
  if (code >= 51 && code <= 67) return language === 'ta' ? 'மழை / தூறல்' : 'Rain or drizzle'
  if (code >= 80 && code <= 82) return language === 'ta' ? 'மழைச் சாரல்' : 'Rain showers'
  if (code >= 95) return language === 'ta' ? 'இடியுடன் மழை' : 'Thunderstorm'
  return language === 'ta' ? 'மாறுபடும் வானிலை' : 'Variable conditions'
}

const riskLabels: Record<Language, Record<RiskCategory, string>> = {
  en: { low: 'Low', moderate: 'Moderate', high: 'High', extreme: 'Extreme' },
  ta: { low: 'குறைவு', moderate: 'மிதம்', high: 'அதிகம்', extreme: 'மிக அதிகம்' },
}

interface WeatherCardsProps {
  language: Language
  taluk: Taluk | null
  current: CurrentWeather | null
  daily: DailyForecast | null
  risk: RiskSummary | null
  highestRiskTaluk: string
  error: string
}

export function WeatherCards({ language, taluk, current, daily, risk, highestRiskTaluk, error }: WeatherCardsProps) {
  if (error && !current) {
    return (
      <div className="surface flex min-h-40 flex-col items-center justify-center gap-2 p-6 text-center">
        <CloudSun className="text-slate-400" size={27} />
        <p className="m-0 text-sm text-slate-600">{error}</p>
      </div>
    )
  }
  if (!current || !daily || !risk) {
    return <div className="surface h-40 animate-pulse bg-white" aria-label={t(language, 'loading')} />
  }

  const category = risk.category
  const cards = [
    { label: t(language, 'feels'), value: `${Math.round(current.apparent_temperature)}°`, unit: 'C', icon: Gauge },
    { label: t(language, 'humidity'), value: `${current.relative_humidity_2m}`, unit: '%', icon: Droplets },
    { label: t(language, 'wind'), value: `${Math.round(current.wind_speed_10m)}`, unit: 'km/h', icon: Wind },
    { label: t(language, 'precipitation'), value: `${daily.precipitation_sum[0]?.toFixed(1) ?? '—'}`, unit: 'mm', icon: CloudDrizzle },
  ]

  return (
    <div className="weather-overview-grid">
      <article className="current-weather-card">
        <div className="current-weather-top">
          <span className="eyebrow-light">{t(language, 'current')} · {taluk?.name ?? 'Erode'}</span>
          <span className="live-pill"><i />{t(language, 'liveWeather')}</span>
        </div>
        <div className="temperature-reading">
          <strong>{Math.round(current.temperature_2m)}</strong><sup>°C</sup>
          <CloudSun size={43} className="weather-symbol" strokeWidth={1.5} />
        </div>
        <p className="condition-label">{condition(current.weather_code, language)}</p>
        <div className="current-weather-foot">
          <span>{t(language, 'high')} <b>{Math.round(daily.temperature_2m_max[0])}°</b></span>
          <span>{t(language, 'low')} <b>{Math.round(daily.temperature_2m_min[0])}°</b></span>
          <span>{t(language, 'liveGrid')}</span>
        </div>
      </article>

      <article className="metric-tile risk-summary-tile">
        <div className="metric-heading"><span>{t(language, 'riskLevel')}</span><span className={`risk-badge risk-${category}`}>{riskLabels[language][category]}</span></div>
        <div className="risk-score-row">
          <div className={`risk-icon risk-${category}`}><Gauge size={23} /></div>
          <div><b className="risk-temperature">{risk.temperature_c.toFixed(1)}°C</b><p>{t(language, 'modelSignal')}</p></div>
        </div>
        <p className="risk-explanation">{risk.explanation}</p>
        <small className="highest-risk">{language === 'ta' ? 'அதிக அபாயம்:' : 'Highest risk taluk:'} <b>{highestRiskTaluk || '—'}</b></small>
      </article>

      {cards.map(({ label, value, unit, icon: Icon }) => (
        <article className="metric-tile" key={label}>
          <div className="metric-heading"><span>{label}</span><Icon size={16} className="metric-icon" /></div>
          <div className="metric-value">{value}<small>{unit}</small></div>
          <p className="metric-subtext">{taluk?.name ?? 'Erode'} · {language === 'ta' ? 'நேரடி முன்னறிவிப்பு' : 'Live forecast'}</p>
        </article>
      ))}
    </div>
  )
}
