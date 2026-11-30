import { useEffect, useState } from 'react'
import { Languages, RefreshCw, ThermometerSun } from 'lucide-react'

import { t } from '../i18n'
import type { Language } from '../types'

interface HeaderProps {
  language: Language
  onLanguageChange: () => void
  onRefresh: () => void
  refreshing: boolean
  lastUpdated: string
  selectedName: string
}

export function Header({
  language,
  onLanguageChange,
  onRefresh,
  refreshing,
  lastUpdated,
  selectedName,
}: HeaderProps) {
  const [now, setNow] = useState(0)
  const updatedAt = Date.parse(lastUpdated)
  const hasUpdatedAt = Number.isFinite(updatedAt)
  const updatedTime = hasUpdatedAt
    ? new Intl.DateTimeFormat(language === 'ta' ? 'ta-IN' : 'en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(updatedAt))
    : '—'
  const secondsSinceFetch = hasUpdatedAt && now > 0 ? Math.max(0, Math.floor((now - updatedAt) / 1000)) : null

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(intervalId)
  }, [])

  return (
    <header className="topbar">
      <div className="topbar-place">
        <span className="topbar-brand"><ThermometerSun size={16} />veyilguard</span>
        <span className="topbar-divider brand-divider">/</span>
        <span className="topbar-location">{selectedName}</span>
        <span className="topbar-divider">/</span>
        <span className="topbar-region">{language === 'ta' ? 'தமிழ்நாடு, இந்தியா' : 'Tamil Nadu, India'}</span>
      </div>
      <div className="topbar-actions">
        <span className="updated-label" title={t(language, 'forecastCadence')}>
          <span>{t(language, 'updated')} {updatedTime} IST</span>
          {secondsSinceFetch !== null && (
            <small>{language === 'ta' ? `${secondsSinceFetch} வி. முன்` : `${secondsSinceFetch}s ago`}</small>
          )}
        </span>
        <button className="icon-action" type="button" onClick={onRefresh} disabled={refreshing} aria-label={t(language, 'refresh')} title={t(language, 'refresh')}>
          <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
        </button>
        <button className="language-action" type="button" onClick={onLanguageChange} aria-label={language === 'en' ? 'தமிழில் காண்க' : 'View in English'}>
          <Languages size={15} />
          {language === 'en' ? 'தமிழ்' : 'English'}
        </button>
      </div>
    </header>
  )
}
