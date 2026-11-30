import { lazy, Suspense, useEffect, useState } from 'react'
import { ArrowUpRight, Database, MapPinned, ShieldAlert } from 'lucide-react'

import { AlertsPanel } from '../components/AlertsPanel'
import { Header } from '../components/Header'
import { HistoricalPanel } from '../components/HistoricalPanel'
import { PredictionPanel } from '../components/PredictionPanel'
import { Sidebar } from '../components/Sidebar'
import { WeatherCards } from '../components/WeatherCards'
import { useDashboardData } from '../hooks/useDashboardData'
import { t } from '../i18n'
import type { Language, RiskCategory } from '../types'

const ForecastChart = lazy(() => import('../charts/AnalyticsCharts').then((module) => ({ default: module.ForecastChart })))
const RiskDistributionChart = lazy(() => import('../charts/AnalyticsCharts').then((module) => ({ default: module.RiskDistributionChart })))
const TalukMap = lazy(() => import('../maps/TalukMap').then((module) => ({ default: module.TalukMap })))

const riskLabels: Record<Language, Record<RiskCategory, string>> = {
  en: { low: 'Low', moderate: 'Moderate', high: 'High', extreme: 'Extreme' },
  ta: { low: 'குறைவு', moderate: 'மிதம்', high: 'அதிகம்', extreme: 'மிக அதிகம்' },
}

