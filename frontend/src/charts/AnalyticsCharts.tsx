import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { t } from '../i18n'
import type { Language, RiskCategory, RiskDistribution, TemperatureAnalytics } from '../types'
import type { DailyForecast, HourlyForecast } from '../types'

const riskColours: Record<RiskCategory, string> = {
  low: '#18a16f',
  moderate: '#e5b338',
  high: '#ed873c',
  extreme: '#dc4d55',
}

interface ChartProps {
  language: Language
}

interface ForecastChartProps extends ChartProps {
  daily: DailyForecast | null
  hourly: HourlyForecast | null
}

export function ForecastChart({ language, daily, hourly }: ForecastChartProps) {
  const hourlyRows = hourly?.time.slice(0, 24).map((time, index) => ({
    label: time.slice(11, 16),
    temperature: hourly.temperature_2m[index],
    feelsLike: hourly.apparent_temperature[index],
  })) ?? []
  const dailyRows = daily?.time.map((day, index) => ({
    label: new Intl.DateTimeFormat(language === 'ta' ? 'ta-IN' : 'en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
    }).format(new Date(`${day}T12:00:00+05:30`)),
    high: daily.temperature_2m_max[index],
    low: daily.temperature_2m_min[index],
    rain: daily.precipitation_sum[index],
  })) ?? []

  return (
    <div className="chart-grid-two">
      <article className="chart-card">
        <div className="chart-title-row"><div><span className="section-kicker">{language === 'ta' ? 'அடுத்த 24 மணி நேரம்' : 'NEXT 24 HOURS'}</span><h3>{language === 'ta' ? 'மணிநேர வெப்பநிலை' : 'Hourly temperature'}</h3></div><span className="chart-unit">°C</span></div>
        {hourlyRows.length ? (
          <div className="chart-area">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hourlyRows} margin={{ top: 10, right: 12, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="#edf0f2" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#8a96a3' }} interval={3} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#8a96a3' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e8ecef', fontSize: 11 }} />
                <Legend verticalAlign="top" height={28} iconType="circle" wrapperStyle={{ fontSize: 10 }} />
                <Line name={t(language, 'high')} dataKey="temperature" stroke="#18a99c" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
                <Line name={t(language, 'feels')} dataKey="feelsLike" stroke="#e7a54a" strokeWidth={1.7} dot={false} strokeDasharray="5 4" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : <EmptyChart language={language} />}
      </article>
      <article className="chart-card">
        <div className="chart-title-row"><div><span className="section-kicker">{language === 'ta' ? 'ஏழு நாள்' : '7-DAY FORECAST'}</span><h3>{language === 'ta' ? 'அதிகபட்ச / குறைந்தபட்சம்' : 'Daily high & low'}</h3></div><span className="chart-unit">°C · mm</span></div>
        {dailyRows.length ? (
          <div className="chart-area">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={dailyRows} margin={{ top: 10, right: 12, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="#edf0f2" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#8a96a3' }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="temperature" tick={{ fontSize: 10, fill: '#8a96a3' }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="rain" orientation="right" tick={{ fontSize: 9, fill: '#8a96a3' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e8ecef', fontSize: 11 }} />
                <Legend verticalAlign="top" height={28} iconType="circle" wrapperStyle={{ fontSize: 10 }} />
                <Bar yAxisId="rain" name={t(language, 'rainfall')} dataKey="rain" fill="#b9dce9" radius={[4, 4, 0, 0]} />
                <Line yAxisId="temperature" name={t(language, 'high')} dataKey="high" stroke="#18a99c" strokeWidth={2.4} dot={{ r: 2 }} />
                <Line yAxisId="temperature" name={t(language, 'low')} dataKey="low" stroke="#e7a54a" strokeWidth={2} dot={{ r: 2 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : <EmptyChart language={language} />}
      </article>
    </div>
  )
}

interface HistoryChartsProps extends ChartProps {
  history: TemperatureAnalytics | null
  error: string
}

export function HistoryCharts({ language, history, error }: HistoryChartsProps) {
  if (error || !history?.data.length) {
    return <EmptyChart language={language} message={error || t(language, 'noHistory')} />
  }
  const observed = history.data.filter((row) => row.temperature_max !== null)
  const rows = observed.map((row) => ({
    date: row.date,
    max: row.temperature_max,
    min: row.temperature_min,
    humidity: row.relative_humidity,
    rainfall: row.precipitation,
  }))
  const monthlyRows = history.monthly.map((row) => ({
    month: new Intl.DateTimeFormat(language === 'ta' ? 'ta-IN' : 'en-IN', {
      month: 'short',
      year: '2-digit',
    }).format(new Date(`${row.month}-15T12:00:00+05:30`)),
    temperature: row.average_max_temperature,
    rainfall: row.rainfall_mm,
  }))
  const historicalRiskRows = history.historical_risk_distribution.map((row) => ({
    ...row,
    label: t(language, row.category === 'low' ? 'lowRisk' : row.category === 'moderate' ? 'moderate' : row.category === 'high' ? 'highRisk' : 'extreme'),
  }))

  return (
    <div className="chart-stack">
      <article className="chart-card">
        <div className="chart-title-row"><div><span className="section-kicker">{t(language, 'observed').toUpperCase()} · {history.count} {language === 'ta' ? 'பதிவுகள்' : 'DAILY RECORDS'}</span><h3>{language === 'ta' ? 'உண்மையான தினசரி வரலாறு' : 'Observed daily temperatures'}</h3></div><span className="source-tag">{history.source}</span></div>
        <div className="chart-area chart-area-tall">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 12, right: 16, bottom: 0, left: -18 }}>
              <CartesianGrid stroke="#edf0f2" strokeDasharray="3 5" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 9, fill: '#8a96a3' }} minTickGap={45} axisLine={false} tickLine={false} />
              <YAxis yAxisId="temperature" tick={{ fontSize: 10, fill: '#8a96a3' }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="rain" orientation="right" tick={{ fontSize: 9, fill: '#8a96a3' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e8ecef', fontSize: 11 }} />
              <Legend verticalAlign="top" height={28} iconType="circle" wrapperStyle={{ fontSize: 10 }} />
              <Line yAxisId="temperature" name={language === 'ta' ? 'அதிகபட்சம் °C' : 'Max °C'} dataKey="max" stroke="#ed873c" strokeWidth={1.8} dot={false} />
              <Line yAxisId="temperature" name={language === 'ta' ? 'குறைந்தபட்சம் °C' : 'Min °C'} dataKey="min" stroke="#18a99c" strokeWidth={1.6} dot={false} />
              <Bar yAxisId="rain" name={t(language, 'rainfall')} dataKey="rainfall" fill="#c6e2eb" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </article>
      <div className="chart-grid-two">
        <article className="chart-card">
          <div className="chart-title-row"><div><span className="section-kicker">{t(language, 'monthly').toUpperCase()}</span><h3>{language === 'ta' ? 'மாதாந்திர சராசரி அதிகபட்சம்' : 'Monthly mean daily high'}</h3></div><span className="chart-unit">°C</span></div>
          <div className="chart-area">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlyRows} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="#edf0f2" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 9, fill: '#8a96a3' }} minTickGap={15} axisLine={false} tickLine={false} />
                <YAxis yAxisId="temperature" tick={{ fontSize: 10, fill: '#8a96a3' }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="rainfall" orientation="right" tick={{ fontSize: 9, fill: '#8a96a3' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e8ecef', fontSize: 11 }} />
                <Legend verticalAlign="top" height={24} iconType="circle" wrapperStyle={{ fontSize: 9 }} />
                <Bar yAxisId="rainfall" dataKey="rainfall" name={t(language, 'rainfall')} fill="#c6e2eb" radius={[4, 4, 0, 0]} />
                <Line yAxisId="temperature" dataKey="temperature" name={t(language, 'high')} stroke="#18a99c" strokeWidth={2} dot={{ r: 2 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="chart-card">
          <div className="chart-title-row"><div><span className="section-kicker">{language === 'ta' ? 'ஈரப்பதம்' : 'HISTORICAL HUMIDITY'}</span><h3>{language === 'ta' ? 'ஈரப்பதப் போக்கு' : 'Daily relative humidity'}</h3></div><span className="chart-unit">%</span></div>
          <div className="chart-area">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="#edf0f2" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 9, fill: '#8a96a3' }} minTickGap={45} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#8a96a3' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e8ecef', fontSize: 11 }} />
                <Line name={t(language, 'humidity')} dataKey="humidity" stroke="#698dc2" strokeWidth={2} dot={false} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="chart-card">
          <div className="chart-title-row"><div><span className="section-kicker">{t(language, 'yearly').toUpperCase()}</span><h3>{language === 'ta' ? 'ஆண்டு வெப்ப ஒப்பீடு' : 'Yearly temperature comparison'}</h3></div><span className="chart-unit">°C</span></div>
          <div className="chart-area">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={history.yearly} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="#edf0f2" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 10, fill: '#8a96a3' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#8a96a3' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e8ecef', fontSize: 11 }} />
                <Legend verticalAlign="top" height={26} iconType="circle" wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="average_max_temperature" name={language === 'ta' ? 'ஆண்டு சராசரி' : 'Mean daily high'} fill="#e7a54a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="maximum_temperature" name={language === 'ta' ? 'ஆண்டு உச்சம்' : 'Annual maximum'} fill="#ed873c" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="chart-card">
          <div className="chart-title-row"><div><span className="section-kicker">{language === 'ta' ? 'வரலாற்று அபாயப் போக்கு' : 'HISTORICAL RISK PATTERNS'}</span><h3>{language === 'ta' ? 'வெப்பநிலை அடிப்படையிலான நாட்கள்' : 'Observed days by app risk band'}</h3></div><span className="chart-unit">{language === 'ta' ? 'நாட்கள்' : 'days'}</span></div>
          <div className="distribution-content">
            <div className="distribution-chart">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={historicalRiskRows} dataKey="count" nameKey="label" innerRadius={45} outerRadius={70} paddingAngle={3} stroke="none">
                    {historicalRiskRows.map((entry) => <Cell key={entry.category} fill={riskColours[entry.category]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e8ecef', fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="distribution-legend">
              {historicalRiskRows.map((entry) => (
                <div key={entry.category}><i style={{ backgroundColor: riskColours[entry.category] }} /><span>{entry.label}</span><b>{entry.count}</b></div>
              ))}
            </div>
          </div>
          <p className="chart-footnote">{language === 'ta' ? 'அனைத்து வரம்புகளும் செயலி உருவாக்கியவை; அதிகாரப்பூர்வ எச்சரிக்கைகள் அல்ல.' : 'Bands use configurable app thresholds; they are not official heat alerts.'}</p>
        </article>
      </div>
    </div>
  )
}

interface DistributionProps extends ChartProps {
  distribution: RiskDistribution | null
  error?: string
}

export function RiskDistributionChart({ language, distribution, error = '' }: DistributionProps) {
  const rows = (distribution?.distribution ?? []).map((item) => ({
    ...item,
    label: t(language, item.category === 'low' ? 'lowRisk' : item.category === 'moderate' ? 'moderate' : item.category === 'high' ? 'highRisk' : 'extreme'),
  }))

  return (
    <article className="chart-card distribution-card">
      <div className="chart-title-row"><div><span className="section-kicker">{t(language, 'riskLevel').toUpperCase()}</span><h3>{t(language, 'riskDistribution')}</h3></div><span className="chart-total">{distribution?.total_taluks ?? 0}<small> / 10</small></span></div>
      {rows.length ? (
        <div className="distribution-content">
          <div className="distribution-chart">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={rows} dataKey="count" nameKey="label" innerRadius={56} outerRadius={83} paddingAngle={3} stroke="none">
                  {rows.map((entry) => <Cell key={entry.category} fill={riskColours[entry.category]} />)}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e8ecef', fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="distribution-legend">
            {rows.map((entry) => (
              <div key={entry.category}><i style={{ backgroundColor: riskColours[entry.category] }} /><span>{entry.label}</span><b>{entry.count}</b></div>
            ))}
          </div>
        </div>
      ) : <EmptyChart language={language} message={error || undefined} />}
      <p className="chart-footnote">{t(language, 'modelSignal')}</p>
    </article>
  )
}

export function EmptyChart({ language, message }: { language: Language; message?: string }) {
  return (
    <div className="chart-empty">
      <span>{message ?? t(language, 'noForecast')}</span>
    </div>
  )
}
