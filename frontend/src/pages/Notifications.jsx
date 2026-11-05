import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'
import { useToast } from '../contexts/ToastContext'
import api from '../lib/api'
import { formatDateTime } from '../lib/formatDate'

const formatChannel = (ch) => {
  const map = { push: 'Push Notification', email: 'Email', in_app: 'In-App Message' }
  return map[ch] || ch
}

const formatAudience = (a) => {
  const map = {
    all_customers: 'All Customers', all_drivers: 'All Drivers',
    customers: 'Customers', drivers: 'Drivers',
    online_drivers: 'Online Drivers', offline_drivers: 'Offline Drivers',
  }
  return map[a] || a
}

const formatDate = (d) => {
  if (!d) return '—'
  const date = new Date(d)
  return Number.isNaN(date.getTime()) ? '—' : formatDateTime(date)
}

const formatRelativeTime = (ts) => {
  if (!ts) return '—'
  const s = Math.floor((Date.now() - new Date(ts).getTime()) / 1000)
  if (s < 60) return 'Just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

const CONTEXT_MESSAGE_PRESETS = {
  arrivalMessage: [
    { id: 'one-tap', label: 'Ride in one tap', text: 'At {area}? Your ride home is one tap away. 🚕' },
    { id: 'ride-home', label: 'Safe ride home', text: 'Done at {area}? Let’s get you home. 🚖' },
    { id: 'journey', label: 'Continue your journey', text: 'Your next ride starts at {area}. Book with Torkk. 🚕' },
  ],
  arrivalRainMessage: [
    { id: 'combined-ride', label: 'Combined arrival + rain', text: '{rainLevel} rain at {area}? Skip the wait—ride home dry. ☔🚕' },
    { id: 'stay-dry', label: 'Stay dry', text: 'Rain at {area}? Your dry ride is one tap away. ☔' },
    { id: 'ride-home', label: 'Rainy ride home', text: 'Journey done? We’ll beat the rain with you. ☔🚕' },
  ],
  weatherRainMessage: [
    { id: 'fare-guidance', label: 'Rain + fare guidance', text: '{rainLevel} rain near {area}{rainMm}. Check fares and ride safe{audienceNote}. ☔' },
    { id: 'rain-travel', label: 'Rain travel reminder', text: 'Rain near {area}{rainMm}. Skip the wait—book a ride{audienceNote}. ☔' },
    { id: 'wet-roads', label: 'Wet roads', text: 'Wet roads near {area}. Stay safe and ride with Torkk{audienceNote}. 🚕' },
  ],
  weatherClearMessage: [
    { id: 'conditions', label: 'Clear skies', text: 'Clear skies near {area}, {temperature}°C. Book your next ride with Torkk. ☀️' },
    { id: 'clear-weather', label: 'Ride when ready', text: 'Nice weather near {area}. Your next ride is a tap away. 🚕' },
    { id: 'local-update', label: 'Local update', text: '{area} is looking good today. Where to next? ☀️' },
  ],
}

const ALERT_HIERARCHY = {
  safety: {
    label: 'Safety & SOS',
    icon: 'e911_emergency',
    badge: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20',
    types: ['sos_alert', 'server_error', 'system_alert'],
    defaultPriority: 'critical',
  },
  operations: {
    label: 'Operations & Dispatch',
    icon: 'local_taxi',
    badge: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
    types: ['new_ride', 'ride_accepted', 'ride_started', 'ride_completed', 'ride_cancelled', 'weather_alert'],
    defaultPriority: 'high',
  },
  finance: {
    label: 'Finance & Payouts',
    icon: 'payments',
    badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    types: ['payment_received', 'payment_failed', 'payment_refunded', 'wallet_recharge', 'subscription_purchased', 'subscription_expired'],
    defaultPriority: 'normal',
  },
  kyc: {
    label: 'Driver & Customer KYC',
    icon: 'verified_user',
    badge: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
    types: ['driver_registered', 'driver_approved', 'driver_rejected', 'driver_document_uploaded'],
    defaultPriority: 'normal',
  },
  system: {
    label: 'System & Security',
    icon: 'security',
    badge: 'bg-gray-500/10 text-secondary border-outline-variant',
    types: ['admin_login', 'maintenance', 'coupon_created', 'coupon_expired'],
    defaultPriority: 'low',
  },
}

function getAlertCategory(type) {
  for (const [catKey, cat] of Object.entries(ALERT_HIERARCHY)) {
    if (cat.types.includes(type)) return { key: catKey, ...cat }
  }
  return { key: 'system', ...ALERT_HIERARCHY.system }
}

export default function Notifications() {
  const { addToast } = useToast()
  const [activeTab, setActiveTab] = useState('alerts') // 'alerts' | 'broadcasts' | 'test_dispatch'

  // Admin Alerts State
  const [alerts, setAlerts] = useState([])
  const [alertsLoading, setAlertsLoading] = useState(true)
  const [unreadCount, setUnreadCount] = useState(0)
  const [alertCategoryFilter, setAlertCategoryFilter] = useState('all')
  const [alertPriorityFilter, setAlertPriorityFilter] = useState('')
  const [alertReadFilter, setAlertReadFilter] = useState('') // '' = all, 'false' = unread, 'true' = read
  const [markingAllRead, setMarkingAllRead] = useState(false)

  // Broadcasts State
  const [campaigns, setCampaigns] = useState([])
  const [stats, setStats] = useState(null)
  const [campaignsLoading, setCampaignsLoading] = useState(false)
  const [campaignsError, setCampaignsError] = useState('')
  const [sendLoading, setSendLoading] = useState(false)
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [form, setForm] = useState({ title: '', message: '', targetAudience: 'all_customers', channel: 'push' })
  const [scheduleAt, setScheduleAt] = useState('')
  const [showSchedule, setShowSchedule] = useState(false)
  const [showRulesModal, setShowRulesModal] = useState(false)
  const [showAddZone, setShowAddZone] = useState(false)
  const [weatherLocation, setWeatherLocation] = useState({ name: 'Delhi NCR', latitude: '28.61', longitude: '77.20' })
  const [weatherRadiusKm, setWeatherRadiusKm] = useState('5')
  const [weatherCooldownMinutes, setWeatherCooldownMinutes] = useState('60')
  const [weatherZoneAudience, setWeatherZoneAudience] = useState({ customers: true, drivers: true, arrival: false })
  const [arrivalPrompt, setArrivalPrompt] = useState('')
  const [weatherZones, setWeatherZones] = useState([])
  const [weatherReadiness, setWeatherReadiness] = useState(null)
  const [contextRules, setContextRules] = useState({
    locationEnabled: true, weatherEnabled: true, dailyLimit: 2, quietHoursStart: '21:00', quietHoursEnd: '08:00', timeZone: 'Asia/Kolkata',
    arrivalMessage: 'At {area}? Your ride home is one tap away. 🚕',
    arrivalRainMessage: '{rainLevel} rain at {area}? Skip the wait—ride home dry. ☔🚕',
    weatherRainMessage: '{rainLevel} rain near {area}{rainMm}. Check fares and ride safe{audienceNote}. ☔',
    weatherClearMessage: 'Clear skies near {area}, {temperature}°C. Book your next ride with Torkk. ☀️',
  })
  const [contextRulesLoading, setContextRulesLoading] = useState(false)
  const [contextRulesSaving, setContextRulesSaving] = useState(false)
  const [contextRulesError, setContextRulesError] = useState('')
  const [zonesLoading, setZonesLoading] = useState(false)
  const [zoneSaving, setZoneSaving] = useState(false)
  const [geocodeLoading, setGeocodeLoading] = useState(false)
  const [weather, setWeather] = useState(null)
  const [weatherLoading, setWeatherLoading] = useState(false)
  const [weatherDispatching, setWeatherDispatching] = useState('')
  const [weatherError, setWeatherError] = useState('')

  const getActivePresetLabel = (key) => {
    const presets = CONTEXT_MESSAGE_PRESETS[key] || []
    const currentVal = contextRules[key]
    const found = presets.find((p) => p.text === currentVal)
    if (found) return found.label
    if (!currentVal) return 'Standard'
    return 'Custom message'
  }

  const handleToggleRule = async (ruleKey) => {
    const updatedRules = {
      ...contextRules,
      [ruleKey]: !contextRules[ruleKey],
      dailyLimit: Number(contextRules.dailyLimit),
    }
    setContextRules(updatedRules)
    try {
      const { data } = await api.put('/notifications/weather/context-rules', updatedRules)
      setContextRules(data.data)
      addToast({
        type: 'driver_approved',
        title: 'Rule Updated',
        message: `${ruleKey === 'locationEnabled' ? 'Location arrival alerts' : 'Weather alert rules'} ${updatedRules[ruleKey] ? 'enabled' : 'paused'}.`,
      })
    } catch (err) {
      setContextRules((prev) => ({ ...prev, [ruleKey]: !prev[ruleKey] }))
      addToast({
        type: 'server_error',
        title: 'Update Failed',
        message: err.response?.data?.message || 'Could not update rule setting.',
      })
    }
  }

  // Test Dispatch State
  const [testForm, setTestForm] = useState({
    title: '',
    message: '',
    priority: 'normal',
    channel: 'push',
    targetRole: 'driver',
  })
  const [testSending, setTestSending] = useState(false)

  // ── Fetch Admin Alerts ──────────────────────────────────────────
  const fetchAlerts = useCallback(async () => {
    setAlertsLoading(true)
    try {
      const params = new URLSearchParams({ limit: 50 })
      if (alertPriorityFilter) params.append('priority', alertPriorityFilter)
      if (alertReadFilter) params.append('read', alertReadFilter)
      const res = await api.get(`/admin-notifications?${params.toString()}`)
      if (res.data.success) {
        setAlerts(res.data.data?.notifications || res.data.data || [])
        setUnreadCount(res.data.data?.unreadCount ?? 0)
      }
    } catch {
      // Fallback
    } finally {
      setAlertsLoading(false)
    }
  }, [alertPriorityFilter, alertReadFilter])

  // ── Fetch Broadcast Dashboard ───────────────────────────────────
  const fetchDashboard = useCallback(async () => {
    setCampaignsLoading(true)
    setCampaignsError('')
    try {
      const { data } = await api.get('/notifications/dashboard')
      if (data.success) {
        setCampaigns(data.data.campaigns || [])
        setStats(data.data.stats || null)
      } else {
        throw new Error(data.message || 'Unable to load broadcast data.')
      }
    } catch (err) {
      setCampaignsError(err.response?.data?.message || err.message || 'Unable to load broadcast data.')
    } finally {
      setCampaignsLoading(false)
    }
  }, [])

  const fetchWeather = useCallback(async () => {
    setWeatherLoading(true)
    setWeatherError('')
    try {
      const params = new URLSearchParams({ latitude: weatherLocation.latitude, longitude: weatherLocation.longitude })
      const { data } = await api.get(`/notifications/weather?${params.toString()}`)
      setWeather(data.data)
    } catch (err) {
      setWeatherError(err.response?.data?.message || 'Could not load the latest forecast.')
    } finally {
      setWeatherLoading(false)
    }
  }, [weatherLocation.latitude, weatherLocation.longitude])

  const fetchWeatherZones = useCallback(async () => {
    setZonesLoading(true)
    try {
      const { data } = await api.get('/notifications/weather/zones')
      setWeatherZones(data.data || [])
    } catch (err) {
      addToast({ type: 'server_error', title: 'Could not load weather zones', message: err.response?.data?.message || 'Try refreshing the page.' })
    } finally {
      setZonesLoading(false)
    }
  }, [addToast])

  const fetchWeatherReadiness = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications/weather/status')
      setWeatherReadiness(data.data)
    } catch {
      setWeatherReadiness(null)
    }
  }, [])

  const fetchContextRules = useCallback(async () => {
    setContextRulesLoading(true)
    setContextRulesError('')
    try {
      const { data } = await api.get('/notifications/weather/context-rules')
      setContextRules(data.data)
    } catch (err) {
      setContextRulesError(err.response?.data?.message || 'Could not load contextual notification rules.')
    } finally {
      setContextRulesLoading(false)
    }
  }, [])

  const saveContextRules = async () => {
    setContextRulesSaving(true)
    try {
      const { data } = await api.put('/notifications/weather/context-rules', {
        ...contextRules,
        dailyLimit: Number(contextRules.dailyLimit),
      })
      setContextRules(data.data)
      setContextRulesError('')
      addToast({ type: 'driver_approved', title: 'Notification rules saved', message: data.message || 'Context-aware delivery rules are active.' })
      setShowRulesModal(false)
    } catch (err) {
      addToast({ type: 'server_error', title: 'Could not save notification rules', message: err.response?.data?.message || 'Please try again.' })
    } finally {
      setContextRulesSaving(false)
    }
  }

  useEffect(() => {
    if (activeTab === 'alerts') fetchAlerts()
    else if (activeTab === 'broadcasts') {
      fetchDashboard()
      fetchWeather()
      fetchWeatherZones()
      fetchWeatherReadiness()
      fetchContextRules()
    }
  }, [activeTab, fetchAlerts, fetchDashboard, fetchWeather, fetchWeatherZones, fetchWeatherReadiness, fetchContextRules])

  useEffect(() => {
    if (activeTab !== 'broadcasts') return undefined
    const interval = window.setInterval(() => {
      fetchWeather()
      fetchWeatherReadiness()
    }, 5 * 60 * 1000)
    return () => window.clearInterval(interval)
  }, [activeTab, fetchWeather, fetchWeatherReadiness])

  const draftWeatherAlert = (audience) => {
    if (!weather) return
    const isRaining = weather.rainLevel !== 'none'
    const severity = weather.rainLevel === 'heavy' ? 'Heavy rain' : weather.rainLevel === 'moderate' ? 'Rain expected' : 'Light rain expected'
    const title = isRaining ? `${severity} near ${weatherLocation.name}` : `Weather update for ${weatherLocation.name}`
    const message = isRaining
      ? `Rain ${weather.currentRainMm > 0 ? `is falling at ${weather.currentRainMm} mm` : 'is expected'} near ${weatherLocation.name}. Cab fares may include a weather adjustment, while bikes remain a lower-cost option. Please allow extra travel time${audience === 'all_drivers' ? ' and ride carefully' : ''}.`
      : `Current conditions near ${weatherLocation.name} are clear. Temperature ${weather.temperatureC ?? '—'}°C, humidity ${weather.humidityPercent ?? '—'}%, wind ${weather.windSpeedKmh ?? '—'} km/h. Check the app for live ride estimates.`
    setForm({
      title,
      message,
      targetAudience: audience,
      channel: 'push',
    })
    addToast({ type: 'driver_approved', title: 'Weather alert drafted', message: 'Review the message and audience below, then dispatch when ready.' })
  }

  const sendNearbyWeatherAlert = async (audience) => {
    if (!weather || !weatherLocation.name.trim()) return
    const audienceLabel = audience === 'customers' ? 'nearby riders' : 'online drivers with a recent location'
    if (!window.confirm(`Send the current weather alert to ${audienceLabel} within ${weatherRadiusKm} km of ${weatherLocation.name}?`)) return
    setWeatherDispatching(audience)
    try {
      const { data } = await api.post('/notifications/weather/send', {
        latitude: Number(weatherLocation.latitude),
        longitude: Number(weatherLocation.longitude),
        radiusKm: Number(weatherRadiusKm),
        audience,
        areaName: weatherLocation.name.trim(),
      })
      addToast({ type: 'driver_approved', title: 'Weather alert sent', message: data.message || 'Nearby weather notification sent.' })
      fetchDashboard()
    } catch (err) {
      addToast({ type: 'server_error', title: 'Weather alert not sent', message: err.response?.data?.message || 'Could not dispatch the nearby weather alert.' })
    } finally {
      setWeatherDispatching('')
    }
  }

  const findWeatherLocation = async () => {
    if (!weatherLocation.name.trim()) return
    setGeocodeLoading(true)
    try {
      const params = new URLSearchParams({ name: weatherLocation.name.trim() })
      const { data } = await api.get(`/notifications/weather/geocode?${params.toString()}`)
      const place = data.data?.[0]
      if (!place) throw new Error('No matching place found. Try a town, station, landmark, or enter coordinates manually.')
      setWeatherLocation({ name: place.name, latitude: String(place.latitude), longitude: String(place.longitude) })
      addToast({ type: 'driver_approved', title: 'Place located', message: `${place.name} coordinates loaded.` })
    } catch (err) {
      addToast({ type: 'server_error', title: 'Place lookup failed', message: err.response?.data?.message || err.message || 'Could not locate the place.' })
    } finally {
      setGeocodeLoading(false)
    }
  }

  const saveWeatherZone = async () => {
    if (!weatherLocation.name.trim() || !weatherZoneAudience.customers && !weatherZoneAudience.drivers && !weatherZoneAudience.arrival) {
      addToast({ type: 'system_alert', title: 'Zone details required', message: 'Enter a place name and select a weather audience or arrival prompt.' })
      return
    }
    setZoneSaving(true)
    try {
      await api.post('/notifications/weather/zones', {
        name: weatherLocation.name.trim(),
        latitude: Number(weatherLocation.latitude),
        longitude: Number(weatherLocation.longitude),
        radiusKm: Number(weatherRadiusKm),
        notifyCustomers: weatherZoneAudience.customers,
        notifyDrivers: weatherZoneAudience.drivers,
        notifyOnArrival: weatherZoneAudience.arrival,
        arrivalMessage: arrivalPrompt.trim(),
        cooldownMinutes: Number(weatherCooldownMinutes),
      })
      addToast({ type: 'driver_approved', title: 'Automatic weather zone saved', message: 'Rain alerts will be monitored by the backend for this area.' })
      await fetchWeatherZones()
    } catch (err) {
      addToast({ type: 'server_error', title: 'Could not save zone', message: err.response?.data?.message || 'Please check the coordinates and try again.' })
    } finally {
      setZoneSaving(false)
    }
  }

  const toggleWeatherZone = async (zone) => {
    try {
      await api.patch(`/notifications/weather/zones/${zone.id}`, { isEnabled: !zone.isEnabled })
      setWeatherZones((items) => items.map((item) => item.id === zone.id ? { ...item, isEnabled: !zone.isEnabled } : item))
    } catch (err) {
      addToast({ type: 'server_error', title: 'Could not update zone', message: err.response?.data?.message || 'Try again.' })
    }
  }

  const deleteWeatherZone = async (zone) => {
    if (!window.confirm(`Delete automatic alerts for ${zone.name}?`)) return
    try {
      await api.delete(`/notifications/weather/zones/${zone.id}`)
      setWeatherZones((items) => items.filter((item) => item.id !== zone.id))
    } catch (err) {
      addToast({ type: 'server_error', title: 'Could not delete zone', message: err.response?.data?.message || 'Try again.' })
    }
  }

  // ── Mark Single Alert Read ───────────────────────────────────────
  const handleMarkAlertRead = async (id) => {
    try {
      await api.patch(`/admin-notifications/${id}/read`)
      setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, isRead: true, read: true } : a)))
      setUnreadCount((c) => Math.max(0, c - 1))
    } catch (err) {
      addToast({ type: 'server_error', title: 'Error', message: 'Failed to update alert' })
    }
  }

  // ── Mark All Alerts Read ─────────────────────────────────────────
  const handleMarkAllRead = async () => {
    setMarkingAllRead(true)
    try {
      await api.patch('/admin-notifications/read-all')
      setAlerts((prev) => prev.map((a) => ({ ...a, isRead: true, read: true })))
      setUnreadCount(0)
      addToast({ type: 'ride_accepted', title: 'All Read', message: 'All operational alerts marked as read.' })
    } catch (err) {
      addToast({ type: 'server_error', title: 'Error', message: 'Failed to mark all as read' })
    } finally {
      setMarkingAllRead(false)
    }
  }

  // ── Send Live Broadcast ──────────────────────────────────────────
  const handleSendNow = async () => {
    if (!form.title.trim() || !form.message.trim()) {
      addToast({ type: 'system_alert', title: 'Missing Information', message: 'Please provide both a title and message.' })
      return
    }
    setSendLoading(true)
    try {
      await api.post('/notifications/send', form)
      addToast({ type: 'ride_accepted', title: 'Broadcast Dispatched', message: `Sent "${form.title}" to ${formatAudience(form.targetAudience)}.` })
      setForm({ title: '', message: '', targetAudience: 'all_customers', channel: 'push' })
      fetchDashboard()
    } catch (err) {
      fetchDashboard()
      addToast({ type: 'server_error', title: 'Dispatch Failed', message: err.response?.data?.message || 'Failed to dispatch broadcast' })
    } finally {
      setSendLoading(false)
    }
  }

  // ── Schedule Broadcast ───────────────────────────────────────────
  const handleSchedule = async () => {
    if (!form.title.trim() || !form.message.trim() || !scheduleAt) {
      addToast({ type: 'system_alert', title: 'Missing Information', message: 'Please provide title, message, and scheduled date/time.' })
      return
    }
    setScheduleLoading(true)
    try {
      await api.post('/notifications/schedule', { ...form, sendAt: scheduleAt })
      addToast({ type: 'ride_accepted', title: 'Broadcast Scheduled', message: `Scheduled for ${formatDateTime(new Date(scheduleAt))}.` })
      setForm({ title: '', message: '', targetAudience: 'all_customers', channel: 'push' })
      setScheduleAt('')
      setShowSchedule(false)
      fetchDashboard()
    } catch (err) {
      addToast({ type: 'server_error', title: 'Scheduling Failed', message: err.response?.data?.message || 'Failed to schedule broadcast' })
    } finally {
      setScheduleLoading(false)
    }
  }

  // ── Execute Test Dispatch ────────────────────────────────────────
  const handleExecuteTest = async (e) => {
    e.preventDefault()
    if (!testForm.title.trim() || !testForm.message.trim()) {
      addToast({ type: 'system_alert', title: 'Validation Warning', message: 'Please enter a test title and message content.' })
      return
    }
    setTestSending(true)
    try {
      const audienceMap = {
        driver: 'all_drivers',
        customer: 'all_customers',
        admin: 'all_drivers',
      }
      const targetAudience = audienceMap[testForm.targetRole] || 'all_drivers'
      const channel = ['push', 'email', 'in_app'].includes(testForm.channel) ? testForm.channel : 'push'

      const res = await api.post('/notifications/send', {
        title: testForm.title.trim(),
        message: testForm.message.trim(),
        channel,
        targetAudience,
      })

      if (res.data?.success) {
        addToast({
          type: testForm.priority === 'critical' ? 'server_error' : 'driver_approved',
          title: 'Notification Dispatched',
          message: `Transmitted "${testForm.title}" to ${formatAudience(targetAudience)} via ${formatChannel(channel)}.`,
          priority: testForm.priority,
        })
        setTestForm({
          title: '',
          message: '',
          priority: 'normal',
          channel: 'push',
          targetRole: 'driver',
        })
        fetchAlerts()
        fetchDashboard()
      } else {
        addToast({
          type: 'server_error',
          title: 'Dispatch Failed',
          message: res.data?.message || 'Server rejected notification dispatch.',
        })
      }
    } catch (err) {
      addToast({
        type: 'server_error',
        title: 'Dispatch Failed',
        message: err.response?.data?.message || 'Failed to dispatch test notification.',
      })
    } finally {
      setTestSending(false)
    }
  }

  // Filter alerts by structured tabs: All, SOS/Safety Alerts, System Events, Operations
  const filteredAlerts = alerts.filter((alert) => {
    if (alertCategoryFilter === 'all') return true
    const cat = getAlertCategory(alert.type)
    if (alertCategoryFilter === 'safety') return cat.key === 'safety'
    if (alertCategoryFilter === 'operations') return cat.key === 'operations'
    if (alertCategoryFilter === 'system') return ['system', 'finance', 'kyc'].includes(cat.key)
    return cat.key === alertCategoryFilter
  })

  const STRUCTURED_TABS = [
    { key: 'all', label: 'All', icon: 'notifications' },
    { key: 'safety', label: 'SOS / Safety Alerts', icon: 'emergency' },
    { key: 'system', label: 'System Events', icon: 'security' },
    { key: 'operations', label: 'Operations', icon: 'local_taxi' },
  ]

  return (
    <main className="app-page px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Operations Notification Center"
        description="Monitor critical system telemetry, safety SOS events, and broadcast targeted push messages."
        icon="notifications"
        actions={
          <div className="flex items-center gap-2">
            {activeTab === 'alerts' && unreadCount > 0 && (
              <button
                type="button"
                disabled={markingAllRead}
                onClick={handleMarkAllRead}
                className="app-button app-button-secondary px-3 py-1.5 text-xs font-semibold rounded-xl flex items-center gap-1.5"
              >
                <Icon name="done_all" size={16} />
                <span>{markingAllRead ? 'Marking...' : 'Mark All Read'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => (activeTab === 'alerts' ? fetchAlerts() : fetchDashboard())}
              className="app-button app-button-secondary p-2 rounded-xl text-secondary hover:text-on-surface"
              title="Refresh"
            >
              <Icon name="refresh" size={17} />
            </button>
          </div>
        }
      />

      {/* Main Navigation Tabs */}
      <div className="flex items-center gap-2 p-1.5 bg-surface-container-low rounded-2xl border border-outline-variant/60 w-fit max-w-full overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('alerts')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
            activeTab === 'alerts'
              ? 'bg-surface text-primary shadow-soft border border-primary/25'
              : 'text-secondary hover:text-on-surface hover:bg-surface/50 border border-transparent'
          }`}
        >
          <Icon name="crisis_alert" size={17} className={activeTab === 'alerts' ? 'text-primary' : 'text-secondary'} />
          <span>Operations Alert Center</span>
          {unreadCount > 0 && (
            <span className="text-[10px] px-2 py-0.2 rounded-full bg-red-500 text-white font-mono font-bold">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('broadcasts')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
            activeTab === 'broadcasts'
              ? 'bg-surface text-primary shadow-soft border border-primary/25'
              : 'text-secondary hover:text-on-surface hover:bg-surface/50 border border-transparent'
          }`}
        >
          <Icon name="campaign" size={17} className={activeTab === 'broadcasts' ? 'text-primary' : 'text-secondary'} />
          <span>Audience Broadcasts</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('test_dispatch')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
            activeTab === 'test_dispatch'
              ? 'bg-surface text-primary shadow-soft border border-primary/25'
              : 'text-secondary hover:text-on-surface hover:bg-surface/50 border border-transparent'
          }`}
        >
          <Icon name="send_to_mobile" size={17} className={activeTab === 'test_dispatch' ? 'text-primary' : 'text-secondary'} />
          <span>Push / Email Test Dispatch</span>
        </button>
      </div>

      {/* ════════════════════ TAB 1: Operations Alerts ════════════════════ */}
      {activeTab === 'alerts' && (
        <div className="space-y-5">
          {/* Hierarchy Filter Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 bg-surface-container-low/60 rounded-2xl border border-outline-variant/60">
            {/* Category Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {STRUCTURED_TABS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setAlertCategoryFilter(item.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 ${
                    alertCategoryFilter === item.key
                      ? 'bg-primary text-on-primary shadow-soft font-bold'
                      : 'bg-surface text-secondary hover:text-on-surface border border-outline-variant/60'
                  }`}
                >
                  <Icon name={item.icon} size={15} />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            {/* Read & Priority Selectors */}
            <div className="flex items-center gap-2">
              <select
                value={alertReadFilter}
                onChange={(e) => setAlertReadFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-surface rounded-xl border border-outline-variant text-on-surface font-semibold outline-none focus:border-primary"
              >
                <option value="">All Statuses</option>
                <option value="false">Unread Only</option>
                <option value="true">Read</option>
              </select>

              <select
                value={alertPriorityFilter}
                onChange={(e) => setAlertPriorityFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-surface rounded-xl border border-outline-variant text-on-surface font-semibold outline-none focus:border-primary"
              >
                <option value="">All Priorities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          {/* Alerts List */}
          {alertsLoading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="app-card p-4 animate-pulse flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-surface-container-high" />
                    <div className="space-y-2">
                      <div className="h-4 w-48 bg-surface-container-high rounded" />
                      <div className="h-3 w-72 bg-surface-container-high rounded" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : filteredAlerts.length === 0 ? (
            <div className="app-card p-8">
              <EmptyState
                icon="notifications_off"
                title="No operational alerts"
                description="Your operational alert queue is clear. No unhandled exceptions or safety escalations."
              />
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredAlerts.map((alert) => {
                const category = getAlertCategory(alert.type)
                const isUnread = !(alert.isRead || alert.read)
                const priority = (alert.priority || category.defaultPriority).toLowerCase()

                return (
                  <div
                    key={alert.id}
                    className={`app-card p-4 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
                      isUnread
                        ? 'border-primary/40 bg-surface-container-low/80 shadow-soft'
                        : 'border-outline-variant/60 bg-surface opacity-80 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${category.badge}`}
                      >
                        <Icon name={category.icon} size={20} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className={`text-xs font-bold ${isUnread ? 'text-on-surface' : 'text-secondary'}`}>
                            {alert.title}
                          </h4>
                          <span
                            className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.2 rounded-full ${
                              priority === 'critical'
                                ? 'bg-red-500/10 text-red-600 border border-red-500/30 font-black'
                                : priority === 'high'
                                ? 'bg-amber-500/10 text-amber-600 border border-amber-500/30'
                                : priority === 'normal'
                                ? 'bg-blue-500/10 text-blue-600 border border-blue-500/30'
                                : 'bg-surface-container text-secondary border border-outline-variant'
                            }`}
                          >
                            {priority}
                          </span>
                          <span className="text-[10px] px-2 py-0.2 rounded bg-surface-container text-secondary font-medium">
                            {category.label}
                          </span>
                          {isUnread && (
                            <span className="w-2 h-2 rounded-full bg-primary shrink-0" title="Unread alert" />
                          )}
                        </div>
                        <p className="text-xs text-secondary mt-1 leading-relaxed break-words">
                          {alert.message || alert.body}
                        </p>
                        <p className="text-[10px] text-secondary/70 mt-1 font-mono">
                          {formatRelativeTime(alert.createdAt || alert.created_at)} • {formatDate(alert.createdAt || alert.created_at)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                      {isUnread && (
                        <button
                          type="button"
                          onClick={() => handleMarkAlertRead(alert.id)}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-surface-container hover:bg-surface-container-high text-secondary hover:text-on-surface transition-colors"
                          title="Mark as read"
                        >
                          Mark Read
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ════════════════════ TAB 2: Audience Broadcasts ════════════════════ */}
      {activeTab === 'broadcasts' && (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'TOTAL BROADCASTS',
                value: stats?.totalCampaigns != null ? stats.totalCampaigns.toLocaleString('en-IN') : stats?.totalSent != null ? stats.totalSent.toLocaleString('en-IN') : '0',
                sub: 'Platform broadcast campaigns',
                icon: 'cell_tower',
                iconBg: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
              },
              {
                label: 'MESSAGES DELIVERED',
                value: stats?.deliveredCount != null ? stats.deliveredCount.toLocaleString('en-IN') : '0',
                sub: 'Successful device receipts',
                icon: 'mark_email_read',
                iconBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
              },
              {
                label: 'DELIVERY RATE',
                value: stats?.deliveryRate != null ? `${stats.deliveryRate}%` : '0%',
                sub: 'Gateway success percentage',
                icon: 'query_stats',
                iconBg: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
              },
              {
                label: 'PENDING SCHEDULED',
                value: stats?.scheduledCount != null ? stats.scheduledCount.toLocaleString('en-IN') : '0',
                sub: 'Upcoming automated dispatches',
                icon: 'schedule',
                iconBg: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
              },
            ].map((item) => (
              <div
                key={item.label}
                className="app-card p-4 sm:p-5 flex items-center justify-between gap-3 border border-outline-variant/60 bg-surface shadow-soft hover:shadow-md transition-all rounded-2xl"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${item.iconBg}`}>
                    <Icon name={item.icon} size={24} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-secondary truncate">
                      {item.label}
                    </p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight mt-0.5 tabular-nums">
                      {item.value}
                    </p>
                    <p className="text-[11px] text-secondary/80 mt-0.5 truncate">
                      {item.sub}
                    </p>
                  </div>
                </div>
                <div className="w-7 h-7 rounded-full flex items-center justify-center text-secondary/70 hover:text-primary hover:bg-surface-container shrink-0 transition-colors">
                  <Icon name="arrow_forward" size={16} />
                </div>
              </div>
            ))}
          </div>

          {/* Live Weather & Ride Impact */}
          <section className="app-card overflow-hidden border border-outline-variant/60 bg-surface shadow-soft rounded-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:p-6 border-b border-outline-variant/60">
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Icon name="partly_cloudy_day" size={26} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-extrabold text-on-surface">Live Weather & Ride Impact</h3>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                      LIVE · 5 MIN REFRESH
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-secondary">
                    Rain-aware fare estimates & arrival ride prompt automation.
                  </p>
                  {weatherReadiness && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${
                        weatherReadiness.firebaseReady
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      }`}>
                        <Icon name={weatherReadiness.firebaseReady ? 'check_circle' : 'bolt'} size={12} />
                        {weatherReadiness.pushMode === 'simulated' ? 'Push simulated' : weatherReadiness.firebaseReady ? 'Firebase push ready' : 'Firebase not configured'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-surface-container px-2.5 py-0.5 text-secondary">
                        <Icon name="directions_car" size={12} />
                        Riders ready: {weatherReadiness.customersReadyForPush || 0}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-surface-container px-2.5 py-0.5 text-secondary">
                        <Icon name="person" size={12} />
                        Online drivers ready: {weatherReadiness.driversReadyForPush || 0}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={fetchWeather}
                disabled={weatherLoading}
                className="app-button app-button-secondary flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shrink-0 self-start sm:self-center"
              >
                <Icon name="refresh" size={15} className={weatherLoading ? 'animate-spin' : ''} />
                <span>Refresh weather</span>
              </button>
            </div>

            <div className="grid gap-6 p-5 sm:p-6 xl:grid-cols-[330px_1fr]">
              {/* Left Column: Location & Parameters */}
              <div className="space-y-3.5">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-secondary">
                    Weather Area
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={weatherLocation.name}
                      onChange={(e) => setWeatherLocation((v) => ({ ...v, name: e.target.value }))}
                      placeholder="Area, station, or landmark"
                      className="min-w-0 flex-1 rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs font-semibold text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                    />
                    <button
                      type="button"
                      onClick={findWeatherLocation}
                      disabled={geocodeLoading}
                      className="app-button app-button-secondary shrink-0 rounded-xl px-3 py-2 text-[11px] font-bold"
                    >
                      {geocodeLoading ? 'Finding…' : 'Find place'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-secondary">
                      Latitude
                    </label>
                    <input
                      type="number"
                      step="0.0001"
                      min="-90"
                      max="90"
                      value={weatherLocation.latitude}
                      onChange={(e) => setWeatherLocation((v) => ({ ...v, latitude: e.target.value }))}
                      className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 font-mono text-xs text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-secondary">
                      Longitude
                    </label>
                    <input
                      type="number"
                      step="0.0001"
                      min="-180"
                      max="180"
                      value={weatherLocation.longitude}
                      onChange={(e) => setWeatherLocation((v) => ({ ...v, longitude: e.target.value }))}
                      className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 font-mono text-xs text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-secondary">
                    Nearby Notification Radius
                  </label>
                  <select
                    value={weatherRadiusKm}
                    onChange={(e) => setWeatherRadiusKm(e.target.value)}
                    className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs font-semibold text-on-surface outline-none focus:border-primary"
                  >
                    <option value="2">2 km</option>
                    <option value="5">5 km</option>
                    <option value="10">10 km</option>
                    <option value="20">20 km</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-secondary">
                    Automatic Alert Cooldown
                  </label>
                  <select
                    value={weatherCooldownMinutes}
                    onChange={(e) => setWeatherCooldownMinutes(e.target.value)}
                    className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs font-semibold text-on-surface outline-none focus:border-primary"
                  >
                    <option value="30">30 minutes</option>
                    <option value="60">1 hour</option>
                    <option value="120">2 hours</option>
                    <option value="240">4 hours</option>
                  </select>
                </div>

                {/* Collapsible Zone Option */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddZone(!showAddZone)}
                    className="flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                  >
                    <Icon name={showAddZone ? 'expand_less' : 'add_location_alt'} size={16} />
                    <span>{showAddZone ? 'Hide zone options' : '+ Save as monitored zone'}</span>
                  </button>

                  {showAddZone && (
                    <div className="mt-3 p-3.5 rounded-xl border border-outline-variant/70 bg-surface-container-low space-y-3 text-xs">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wide text-secondary mb-1.5">
                          Zone Recipients
                        </p>
                        <div className="flex flex-wrap gap-3 font-semibold text-on-surface text-xs">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={weatherZoneAudience.customers}
                              onChange={(e) => setWeatherZoneAudience((v) => ({ ...v, customers: e.target.checked }))}
                              className="accent-primary rounded"
                            />
                            <span>Riders</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={weatherZoneAudience.drivers}
                              onChange={(e) => setWeatherZoneAudience((v) => ({ ...v, drivers: e.target.checked }))}
                              className="accent-primary rounded"
                            />
                            <span>Online Drivers</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={weatherZoneAudience.arrival}
                              onChange={(e) => setWeatherZoneAudience((v) => ({ ...v, arrival: e.target.checked }))}
                              className="accent-primary rounded"
                            />
                            <span>Arrival Prompt</span>
                          </label>
                        </div>
                      </div>

                      {weatherZoneAudience.arrival && (
                        <div>
                          <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-secondary">
                            Arrival Prompt Message
                          </label>
                          <textarea
                            rows={2}
                            maxLength={280}
                            value={arrivalPrompt}
                            onChange={(e) => setArrivalPrompt(e.target.value)}
                            placeholder={`At ${weatherLocation.name || 'this area'}? Book your ride with Torkk.`}
                            className="w-full resize-none rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface outline-none focus:border-primary"
                          />
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={saveWeatherZone}
                        disabled={zoneSaving}
                        className="app-button app-button-primary w-full py-2 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5"
                      >
                        <Icon name="save" size={15} />
                        <span>{zoneSaving ? 'Saving Zone…' : 'Save Monitored Zone'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Live Telemetry & Actions */}
              {weatherError ? (
                <div role="alert" className="flex min-h-40 items-center justify-center rounded-2xl border border-red-300/70 bg-red-50 p-6 text-center text-xs font-semibold text-red-700 dark:bg-red-950/30 dark:text-red-300">
                  {weatherError}
                </div>
              ) : weather ? (
                <div className="space-y-4">
                  {/* 4 Weather Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      ['Temperature', weather.temperatureC == null ? '—' : `${weather.temperatureC}°C`, 'thermostat'],
                      ['Humidity', weather.humidityPercent == null ? '—' : `${weather.humidityPercent}%`, 'humidity_percentage'],
                      ['Wind', weather.windSpeedKmh == null ? '—' : `${weather.windSpeedKmh} km/h`, 'air'],
                      ['Rain chance · 3h', `${weather.precipitationProbability || 0}%`, 'rainy'],
                    ].map(([label, value, icon]) => (
                      <div key={label} className="rounded-xl border border-outline-variant/60 bg-surface-container-low/40 p-3">
                        <div className="flex items-center gap-1.5 text-secondary">
                          <Icon name={icon} size={15} />
                          <span className="text-[10px] font-bold uppercase tracking-wide">{label}</span>
                        </div>
                        <p className="mt-1.5 text-base sm:text-lg font-extrabold text-on-surface tabular-nums">{value}</p>
                      </div>
                    ))}
                  </div>

                  {/* Condition Banner */}
                  <div className={`flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border p-4 transition-colors ${
                    weather.rainLevel === 'none'
                      ? 'border-emerald-300/70 bg-emerald-500/5 dark:bg-emerald-950/20'
                      : weather.rainLevel === 'heavy'
                      ? 'border-red-300/70 bg-red-500/10 dark:bg-red-950/20'
                      : 'border-amber-300/70 bg-amber-500/10 dark:bg-amber-950/20'
                  }`}>
                    <div className="flex items-start gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        weather.rainLevel === 'none'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : weather.rainLevel === 'heavy'
                          ? 'bg-red-500/10 text-red-600 dark:text-red-400'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      }`}>
                        <Icon name={weather.rainLevel === 'none' ? 'wb_sunny' : 'umbrella'} size={22} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-on-surface capitalize">
                          {weather.rainLevel === 'none' ? 'Clear Conditions' : `${weather.rainLevel} Rain Impact`}
                        </p>
                        <p className="mt-0.5 text-xs text-secondary leading-relaxed">
                          {weather.rainLevel === 'none'
                            ? 'Standard fare estimates. No weather adjustment is active.'
                            : `Rain forecast up to ${weather.rainMmPerHour} mm/h. Rain fare increase active. ${weather.impact?.recommendation || ''}`}
                        </p>
                        <p className="mt-1 text-[10px] text-secondary/70 font-mono">
                          Updated {formatDate(weather.observedAt)} • {weather.provider}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!weather || Boolean(weatherDispatching)}
                        onClick={() => sendNearbyWeatherAlert('customers')}
                        className="app-button app-button-primary rounded-xl px-3.5 py-2 text-xs font-bold shadow-soft"
                      >
                        {weatherDispatching === 'customers' ? 'Sending…' : `Send to riders · ${weatherRadiusKm} km`}
                      </button>
                      <button
                        type="button"
                        disabled={!weather || Boolean(weatherDispatching)}
                        onClick={() => sendNearbyWeatherAlert('drivers')}
                        className="app-button app-button-secondary rounded-xl px-3.5 py-2 text-xs font-bold"
                      >
                        {weatherDispatching === 'drivers' ? 'Sending…' : `Send to drivers · ${weatherRadiusKm} km`}
                      </button>
                      <button
                        type="button"
                        disabled={!weather}
                        onClick={() => draftWeatherAlert('all_customers')}
                        className="app-button app-button-secondary rounded-xl px-3 py-2 text-xs font-bold text-secondary hover:text-on-surface"
                      >
                        Draft platform-wide
                      </button>
                    </div>
                  </div>

                  {/* Info callout */}
                  <div className="flex items-start gap-2.5 rounded-xl border border-blue-500/20 bg-blue-500/5 p-3 text-[11px] text-secondary leading-relaxed">
                    <Icon name="info" size={16} className="text-primary shrink-0 mt-0.5" />
                    <p>
                      Nearby rider alerts use the customer app's latest saved location. Driver alerts include online drivers whose GPS location was updated in the last 15 minutes. Every local send asks for confirmation.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex min-h-40 items-center justify-center rounded-2xl border border-dashed border-outline-variant bg-surface/60 text-xs text-secondary">
                  {weatherLoading ? 'Loading live weather…' : 'Weather data will appear here.'}
                </div>
              )}
            </div>
          </section>

          {/* Automatic Alert Controls */}
          <section className="app-card overflow-hidden border border-outline-variant/60 bg-surface shadow-soft rounded-2xl">
            <div className="flex items-center justify-between p-5 sm:p-6 border-b border-outline-variant/60">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Icon name="settings" size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-on-surface">Automatic Alert Controls</h3>
                  <p className="text-xs text-secondary mt-0.5">
                    Manage automated alerts for weather, location, and safety events.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowRulesModal(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-outline-variant/80 hover:border-primary bg-surface hover:bg-surface-container text-xs font-bold text-secondary hover:text-primary transition-all"
              >
                <span>View All Rules</span>
                <Icon name="arrow_forward" size={14} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 p-5 sm:p-6">
              {[
                {
                  key: 'locationArrivalClear',
                  ruleKey: 'locationEnabled',
                  label: 'Location Arrival - Clear Weather',
                  presetKey: 'arrivalMessage',
                  icon: 'cloud',
                  iconColor: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
                  checked: Boolean(contextRules.locationEnabled),
                },
                {
                  key: 'locationArrivalRain',
                  ruleKey: 'locationEnabled',
                  label: 'Location Arrival - Rainy Weather',
                  presetKey: 'arrivalRainMessage',
                  icon: 'rainy',
                  iconColor: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
                  checked: Boolean(contextRules.locationEnabled),
                },
                {
                  key: 'weatherRain',
                  ruleKey: 'weatherEnabled',
                  label: 'Weather Alert - Rain',
                  presetKey: 'weatherRainMessage',
                  icon: 'warning',
                  iconColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                  checked: Boolean(contextRules.weatherEnabled),
                },
                {
                  key: 'weatherClear',
                  ruleKey: 'weatherEnabled',
                  label: 'Weather Alert - Clear Conditions',
                  presetKey: 'weatherClearMessage',
                  icon: 'wb_sunny',
                  iconColor: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
                  checked: Boolean(contextRules.weatherEnabled),
                },
              ].map((card) => (
                <div
                  key={card.key}
                  className="rounded-2xl border border-outline-variant/60 bg-surface p-4 flex items-center justify-between gap-3 shadow-soft hover:border-primary/40 transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${card.iconColor}`}>
                      <Icon name={card.icon} size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-on-surface truncate">
                        {card.label}
                      </p>
                      <p className="text-[11px] text-secondary truncate mt-0.5">
                        {getActivePresetLabel(card.presetKey)}
                      </p>
                    </div>
                  </div>

                  {/* Toggle Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={card.checked}
                    onClick={() => handleToggleRule(card.ruleKey)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none ${
                      card.checked ? 'bg-primary' : 'bg-surface-container-highest dark:bg-gray-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        card.checked ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Rules & Templates Modal */}
          {showRulesModal && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
              <div className="bg-surface border border-outline-variant/60 rounded-3xl max-w-3xl w-full p-6 sm:p-7 shadow-2xl space-y-6 max-h-[92vh] overflow-y-auto">
                {/* Modal Header */}
                <div className="flex items-center justify-between border-b border-outline-variant/60 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Icon name="tune" size={22} />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-on-surface text-base">
                        Automated Dispatch Rules & Templates
                      </h3>
                      <p className="text-xs text-secondary mt-0.5">
                        Configure daily rate limits, quiet hours, and dynamic push templates.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRulesModal(false)}
                    className="p-2 rounded-xl text-secondary hover:text-on-surface hover:bg-surface-container transition-colors"
                  >
                    <Icon name="close" size={20} />
                  </button>
                </div>

                {/* Section 1: Dispatch Controls */}
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-secondary mb-3">
                    Delivery Limits & Timing
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                      contextRules.locationEnabled ? 'border-primary/40 bg-primary/5' : 'border-outline-variant/60 bg-surface'
                    }`}>
                      <input
                        type="checkbox"
                        checked={Boolean(contextRules.locationEnabled)}
                        onChange={(e) => setContextRules((c) => ({ ...c, locationEnabled: e.target.checked }))}
                        className="mt-1 h-4 w-4 accent-primary"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-on-surface">Location alerts</span>
                        <span className="block text-[10px] text-secondary mt-0.5">Geofence arrival triggers</span>
                      </span>
                    </label>

                    <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                      contextRules.weatherEnabled ? 'border-primary/40 bg-primary/5' : 'border-outline-variant/60 bg-surface'
                    }`}>
                      <input
                        type="checkbox"
                        checked={Boolean(contextRules.weatherEnabled)}
                        onChange={(e) => setContextRules((c) => ({ ...c, weatherEnabled: e.target.checked }))}
                        className="mt-1 h-4 w-4 accent-primary"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-on-surface">Weather alerts</span>
                        <span className="block text-[10px] text-secondary mt-0.5">Rain start & severity triggers</span>
                      </span>
                    </label>

                    <div className="rounded-xl border border-outline-variant/60 bg-surface p-3">
                      <label className="block text-[10px] font-bold uppercase tracking-wide text-secondary">
                        Daily push cap
                      </label>
                      <select
                        value={contextRules.dailyLimit}
                        onChange={(e) => setContextRules((c) => ({ ...c, dailyLimit: Number(e.target.value) }))}
                        className="mt-1.5 w-full rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs font-bold text-on-surface outline-none focus:border-primary"
                      >
                        {[1, 2, 3, 4, 5].map((lim) => (
                          <option key={lim} value={lim}>{lim} per user / day</option>
                        ))}
                      </select>
                    </div>

                    <div className="rounded-xl border border-outline-variant/60 bg-surface p-3">
                      <label className="block text-[10px] font-bold uppercase tracking-wide text-secondary">
                        Quiet hours window
                      </label>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        <select
                          value={contextRules.quietHoursStart}
                          onChange={(e) => setContextRules((c) => ({ ...c, quietHoursStart: e.target.value }))}
                          className="w-full rounded-lg border border-outline-variant bg-surface px-1.5 py-1.5 text-[11px] font-bold text-on-surface outline-none focus:border-primary"
                        >
                          {Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`).map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                        <select
                          value={contextRules.quietHoursEnd}
                          onChange={(e) => setContextRules((c) => ({ ...c, quietHoursEnd: e.target.value }))}
                          className="w-full rounded-lg border border-outline-variant bg-surface px-1.5 py-1.5 text-[11px] font-bold text-on-surface outline-none focus:border-primary"
                        >
                          {Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`).map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: Templates */}
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-secondary mb-3">
                    Message Templates
                  </h4>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {[
                      { key: 'arrivalMessage', label: 'Location arrival · clear weather', icon: 'near_me' },
                      { key: 'arrivalRainMessage', label: 'Location arrival · rainy weather', icon: 'umbrella' },
                      { key: 'weatherRainMessage', label: 'Weather alert · rain', icon: 'rainy' },
                      { key: 'weatherClearMessage', label: 'Weather alert · clear conditions', icon: 'wb_sunny' },
                    ].map(({ key, label, icon }) => {
                      const presets = CONTEXT_MESSAGE_PRESETS[key] || []
                      const selectedPreset = presets.find((p) => p.text === contextRules[key])?.id || 'custom'
                      return (
                        <div key={key} className="rounded-2xl border border-outline-variant/60 bg-surface-container-low/40 p-4 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-xs font-bold text-on-surface">
                              <Icon name={icon} size={15} className="text-primary" />
                              <span>{label}</span>
                            </span>
                            <span className="text-[10px] text-secondary font-mono">
                              {String(contextRules[key] || '').length}/280
                            </span>
                          </div>

                          <select
                            value={selectedPreset}
                            onChange={(e) => {
                              const match = presets.find((item) => item.id === e.target.value)
                              if (match) setContextRules((c) => ({ ...c, [key]: match.text }))
                            }}
                            className="w-full rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs font-semibold text-on-surface outline-none focus:border-primary"
                          >
                            <option value="custom">Custom message</option>
                            {presets.map((p) => (
                              <option key={p.id} value={p.id}>{p.label}</option>
                            ))}
                          </select>

                          <textarea
                            rows={3}
                            maxLength={280}
                            value={contextRules[key]}
                            onChange={(e) => setContextRules((c) => ({ ...c, [key]: e.target.value }))}
                            className="w-full resize-none rounded-lg border border-outline-variant bg-surface p-2.5 text-xs text-on-surface outline-none focus:border-primary leading-relaxed"
                          />
                        </div>
                      )
                    })}
                  </div>
                </div>

                {contextRulesError && (
                  <p role="alert" className="rounded-xl border border-red-300/70 bg-red-50 p-3 text-xs font-semibold text-red-700 dark:bg-red-950/30 dark:text-red-300">
                    {contextRulesError}
                  </p>
                )}

                {/* Modal Footer */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-outline-variant/60">
                  <p className="text-[11px] text-secondary">
                    Quiet hours: {contextRules.quietHoursStart}–{contextRules.quietHoursEnd} IST · Asia/Kolkata
                  </p>
                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => setShowRulesModal(false)}
                      className="app-button app-button-secondary px-4 py-2 text-xs font-bold rounded-xl"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={contextRulesSaving || contextRulesLoading || contextRules.quietHoursStart === contextRules.quietHoursEnd}
                      onClick={saveContextRules}
                      className="app-button app-button-primary px-5 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-soft"
                    >
                      <Icon name="save" size={16} />
                      <span>{contextRulesSaving ? 'Saving…' : 'Save Rules'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Monitored Alert Zones */}
          <section className="app-card overflow-hidden border border-outline-variant/60 bg-surface shadow-soft rounded-2xl">
            <div className="flex items-center justify-between p-5 sm:p-6 border-b border-outline-variant/60">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <Icon name="pin_drop" size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-on-surface">Monitored Alert Zones</h3>
                  <p className="text-xs text-secondary mt-0.5">
                    Active geofenced locations monitored for weather triggers and rider arrivals.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={fetchWeatherZones}
                disabled={zonesLoading}
                className="app-button app-button-secondary rounded-xl p-2 text-secondary hover:text-on-surface"
                title="Refresh Zones"
              >
                <Icon name="refresh" size={16} className={zonesLoading ? 'animate-spin' : ''} />
              </button>
            </div>

            {weatherZones.length === 0 ? (
              <div className="p-8 text-center">
                <EmptyState
                  icon="location_off"
                  title="No alert zones created yet"
                  description="Use the '+ Save as monitored zone' button in the weather telemetry card above to add geofence zones."
                />
              </div>
            ) : (
              <div className="p-4 sm:p-5 space-y-2.5">
                {weatherZones.map((zone) => (
                  <div
                    key={zone.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-outline-variant/60 bg-surface shadow-soft hover:shadow-md transition-all"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-on-surface">{zone.name}</span>
                        <span className={`rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase ${
                          zone.isEnabled
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'bg-surface-container text-secondary'
                        }`}>
                          {zone.isEnabled ? 'Monitoring' : 'Paused'}
                        </span>
                        <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[9px] font-semibold text-secondary">
                          {zone.lastObservedLevel || 'none'} rain
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-secondary">
                        <span>{zone.latitude}, {zone.longitude}</span>
                        <span>•</span>
                        <span>{zone.radiusKm} km radius</span>
                        <span>•</span>
                        <span>{zone.cooldownMinutes}m cooldown</span>
                        <span>•</span>
                        <span>{zone.notifyCustomers ? 'Riders' : ''}{zone.notifyCustomers && zone.notifyDrivers ? ' + ' : ''}{zone.notifyDrivers ? 'Drivers' : ''}{zone.notifyOnArrival ? ' + Arrival prompt' : ''}</span>
                      </div>
                      <p className="mt-1 text-[10px] text-secondary/70 font-mono">
                        Last checked: {zone.lastCheckedAt ? formatDate(zone.lastCheckedAt) : 'Pending first check'}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => toggleWeatherZone(zone)}
                        className="app-button app-button-secondary rounded-xl px-3 py-1.5 text-xs font-bold"
                      >
                        {zone.isEnabled ? 'Pause' : 'Resume'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteWeatherZone(zone)}
                        className="rounded-xl border border-red-300/60 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30 transition-colors"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Broadcast Composer */}
          <section className="app-card overflow-hidden border border-outline-variant/60 bg-surface shadow-soft rounded-2xl">
            <div className="flex items-center gap-3 p-5 sm:p-6 border-b border-outline-variant/60">
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Icon name="campaign" size={22} />
              </div>
              <div>
                <h3 className="font-extrabold text-on-surface text-base">Create Platform Broadcast</h3>
                <p className="text-xs text-secondary mt-0.5">
                  Dispatch platform announcements or targeted push messages.
                </p>
              </div>
            </div>

            <div className="grid gap-6 p-5 sm:p-6 xl:grid-cols-[1.3fr_0.7fr]">
              {/* Form Controls */}
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1.5 block font-bold uppercase tracking-wide text-secondary text-[10px]">
                      Target Audience
                    </label>
                    <select
                      value={form.targetAudience}
                      onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-semibold focus:border-primary outline-none"
                    >
                      <option value="all_customers">All Customers (Riders)</option>
                      <option value="all_drivers">All Driver Partners</option>
                      <option value="online_drivers">Online Fleet Only</option>
                      <option value="offline_drivers">Offline Drivers Only</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block font-bold uppercase tracking-wide text-secondary text-[10px]">
                      Dispatch Channel
                    </label>
                    <select
                      value={form.channel}
                      onChange={(e) => setForm({ ...form, channel: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-semibold focus:border-primary outline-none"
                    >
                      <option value="push">Push Notification</option>
                      <option value="in_app">In-App Banner</option>
                      <option value="email">Email Digest</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block font-bold uppercase tracking-wide text-secondary text-[10px]">
                    Announcement Title
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Surge Warning: Heavy rain across operational zone"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-semibold focus:border-primary outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block font-bold uppercase tracking-wide text-secondary text-[10px]">
                    Message Content
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Enter message body to be transmitted..."
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface leading-relaxed focus:border-primary outline-none resize-none"
                  />
                </div>

                {showSchedule && (
                  <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/60 space-y-1.5">
                    <label className="block font-bold text-secondary text-[11px]">
                      Schedule Date & Time (IST)
                    </label>
                    <input
                      type="datetime-local"
                      value={scheduleAt}
                      onChange={(e) => setScheduleAt(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-outline-variant bg-surface text-on-surface text-xs focus:border-primary outline-none font-semibold"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowSchedule(!showSchedule)}
                    className="text-xs text-secondary font-bold hover:text-on-surface flex items-center gap-1.5 transition-colors"
                  >
                    <Icon name="schedule" size={16} />
                    <span>{showSchedule ? 'Cancel Scheduling' : 'Schedule for Later'}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    {showSchedule ? (
                      <button
                        type="button"
                        disabled={scheduleLoading}
                        onClick={handleSchedule}
                        className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-soft"
                      >
                        <Icon name="event" size={16} />
                        <span>{scheduleLoading ? 'Scheduling...' : 'Confirm Schedule'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={sendLoading}
                        onClick={handleSendNow}
                        className="app-button app-button-primary px-5 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-soft"
                      >
                        <Icon name="send" size={16} />
                        <span>{sendLoading ? 'Dispatching...' : 'Dispatch Broadcast Now'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Notification Preview */}
              <aside className="flex flex-col rounded-2xl border border-outline-variant/60 bg-surface-container-low/40 p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-primary">Live Preview</p>
                    <p className="text-[11px] text-secondary mt-0.5">Device lockscreen preview</p>
                  </div>
                  <Icon name={form.channel === 'email' ? 'mail' : form.channel === 'in_app' ? 'web' : 'notifications'} size={20} className="text-primary" />
                </div>

                {/* Mobile Notification Mock Card */}
                <div className="mt-4 rounded-2xl border border-outline-variant/60 bg-surface p-4 shadow-soft space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="grid h-6 w-6 place-items-center rounded-lg bg-primary text-white">
                        <Icon name="notifications" size={14} />
                      </span>
                      <span className="text-[11px] font-extrabold text-on-surface">Torkk</span>
                      <span className="text-[10px] text-secondary/70 font-medium">• now</span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-surface-container text-secondary">
                      {formatChannel(form.channel)}
                    </span>
                  </div>

                  <p className="font-extrabold text-xs text-on-surface break-words pt-1">
                    {form.title.trim() || 'Your announcement title'}
                  </p>
                  <p className="text-xs text-secondary whitespace-pre-wrap break-words leading-relaxed">
                    {form.message.trim() || 'Your broadcast message preview will appear here in real time.'}
                  </p>
                </div>

                <div className="mt-3.5 rounded-xl bg-surface p-3 border border-outline-variant/50">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-secondary">Target Audience</p>
                  <p className="text-xs font-extrabold text-on-surface mt-0.5">{formatAudience(form.targetAudience)}</p>
                </div>

                <p className="mt-auto pt-4 text-[10px] text-secondary/70 leading-relaxed">
                  Live preview updates in real time. Dispatches are logged below.
                </p>
              </aside>
            </div>
          </section>

          {/* Campaign History Table */}
          <section className="app-card overflow-hidden border border-outline-variant/60 bg-surface shadow-soft rounded-2xl">
            <div className="p-5 sm:p-6 border-b border-outline-variant/60">
              <h4 className="font-extrabold text-on-surface text-sm">Recent Broadcast Campaigns</h4>
              <p className="text-xs text-secondary mt-0.5">Outbound campaign audit log and delivery performance.</p>
            </div>

            {campaignsLoading ? (
              <div className="p-4">
                <TableSkeleton rows={4} columns={5} />
              </div>
            ) : campaignsError ? (
              <div role="alert" className="p-6 text-center">
                <p className="text-sm text-red-700 dark:text-red-300">{campaignsError}</p>
                <button type="button" onClick={fetchDashboard} className="app-button app-button-secondary mt-3">Retry</button>
              </div>
            ) : campaigns.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon="campaign"
                  title="No broadcasts dispatched yet"
                  description="Compose and dispatch your first platform broadcast using the form above."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-outline-variant/60 bg-surface-container-low text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      <th className="px-5 py-3">Campaign</th>
                      <th className="px-5 py-3">Target Audience</th>
                      <th className="px-5 py-3">Channel</th>
                      <th className="px-5 py-3">Dispatched At</th>
                      <th className="px-5 py-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/40">
                    {campaigns.map((c) => (
                      <tr key={c.id} className="hover:bg-surface-container-low/50 transition-colors">
                        <td className="px-5 py-3.5">
                          <p className="font-bold text-on-surface">{c.title}</p>
                          <p className="text-[11px] text-secondary truncate max-w-sm mt-0.5">{c.message}</p>
                        </td>
                        <td className="px-5 py-3.5 font-medium text-secondary">{formatAudience(c.targetAudience)}</td>
                        <td className="px-5 py-3.5 text-secondary">{formatChannel(c.channel)}</td>
                        <td className="px-5 py-3.5 text-secondary font-mono">{formatDate(c.createdAt || c.sendAt)}</td>
                        <td className="px-5 py-3.5 text-center">
                          <StatusBadge status={c.status || 'sent'} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ════════════════════ TAB 3: Test Dispatch Sandbox ════════════════════ */}
      {activeTab === 'test_dispatch' && (
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="app-card p-6 space-y-5">
            <div className="border-b border-outline-variant/60 pb-3">
              <h3 className="font-bold text-on-surface text-base flex items-center gap-2">
                <Icon name="science" size={20} className="text-primary" />
                <span>Test Notification Dispatch Sandbox</span>
              </h3>
              <p className="text-xs text-secondary mt-0.5">
                Simulate inbound alerts, customer notices, and driver notifications with instant live preview.
              </p>
            </div>

            <form onSubmit={handleExecuteTest} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-secondary mb-1.5">Dispatch Channel</label>
                <div className="flex items-center gap-3">
                  <label className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border cursor-pointer transition-all ${
                    testForm.channel === 'push'
                      ? 'border-primary bg-primary/10 text-primary font-bold'
                      : 'border-outline-variant bg-surface text-secondary'
                  }`}>
                    <input
                      type="radio"
                      name="channel"
                      value="push"
                      checked={testForm.channel === 'push'}
                      onChange={() => setTestForm({ ...testForm, channel: 'push' })}
                      className="sr-only"
                    />
                    <Icon name="notifications" size={16} />
                    <span>Push Notification</span>
                  </label>

                  <label className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border cursor-pointer transition-all ${
                    testForm.channel === 'email'
                      ? 'border-primary bg-primary/10 text-primary font-bold'
                      : 'border-outline-variant bg-surface text-secondary'
                  }`}>
                    <input
                      type="radio"
                      name="channel"
                      value="email"
                      checked={testForm.channel === 'email'}
                      onChange={() => setTestForm({ ...testForm, channel: 'email' })}
                      className="sr-only"
                    />
                    <Icon name="mail" size={16} />
                    <span>Email Dispatch</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-secondary mb-1">Target Persona</label>
                  <select
                    value={testForm.targetRole}
                    onChange={(e) => setTestForm({ ...testForm, targetRole: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface focus:border-primary outline-none font-semibold"
                  >
                    <option value="driver">Driver Partner App</option>
                    <option value="customer">Rider Mobile App</option>
                    <option value="admin">Operations Desk Console</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-secondary mb-1">Notification Priority</label>
                  <select
                    value={testForm.priority}
                    onChange={(e) => setTestForm({ ...testForm, priority: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface focus:border-primary outline-none font-semibold"
                  >
                    <option value="low">Low (Information)</option>
                    <option value="normal">Normal (Operations)</option>
                    <option value="high">High (Trip Alert)</option>
                    <option value="critical">Critical (SOS / Security)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-secondary mb-1">Test Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. SOS Alert: Trip #44 Emergency Triggered"
                  value={testForm.title}
                  onChange={(e) => setTestForm({ ...testForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-semibold focus:border-primary outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-secondary mb-1">Test Payload Message</label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. Customer triggered SOS alert. Dispatching quick-response emergency unit."
                  value={testForm.message}
                  onChange={(e) => setTestForm({ ...testForm, message: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface focus:border-primary outline-none resize-none leading-relaxed"
                />
              </div>

              <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/60 flex items-start gap-3">
                <Icon name="info" size={18} className="text-primary shrink-0 mt-0.5" />
                <p className="text-secondary leading-relaxed">
                  Executing this test will transmit a live notification payload through the backend notification service to the selected audience via the chosen channel.
                </p>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={testSending}
                  className="app-button app-button-primary px-5 py-2.5 text-xs font-bold rounded-xl shadow-soft flex items-center gap-2"
                >
                  {testSending ? (
                    <div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  ) : (
                    <Icon name="bolt" size={16} />
                  )}
                  <span>{testSending ? 'Transmitting...' : 'Dispatch Test Alert'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
