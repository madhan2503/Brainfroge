import { useState } from 'react'
import { BrainCircuit, LoaderCircle, Sparkles } from 'lucide-react'

import { t } from '../i18n'
import { api } from '../services/api'
import type { Language, PredictionResponse, RiskCategory } from '../types'

const riskLabels: Record<Language, Record<RiskCategory, string>> = {
  en: { low: 'Low', moderate: 'Moderate', high: 'High', extreme: 'Extreme' },
  ta: { low: 'குறைவு', moderate: 'மிதம்', high: 'அதிகம்', extreme: 'மிக அதிகம்' },
}

interface PredictionPanelProps {
  language: Language
  selectedSlug: string
}

export function PredictionPanel({ language, selectedSlug }: PredictionPanelProps) {
  const [horizon, setHorizon] = useState<1 | 3 | 7>(3)
  const [result, setResult] = useState<PredictionResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function runPrediction() {
    setLoading(true)
    setError('')
    try {
      setResult(await api.predict(selectedSlug, horizon))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Prediction request failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="surface prediction-section" aria-labelledby="prediction-heading">
      <div className="section-heading">
        <div>
          <div className="section-kicker"><BrainCircuit size={14} />{t(language, 'prediction')}</div>
          <h2 id="prediction-heading">{t(language, 'predictionsTitle')}</h2>
          <p>{t(language, 'predictionsCopy')}</p>
        </div>
        <Sparkles className="section-decoration" size={23} />
      </div>
      <div className="prediction-controls">
        <div className="horizon-picker" role="group" aria-label={t(language, 'horizon')}>
          {[1, 3, 7].map((days) => (
            <button
              type="button"
              key={days}
              className={horizon === days ? 'horizon-button selected' : 'horizon-button'}
              onClick={() => setHorizon(days as 1 | 3 | 7)}
            >
              {days} {language === 'ta' ? 'நாள்' : days === 1 ? 'day' : 'days'}
            </button>
          ))}
        </div>
        <button type="button" className="primary-button" onClick={runPrediction} disabled={loading}>
          {loading ? <LoaderCircle size={16} className="animate-spin" /> : <BrainCircuit size={16} />}
          {loading ? t(language, 'training') : t(language, 'predict')}
        </button>
      </div>

      {error && <div className="inline-error" role="alert">{error}</div>}
      {loading && (
        <div className="training-state" role="status">
          <LoaderCircle size={19} className="animate-spin" />
          <span>{t(language, 'training')} {language === 'ta' ? 'உண்மையான வரலாற்றுப் பதிவுகளைப் பயன்படுத்துகிறது.' : 'Using observed archive records; first training may take a little longer.'}</span>
        </div>
      )}
      {!result && !loading && (
        <div className="prediction-empty">
          <span className="prediction-empty-icon"><BrainCircuit size={23} /></span>
          <p>{t(language, 'noPrediction')}</p>
        </div>
      )}
      {result && (
        <div className="prediction-results">
          {result.is_demonstration && <div className="demo-banner"><b>{t(language, 'demonstration')}</b><span>{result.prediction_note}</span></div>}
          {!result.is_demonstration && <div className="model-banner"><b>{result.model_version}</b><span>{result.prediction_note}</span></div>}
          <div className="prediction-day-grid">
            {result.predictions.map((prediction) => (
              <article className="prediction-day-card" key={`${prediction.date}-${prediction.risk_category}`}>
                <span className="prediction-day-date">{new Intl.DateTimeFormat(language === 'ta' ? 'ta-IN' : 'en-IN', {
                  timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short',
                }).format(new Date(`${prediction.date}T12:00:00+05:30`))}</span>
                <strong>{prediction.predicted_temperature_c.toFixed(1)}<small>°C</small></strong>
                <span className={`risk-badge risk-${prediction.risk_category}`}>{riskLabels[language][prediction.risk_category]}</span>
                {prediction.tree_vote_share !== null && <small className="vote-share">{language === 'ta' ? 'மர வாக்குப் பங்கு' : 'Tree vote share'} {Math.round(prediction.tree_vote_share * 100)}%</small>}
                <div className="factor-list">
                  {prediction.factors.slice(0, 3).map((factor) => (
                    <span key={factor.name}>{factor.name}: <b>{factor.value ?? '—'}</b></span>
                  ))}
                </div>
              </article>
            ))}
          </div>
          {result.model_evaluation && (
            <>
              <div className="evaluation-strip">
                <div><span>{t(language, 'modelEvaluation')}</span><b>{result.training_samples.toLocaleString()} {t(language, 'samples').toLowerCase()}</b></div>
                <div><span>{t(language, 'mae')}</span><b>{result.model_evaluation.regression.mae.toFixed(2)}°C</b></div>
                <div><span>{t(language, 'rmse')}</span><b>{result.model_evaluation.regression.rmse.toFixed(2)}°C</b></div>
                <div><span>R²</span><b>{result.model_evaluation.regression.r2?.toFixed(3) ?? '—'}</b></div>
                <div><span>{t(language, 'accuracy')}</span><b>{(result.model_evaluation.classification.accuracy * 100).toFixed(1)}%</b></div>
                <div><span>{language === 'ta' ? 'துல்லியம்' : 'Precision'}</span><b>{(result.model_evaluation.classification.precision_macro * 100).toFixed(1)}%</b></div>
                <div><span>{language === 'ta' ? 'நினைவுகூரல்' : 'Recall'}</span><b>{(result.model_evaluation.classification.recall_macro * 100).toFixed(1)}%</b></div>
                <div><span>F1</span><b>{(result.model_evaluation.classification.f1_macro * 100).toFixed(1)}%</b></div>
              </div>
              <div className="confusion-matrix-wrap">
                <div className="confusion-heading"><b>{language === 'ta' ? 'குழப்ப அட்டவணை' : 'Confusion matrix'}</b><span>{language === 'ta' ? 'உண்மை வரிசை × கணிப்பு நெடுவரிசை' : 'Observed rows × predicted columns'}</span></div>
                <table className="confusion-matrix">
                  <thead><tr><th>{language === 'ta' ? 'உண்மை / கணிப்பு' : 'Observed / predicted'}</th>{result.model_evaluation.classification.labels.map((risk) => <th key={risk}>{risk}</th>)}</tr></thead>
                  <tbody>{result.model_evaluation.classification.confusion_matrix.map((row, rowIndex) => (
                    <tr key={result.model_evaluation?.classification.labels[rowIndex]}><th>{result.model_evaluation?.classification.labels[rowIndex]}</th>{row.map((count, columnIndex) => <td key={columnIndex}>{count}</td>)}</tr>
                  ))}</tbody>
                </table>
              </div>
            </>
          )}
          <p className="prediction-disclaimer">{t(language, 'modelNotice')}</p>
        </div>
      )}
    </section>
  )
}
