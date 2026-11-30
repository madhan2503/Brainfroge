import {
  BellRing,
  BrainCircuit,
  ChartNoAxesCombined,
  Info,
  LayoutDashboard,
  MapPinned,
  ThermometerSun,
} from 'lucide-react'

export const dashboardSections = [
  { id: 'overview', icon: LayoutDashboard, label: 'dashboard' },
  { id: 'live-monitoring', icon: ThermometerSun, label: 'live' },
  { id: 'heat-risk-map', icon: MapPinned, label: 'map' },
  { id: 'ai-prediction', icon: BrainCircuit, label: 'prediction' },
  { id: 'historical-analysis', icon: ChartNoAxesCombined, label: 'history' },
  { id: 'risk-alerts', icon: BellRing, label: 'alerts' },
  { id: 'about-project', icon: Info, label: 'about' },
] as const
