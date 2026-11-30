import { lazy, Suspense, useState } from 'react'
import { CalendarRange } from 'lucide-react'

import { t } from '../i18n'
import type { Language, TemperatureAnalytics } from '../types'

const HistoryCharts = lazy(() => import('../charts/AnalyticsCharts').then((module) => ({ default: module.HistoryCharts })))
const MAX_HISTORY_DATE = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

interface HistoricalPanelProps {
  language: Language
  history: TemperatureAnalytics | null
  error: string
  onApply: (start: string, end: string) => Promise<unknown>
}

function initialRange() {
  const end = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)
  const start = new Date()
  start.setFullYear(start.getFullYear() - 3)
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) }
}

export function HistoricalPanel({ language, history, error, onApply }: HistoricalPanelProps) {
  const [dates, setDates] = useState(initialRange)
  const [loading, setLoading] = useState(false)
  const [requestError, setRequestError] = useState('')

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setRequestError('')
    try {
      await onApply(dates.start, dates.end)
    } catch (reason) {
      setRequestError(reason instanceof Error ? reason.message : 'Unable to load historical observations.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="surface history-section" aria-labelledby="history-heading">
      <div className="section-heading history-heading">
        <div>
          <div className="section-kicker"><CalendarRange size={14} />{t(language, 'history')}</div>
          <h2 id="history-heading">{t(language, 'historyTitle')}</h2>
          <p>{t(language, 'historyCopy')}</p>
        </div>
        <form className="date-filter" onSubmit={submit}>
          <label><span>{t(language, 'dateFrom')}</span><input type="date" value={dates.start} max={dates.end} onChange={(event) => setDates((old) => ({ ...old, start: event.target.value }))} /></label>
          <label><span>{t(language, 'dateTo')}</span><input type="date" value={dates.end} min={dates.start} max={MAX_HISTORY_DATE} onChange={(event) => setDates((old) => ({ ...old, end: event.target.value }))} /></label>
          <button type="submit" className="secondary-button" disabled={loading}>{loading ? t(language, 'loading') : t(language, 'apply')}</button>
        </form>
      </div>
      {(requestError || error) && <div className="inline-error" role="alert">{requestError || error}</div>}
      {history && !requestError && !error && (
        <Suspense fallback={<div className="chart-empty">{t(language, 'loading')}</div>}>
          <HistoryCharts language={language} history={history} error="" />
        </Suspense>
      )}
      {!history && !requestError && !error && <div className="chart-empty">{t(language, 'loading')}</div>}
      {history && (
        <>
          {history.available_days < history.requested_days && (
            <p className="partial-data-note">
              {language === 'ta' ? 'கிடைத்த நாட்கள்' : 'Available observation days'}: {history.available_days.toLocaleString()} / {history.requested_days.toLocaleString()}
            </p>
          )}
          <p className="history-source-note">{t(language, 'observed')}: {history.source} · {history.stale ? (language === 'ta' ? 'சேமித்த வரலாற்றுத் தரவு' : 'Cached archive response') : (language === 'ta' ? 'வானிலை காப்பகம்' : 'Historical Weather API')}</p>
        </>
      )}
    </section>
  )
}