export function DashboardPage() {
  const [language, setLanguage] = useState<Language>('en')
  const [selectedSlug, setSelectedSlug] = useState('erode')
  const [activeSection, setActiveSection] = useState('overview')
  const data = useDashboardData(selectedSlug)
  const selectedName = language === 'ta'
    ? data.selectedTaluk?.name_ta ?? 'ஈரோடு'
    : data.selectedTaluk?.name ?? 'Erode'

  useEffect(() => {
    if (!('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0]
      if (visible) setActiveSection(visible.target.id)
    }, { rootMargin: '-15% 0px -70% 0px', threshold: [0, .2, .5] })
    document.querySelectorAll('main [data-dashboard-section]').forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [])

  return (
    <div className="app-shell">
      <Sidebar language={language} activeSection={activeSection} />
      <main className="dashboard-main">
        <Header
          language={language}
          selectedName={selectedName}
          lastUpdated={data.lastUpdated}
          refreshing={data.refreshing}
          onRefresh={() => void data.refresh()}
          onLanguageChange={() => setLanguage((current) => current === 'en' ? 'ta' : 'en')}
        />
        <div className="dashboard-content" id="page-content">
          <section id="overview" data-dashboard-section className="welcome-section">
            <div>
              <div className="eyebrow"><span className="eyebrow-dot" />{t(language, 'district')}</div>
              <h1 className="font-heading">{t(language, 'overviewTitle')}</h1>
              <p>{t(language, 'overviewCopy')}</p>
            </div>
            <div className="overview-date-card">
              <span className="overview-sun">☀</span>
              <div>
                <small>{language === 'ta' ? 'உள்ளூர் நேரம்' : 'ERODE LOCAL TIME'}</small>
                <b>{data.forecast ? new Intl.DateTimeFormat(language === 'ta' ? 'ta-IN' : 'en-IN', {
                  timeZone: 'Asia/Kolkata',
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                }).format(new Date(data.forecast.last_updated)) : '—'}</b>
                <small>{t(language, 'liveGrid')}</small>
              </div>
            </div>
          </section>

          {data.error && (
            <div className="page-error" role="alert">
              <ShieldAlert size={18} />
              <span>{data.error}</span>
              <button type="button" onClick={() => void data.refresh()}>{t(language, 'retry')}</button>
            </div>
          )}
          {data.loading && <div className="loading-banner"><span className="loading-pulse" />{t(language, 'loading')}</div>}

          <section className="page-section" data-dashboard-section id="live-monitoring">
            <div className="section-row-heading">
              <div><div className="section-kicker">{t(language, 'liveWeather')}</div><h2>{language === 'ta' ? 'உள்ளூர் வானிலை விவரங்கள்' : 'Local weather conditions'}</h2></div>
              <span className="source-tag"><Database size={13} />{data.forecast?.source ?? 'Open-Meteo'}</span>
            </div>
            <WeatherCards
              language={language}
              taluk={data.selectedTaluk}
              current={data.forecast?.current ?? null}
              daily={data.forecast?.daily ?? null}
              risk={data.selectedRisk?.risk ?? null}
              highestRiskTaluk={data.riskOverview?.highest_risk_taluk ?? ''}
              error={data.error}
            />
            <p className="data-cadence-note">{t(language, 'forecastCadence')}</p>
            {data.forecast?.stale && <p className="partial-data-note">{language === 'ta' ? 'இணைப்பு சிக்கல்: கடைசியாகச் சேமித்த வானிலைத் தரவு காட்டப்படுகிறது.' : 'Connection issue: showing the last cached weather response.'}</p>}
            <section className="surface recent-updates">
              <div className="section-heading">
                <div>
                  <div className="section-kicker">{t(language, 'liveWeather')}</div>
                  <h2>{language === 'ta' ? 'சமீபத்திய வானிலைப் புதுப்பிப்புகள்' : 'Latest weather updates'}</h2>
                  <p>{language === 'ta' ? 'பத்து வட்டங்களுக்குமான Open-Meteo தற்போதைய தரவு.' : 'Current Open-Meteo forecast-grid readings for all ten taluks.'}</p>
                </div>
              </div>
              {data.riskOverview ? (
                <>
                  {data.riskOverview.unavailable_taluks.length > 0 && (
                    <p className="partial-data-note">{t(language, 'dataPartial')} {data.riskOverview.unavailable_taluks.join(', ')}</p>
                  )}
                  <div className="recent-updates-table-wrap">
                    <table className="recent-updates-table">
                      <thead>
                        <tr>
                          <th>{language === 'ta' ? 'வட்டம்' : 'Taluk'}</th>
                          <th>{t(language, 'current')}</th>
                          <th>{t(language, 'feels')}</th>
                          <th>{t(language, 'riskLevel')}</th>
                          <th>{t(language, 'updated')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.riskOverview.taluks.map((item) => (
                          <tr key={item.taluk.slug}>
                            <th scope="row">{language === 'ta' ? item.taluk.name_ta : item.taluk.name}</th>
                            <td data-label={t(language, 'current')}>{item.current.temperature_2m.toFixed(1)}°C</td>
                            <td data-label={t(language, 'feels')}>{item.current.apparent_temperature.toFixed(1)}°C</td>
                            <td data-label={t(language, 'riskLevel')}><span className={`risk-badge risk-${item.risk.category}`}>{riskLabels[language][item.risk.category]}</span></td>
                            <td data-label={t(language, 'updated')}>{new Intl.DateTimeFormat(language === 'ta' ? 'ta-IN' : 'en-IN', {
                              timeZone: 'Asia/Kolkata',
                              hour: '2-digit',
                              minute: '2-digit',
                            }).format(new Date(item.last_updated))} IST</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="chart-empty">{data.riskOverviewError || t(language, 'loading')}</div>
              )}
            </section>
            <Suspense fallback={<div className="chart-empty">{t(language, 'loading')}</div>}>
              <ForecastChart language={language} daily={data.forecast?.daily ?? null} hourly={data.forecast?.hourly ?? null} />
            </Suspense>
          </section>

          <section className="page-section" data-dashboard-section id="heat-risk-map">
            <Suspense fallback={<div className="surface chart-empty">{t(language, 'loading')}</div>}>
              <TalukMap
                language={language}
                taluks={data.taluks}
                selectedSlug={selectedSlug}
                risks={data.riskOverview}
                selectedRisk={data.selectedCurrentRisk}
                onSelect={setSelectedSlug}
              />
            </Suspense>
          </section>

          <section className="page-section" data-dashboard-section id="ai-prediction">
            <Suspense fallback={<div className="surface chart-empty">{t(language, 'loading')}</div>}>
              <PredictionPanel language={language} selectedSlug={selectedSlug} />
            </Suspense>
          </section>

          <section className="page-section" data-dashboard-section id="historical-analysis">
            <Suspense fallback={<div className="surface chart-empty">{t(language, 'loading')}</div>}>
              <HistoricalPanel
                language={language}
                history={data.history}
                error={data.historyError}
                onApply={data.loadHistory}
              />
            </Suspense>
          </section>

          <section className="page-section risk-overview-grid" data-dashboard-section id="risk-alerts">
            <div>
              <section className="surface risk-distribution-section" aria-label={t(language, 'riskDistribution')}>
                <Suspense fallback={<div className="chart-empty">{t(language, 'loading')}</div>}>
                  <RiskDistributionChart language={language} distribution={data.riskDistribution} error={data.distributionError} />
                </Suspense>
              </section>
              <div className="risk-note-card">
                <span><MapPinned size={16} /></span>
                <p>{t(language, 'sourceDisclaimer')}</p>
              </div>
            </div>
            <Suspense fallback={<div className="surface chart-empty">{t(language, 'loading')}</div>}>
              <AlertsPanel language={language} data={data.alerts} error={data.alertsError} />
            </Suspense>
          </section>

          <section className="page-section surface about-section" data-dashboard-section id="about-project">
            <div className="section-heading">
              <div><div className="section-kicker">{t(language, 'about')}</div><h2>{t(language, 'aboutTitle')}</h2><p>{t(language, 'aboutCopy')}</p></div>
              <MapPinned size={21} className="section-decoration" />
            </div>
            <div className="about-grid">
              <div><b>{t(language, 'mapSource')}</b><p>OpenStreetMap administrative relations, ODbL 1.0; district relation 1819318 and ten taluk relations.</p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></div>
              <div><b>{t(language, 'source')}</b><p>Open-Meteo forecast grid and Historical Weather API. Grid estimates are not local station observations.</p><a href="https://open-meteo.com/en/terms" target="_blank" rel="noreferrer">Open-Meteo data information</a></div>
              <div><b>{t(language, 'mlSource')}</b><p>Random Forest regression and classification trained on stored observed daily archive data, evaluated on a chronological hold-out set.</p><p>{data.selectedRisk?.risk.thresholds_c ? `${language === 'ta' ? 'அபாய வரம்புகள்' : 'App thresholds'}: ${data.selectedRisk.risk.thresholds_c.moderate}°C / ${data.selectedRisk.risk.thresholds_c.high}°C / ${data.selectedRisk.risk.thresholds_c.extreme}°C.` : 'Thresholds: 34°C / 37°C / 40°C by default.'} {t(language, 'modelNotice')}</p></div>
            </div>
            <div className="about-warning"><ArrowUpRight size={15} />{t(language, 'footer')}</div>
          </section>

          <footer className="app-footer">
            <b>☼ veyilguard</b>
            <span>{t(language, 'footer')}</span>
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">Map data © OpenStreetMap</a>
          </footer>
        </div>
      </main>
      <a className="skip-link" href="#overview">{language === 'ta' ? 'முக்கிய உள்ளடக்கத்திற்குச் செல்லவும்' : 'Skip to dashboard'}</a>
    </div>
  )
}
