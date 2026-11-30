import { useCallback, useEffect, useRef, useState } from 'react'

import { api } from '../services/api'
import type {
  AlertsResponse,
  ForecastResponse,
  RiskDistribution,
  RiskResponse,
  Taluk,
  TemperatureAnalytics,
} from '../types'

function defaultHistoryRange() {
  const endDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)
  const startDate = new Date()
  startDate.setFullYear(startDate.getFullYear() - 3)
  return {
    start: startDate.toISOString().slice(0, 10),
    end: endDate.toISOString().slice(0, 10),
  }
}

export function useDashboardData(selectedSlug: string) {
  const [taluks, setTaluks] = useState<Taluk[]>([])
  const [forecast, setForecast] = useState<ForecastResponse | null>(null)
  const [selectedRisk, setSelectedRisk] = useState<{
    risk: RiskResponse['taluks'][number]['risk']
    generated_at: string
  } | null>(null)
  const [riskOverview, setRiskOverview] = useState<RiskResponse | null>(null)
  const [riskOverviewError, setRiskOverviewError] = useState('')
  const [riskDistribution, setRiskDistribution] = useState<RiskDistribution | null>(null)
  const [alerts, setAlerts] = useState<AlertsResponse | null>(null)
  const [history, setHistory] = useState<TemperatureAnalytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [historyError, setHistoryError] = useState('')
  const [alertsError, setAlertsError] = useState('')
  const [distributionError, setDistributionError] = useState('')
  const [lastUpdated, setLastUpdated] = useState('')
  const [historyRange] = useState(defaultHistoryRange)
  const requestId = useRef(0)
  const liveRequestId = useRef(0)

  const loadHistory = useCallback(async (start: string, end: string) => {
    setHistoryError('')
    try {
      const data = await api.historical(selectedSlug, start, end)
      setHistory(data)
      return data
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Historical data is unavailable.'
      setHistoryError(message)
      throw reason
    }
  }, [selectedSlug])

  const refresh = useCallback(async () => {
    const activeRequest = ++requestId.current
    const coreRequests = Promise.allSettled([
      api.taluks(),
      api.forecast(selectedSlug),
      api.selectedRisk(selectedSlug),
    ])
    const supportingRequests = Promise.allSettled([
      api.heatRisk(),
      api.riskDistribution(),
      api.alerts(),
      api.historical(selectedSlug, historyRange.start, historyRange.end),
    ])
    const [talukResult, forecastResult, selectedRiskResult] = await coreRequests
    if (activeRequest !== requestId.current) return

    setError('')
    if (talukResult.status === 'fulfilled') setTaluks(talukResult.value)
    else setError(talukResult.reason instanceof Error ? talukResult.reason.message : 'Taluk data is unavailable.')
    if (forecastResult.status === 'fulfilled') {
      setForecast(forecastResult.value)
      setLastUpdated(forecastResult.value.last_updated)
    } else setError(forecastResult.reason instanceof Error ? forecastResult.reason.message : 'Forecast data is unavailable.')
    if (selectedRiskResult.status === 'fulfilled') {
      setSelectedRisk({
        risk: selectedRiskResult.value.risk,
        generated_at: selectedRiskResult.value.generated_at,
      })
    } else setError(selectedRiskResult.reason instanceof Error ? selectedRiskResult.reason.message : 'Current risk is unavailable.')
    setLoading(false)

    void supportingRequests.then(([riskResult, distributionResult, alertResult, historyResult]) => {
      if (activeRequest !== requestId.current) return
      setRiskOverview(riskResult.status === 'fulfilled' ? riskResult.value : null)
      setRiskOverviewError(riskResult.status === 'rejected'
        ? riskResult.reason instanceof Error ? riskResult.reason.message : 'Taluk weather updates are unavailable.'
        : '')
      setRiskDistribution(distributionResult.status === 'fulfilled' ? distributionResult.value : null)
      setDistributionError(distributionResult.status === 'rejected'
        ? distributionResult.reason instanceof Error ? distributionResult.reason.message : 'Risk distribution is unavailable.'
        : '')
      setAlerts(alertResult.status === 'fulfilled' ? alertResult.value : null)
      setAlertsError(alertResult.status === 'rejected'
        ? alertResult.reason instanceof Error ? alertResult.reason.message : 'Risk notifications are unavailable.'
        : '')
      setHistory(historyResult.status === 'fulfilled' ? historyResult.value : null)
      setHistoryError(historyResult.status === 'rejected'
        ? historyResult.reason instanceof Error ? historyResult.reason.message : 'History is unavailable.'
        : '')
    })
  }, [historyRange.end, historyRange.start, selectedSlug])

  const refreshManually = useCallback(async () => {
    setRefreshing(true)
    try {
      await refresh()
    } finally {
      setRefreshing(false)
    }
  }, [refresh])

  const refreshLive = useCallback(async () => {
    const activeRequest = ++liveRequestId.current
    const [forecastResult, selectedRiskResult, riskOverviewResult] = await Promise.allSettled([
      api.forecast(selectedSlug),
      api.selectedRisk(selectedSlug),
      api.heatRisk(),
    ])
    if (activeRequest !== liveRequestId.current) return

    const errors: string[] = []
    if (forecastResult.status === 'fulfilled') {
      setForecast(forecastResult.value)
      setLastUpdated(forecastResult.value.last_updated)
    } else {
      errors.push(forecastResult.reason instanceof Error ? forecastResult.reason.message : 'Forecast data is unavailable.')
    }

    if (selectedRiskResult.status === 'fulfilled') {
      setSelectedRisk({
        risk: selectedRiskResult.value.risk,
        generated_at: selectedRiskResult.value.generated_at,
      })
    } else {
      errors.push(selectedRiskResult.reason instanceof Error ? selectedRiskResult.reason.message : 'Current risk is unavailable.')
    }
    setError(errors.join(' '))

    if (riskOverviewResult.status === 'fulfilled') {
      setRiskOverview(riskOverviewResult.value)
      setRiskOverviewError('')
    } else {
      setRiskOverviewError(
        riskOverviewResult.reason instanceof Error
          ? riskOverviewResult.reason.message
          : 'Taluk weather updates are unavailable.',
      )
    }
  }, [selectedSlug])

  useEffect(() => {
    void Promise.resolve().then(refresh)
  }, [refresh])

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshLive()
    }, 15 * 60 * 1000)
    return () => {
      window.clearInterval(intervalId)
      liveRequestId.current += 1
    }
  }, [refreshLive])

  const selectedTaluk = taluks.find((taluk) => taluk.slug === selectedSlug) ?? null
  const selectedCurrentRisk = riskOverview?.taluks.find((item) => item.taluk.slug === selectedSlug) ?? null

  return {
    taluks,
    selectedTaluk,
    selectedCurrentRisk,
    forecast,
    selectedRisk,
    riskOverview,
    riskOverviewError,
    riskDistribution,
    alerts,
    history,
    loading,
    refreshing,
    error,
    historyError,
    alertsError,
    distributionError,
    lastUpdated,
    refresh: refreshManually,
    loadHistory,
  }
}
