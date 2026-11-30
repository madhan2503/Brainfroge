import { AlertTriangle, BellRing, Clock3 } from 'lucide-react'

import { t } from '../i18n'
import type { AlertsResponse, Language, RiskCategory } from '../types'

const label: Record<Language, Record<RiskCategory, string>> = {
  en: { low: 'Low · Normal monitoring', moderate: 'Moderate · Stay aware', high: 'High · Take precautions', extreme: 'Extreme · Official guidance' },
  ta: { low: 'குறைவு · வழக்கமான கண்காணிப்பு', moderate: 'மிதம் · கவனமாக இருங்கள்', high: 'அதிகம் · முன்னெச்சரிக்கை', extreme: 'மிக அதிகம் · அதிகாரப்பூர்வ வழிகாட்டுதல்' },
}

interface AlertsPanelProps {
  language: Language
  data: AlertsResponse | null
  error?: string
}

export function AlertsPanel({ language, data, error }: AlertsPanelProps) {
  return (
    <section className="surface alerts-section" aria-labelledby="alerts-heading">
      <div className="section-heading">
        <div>
          <div className="section-kicker"><BellRing size={14} />{t(language, 'alerts')}</div>
          <h2 id="alerts-heading">{t(language, 'alertsTitle')}</h2>
          <p>{t(language, 'alertCopy')}</p>
        </div>
        <AlertTriangle size={21} className="section-decoration alert-decoration" />
      </div>
      {error && <div className="inline-error" role="alert">{error}</div>}
      {data && (
        <>
          {data.unavailable_taluks.length > 0 && <p className="partial-data-note">{t(language, 'dataPartial')} {data.unavailable_taluks.join(', ')}</p>}
          <div className="alert-list">
            {data.alerts.map((alert) => (
              <article className="alert-row" key={`${alert.taluk.slug}-${alert.valid_for}`}>
                <span className={`alert-level-dot risk-${alert.level}`} />
                <div className="alert-body">
                  <div className="alert-title-row">
                    <h3>{language === 'ta' ? alert.taluk.name_ta : alert.taluk.name}</h3>
                    <span className={`risk-badge risk-${alert.level}`}>{label[language][alert.level]}</span>
                  </div>
                  <p>{alert.reason}</p>
                  <small><Clock3 size={12} />{t(language, 'validFor')}: {alert.valid_for} · {alert.temperature_c.toFixed(1)}°C</small>
                  <small className="alert-precaution">{t(language, 'precaution')}: {alert.precautions}</small>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
      {!data && !error && <div className="chart-empty">{t(language, 'loading')}</div>}
      <p className="alert-disclaimer">{t(language, 'footer')}</p>
    </section>
  )
}
