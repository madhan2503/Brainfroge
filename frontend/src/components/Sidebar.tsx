import { ThermometerSun } from 'lucide-react'

import { t } from '../i18n'
import { dashboardSections } from '../navigation'
import type { Language } from '../types'

interface SidebarProps {
  language: Language
  activeSection: string
}

export function Sidebar({ language, activeSection }: SidebarProps) {
  return (
    <aside className="dashboard-sidebar" aria-label="Dashboard navigation">
      <a className="brand-lockup" href="#overview">
        <span className="brand-mark"><ThermometerSun size={20} /></span>
        <span><b>VeyilGuard</b><small>ERODE CLIMATE WATCH</small></span>
      </a>
      <div className="nav-caption">{language === 'ta' ? 'பகுதிகள்' : 'SECTIONS'}</div>
      <nav className="sidebar-nav" aria-label={t(language, 'workspace')}>
        {dashboardSections.map(({ id, icon: Icon, label }) => (
          <a
            key={id}
            className={activeSection === id ? 'sidebar-link active' : 'sidebar-link'}
            href={`#${id}`}
            aria-current={activeSection === id ? 'location' : undefined}
          >
            <Icon size={16} />
            <span>{t(language, label)}</span>
          </a>
        ))}
      </nav>
      <div className="sidebar-note">
        <span className="sidebar-status-dot" />
        <div>
          <b>{t(language, 'liveWeather')}</b>
          <small>{language === 'ta' ? 'ஈரோடு மாவட்டம்' : 'Erode District, Tamil Nadu'}</small>
        </div>
      </div>
    </aside>
  )
}
