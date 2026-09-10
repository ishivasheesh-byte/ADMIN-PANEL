import { useState, useEffect } from 'react'
import Icon from '../components/Icon'
import MapView from '../components/MapView'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'

export default function Analytics() {
  const { connected } = useSocket()
  const [regions, setRegions] = useState([])
  const [selectedRegion, setSelectedRegion] = useState('')
  const [period, setPeriod] = useState('7d')
  const [loading, setLoading] = useState(true)
  
  // Data states
  const [summary, setSummary] = useState(null)
  const [completedRides, setCompletedRides] = useState(null)
  const [activeUsers, setActiveUsers] = useState(null)
  const [onlineDrivers, setOnlineDrivers] = useState({ count: 0, drivers: [] })
  const [pendingVerifications, setPendingVerifications] = useState(null)
  const [openTickets, setOpenTickets] = useState(null)
  const [liveDrivers, setLiveDrivers] = useState([])
  const [bookingPattern, setBookingPattern] = useState([])
  const [topRoutes, setTopRoutes] = useState([])
  const [cityBreakdown, setCityBreakdown] = useState([])
  const [todayStatus, setTodayStatus] = useState(null)
  const [infoCard, setInfoCard] = useState(null)

  // Fetch regions on mount
  useEffect(() => {
    const fetchRegions = async () => {
      try {
        const res = await api.get('/analytics/regions')
        setRegions(res.data.data || [])
      } catch (err) {
        console.error('Failed to fetch regions:', err)
      }
    }
    fetchRegions()
  }, [])

  // Fetch all analytics data when period or region changes
  useEffect(() => {
    const fetchAllAnalytics = async () => {
      setLoading(true)
      const params = new URLSearchParams()
      if (selectedRegion) params.append('region', selectedRegion)
      if (period) params.append('period', period)
      const queryString = params.toString()
      const urlSuffix = queryString ? `?${queryString}` : ''

      try {
        const [
          summaryRes,
          completedRidesRes,
          activeUsersRes,
          onlineDriversRes,
          pendingVerificationsRes,
          openTicketsRes,
          liveDriversRes,
          bookingPatternRes,
          topRoutesRes,
          cityBreakdownRes,
          todayStatusRes,
        ] = await Promise.allSettled([
          api.get(`/analytics/summary${urlSuffix}`),
          api.get(`/analytics/completed-rides${urlSuffix}`),
          api.get('/analytics/active-users'),
          api.get('/analytics/online-drivers'),
          api.get('/analytics/pending-verifications'),
          api.get('/analytics/open-tickets'),
          api.get('/analytics/live-drivers'),
          api.get(`/analytics/booking-pattern${urlSuffix}`),
          api.get(`/analytics/top-routes${urlSuffix}`),
          api.get(`/analytics/city-breakdown${urlSuffix}`),
          api.get(`/analytics/today-status${urlSuffix}`),
        ])

        if (summaryRes.status === 'fulfilled') setSummary(summaryRes.value.data.data)
        if (completedRidesRes.status === 'fulfilled') setCompletedRides(completedRidesRes.value.data.data)
        if (activeUsersRes.status === 'fulfilled') setActiveUsers(activeUsersRes.value.data.data)
        if (onlineDriversRes.status === 'fulfilled') setOnlineDrivers(onlineDriversRes.value.data.data)
        if (pendingVerificationsRes.status === 'fulfilled') setPendingVerifications(pendingVerificationsRes.value.data.data)
        if (openTicketsRes.status === 'fulfilled') setOpenTickets(openTicketsRes.value.data.data)
        if (liveDriversRes.status === 'fulfilled') setLiveDrivers(liveDriversRes.value.data.data || [])
        if (bookingPatternRes.status === 'fulfilled') setBookingPattern(bookingPatternRes.value.data.data || [])
        if (topRoutesRes.status === 'fulfilled') setTopRoutes(topRoutesRes.value.data.data || [])
        if (cityBreakdownRes.status === 'fulfilled') setCityBreakdown(cityBreakdownRes.value.data.data || [])
        if (todayStatusRes.status === 'fulfilled') setTodayStatus(todayStatusRes.value.data.data)
      } catch (err) {
        console.error('Analytics fetch error:', err)
      } finally {
        setLoading(false)
      }
    }

    fetchAllAnalytics()
  }, [period, selectedRegion])

  // Handle export
  const handleExport = async () => {
    try {
      const params = new URLSearchParams()
      if (selectedRegion) params.append('region', selectedRegion)
      if (period) params.append('period', period)
      params.append('format', 'csv')
      const queryString = params.toString()
      
      const response = await api.get(`/analytics/export?${queryString}`, {
        responseType: 'blob',
      })
      
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `torkk-report-${selectedRegion || 'all'}-${period}.csv`)
      document.body.appendChild(link)
      link.click()
      link.remove()
    } catch (err) {
      console.error('Export failed:', err)
    }
  }

  // KPI cards based on new summary endpoint
  const kpis = [
    { 
      key: 'revenue',
      label: 'Total Gross Revenue', 
      value: summary ? `₹${(summary.grossRevenue || 0).toLocaleString()}` : '—', 
      trend: `${summary?.growthPercentage || 0}% growth`, 
      icon: 'payments',
      info: 'Sum of all completed ride payments (amount) in the selected region and time period.\n\nGrowth % compares this period\'s revenue to the same duration immediately before it (e.g. 30d vs prior 30d). Fees are the platform commission deducted from each payment.' 
    },
    { 
      key: 'completed',
      label: 'Completed Rides', 
      value: completedRides?.completed?.toLocaleString() || '—', 
      trend: `${completedRides?.todayCompleted || 0} today`, 
      icon: 'hail',
      info: 'Total rides with status COMPLETED in the selected region and time period.\n\nCompletion rate: (Completed ÷ Total Rides) × 100. Today shows rides completed since midnight.' 
    },
    { 
      key: 'active',
      label: 'Active Platform Users', 
      value: activeUsers?.totalActive?.toLocaleString() || '—', 
      trend: `${activeUsers?.onlineDrivers || 0} online`, 
      icon: 'group',
      info: 'Sum of active customers (status: active) and verified drivers (status: online or offline, isVerified: true).\n\nOnline drivers count includes only those currently connected via the app.' 
    },
  ]

  const safetyKpis = [
    { 
      key: 'avgFare',
      label: 'Avg. Fare', 
      value: summary ? `₹${summary.avgFare || 0}` : '—', 
      trend: 'Per ride',
      info: 'Average final fare across all completed rides in the selected region and time period.\n\nCalculated as: Sum of fareFinal ÷ Number of completed rides.' 
    },
    { 
      key: 'online',
      label: 'Online Drivers', 
      value: onlineDrivers.count || '—', 
      trend: `${connected ? 'Live' : 'Offline'}`,
      info: 'Number of female drivers currently online and available for ride requests.\n\nLive status reflects real-time Redis tracking. If Redis is unavailable, falls back to database status.' 
    },
    { 
      key: 'verifications',
      label: 'Pending Verifications', 
      value: pendingVerifications?.pending || 0, 
      trend: 'Needs review', 
      down: true,
      info: 'Driver documents (license, RC, insurance, etc.) waiting for admin review.\n\nIncludes rejected and approved-today counts for context. High numbers may indicate a backlog needing attention.' 
    },
    { 
      key: 'tickets',
      label: 'Open Tickets', 
      value: openTickets?.total || 0, 
      trend: 'Support',
      info: 'Active support tickets from customers and drivers in OPEN or IN_PROGRESS status.\n\nBroken down by priority: high (safety, payments), medium (account issues), low (general queries).' 
    },
  ]

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-headline-lg font-headline-lg text-on-background">Platform Analytics & Insights</h2>
          <p className="text-body-md text-secondary mt-1">Comprehensive operational health and market growth data.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button 
            onClick={handleExport}
            className="flex items-center gap-2 border border-outline-variant px-4 py-2 rounded-xl text-body-sm font-medium bg-white card-shadow hover:bg-surface-container-low transition-colors"
          >
            <Icon name="download" className="text-sm" /> Export Report
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-outline-variant flex flex-wrap gap-4 items-center">
        <select 
          value={selectedRegion}
          onChange={(e) => setSelectedRegion(e.target.value)}
          className="border border-outline-variant rounded-lg px-3 py-2 text-body-sm bg-white focus:ring-2 focus:ring-primary/20 outline-none"
        >
          <option value="">Region: All Regions</option>
          {regions.map((region) => (
            <option key={region} value={region}>{region}</option>
          ))}
        </select>
        <div className="flex gap-1 bg-surface-container-low rounded-lg p-1">
          {['7d', '30d', '90d'].map((r) => (
            <button
              key={r}
              onClick={() => setPeriod(r)}
              className={`px-3 py-1 rounded-md text-[12px] font-bold transition-colors ${period === r ? 'bg-primary text-on-primary' : 'text-secondary hover:bg-white'}`}
            >
              {r.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></span>
          <span className="text-body-sm text-secondary">Live Data</span>
        </div>
      </div>

      {/* Executive Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {kpis.map((kpi, i) => (
          <div key={i} className="glass-card p-6 rounded-xl shadow-sm relative overflow-hidden cursor-pointer hover:shadow-md transition-shadow" onClick={() => setInfoCard(infoCard === kpi.key ? null : kpi.key)}>
            <div className="flex justify-between items-start">
              <h4 className="text-secondary font-label-md mb-1 uppercase tracking-wider">{kpi.label}</h4>
              <div className="flex items-center gap-2">
                <Icon name={kpi.icon} className="text-primary/30" />
                <button onClick={e => { e.stopPropagation(); setInfoCard(infoCard === kpi.key ? null : kpi.key) }}
                  className="w-5 h-5 rounded-full bg-surface-container flex items-center justify-center text-secondary hover:bg-surface-container-high transition-colors">
                  <span className="text-[12px] font-bold">i</span>
                </button>
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <p className="font-display text-headline-lg text-on-background">{kpi.value}</p>
              <span className="text-[12px] font-bold px-2 py-0.5 rounded-full text-green-600 bg-green-100">{kpi.trend}</span>
            </div>
            {infoCard === kpi.key && (
              <div className="mt-3 p-3 rounded-lg bg-surface-container-low border border-outline-variant text-xs text-secondary leading-relaxed whitespace-pre-line" onClick={e => e.stopPropagation()}>
                {kpi.info}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Safety & Efficiency */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
        {safetyKpis.map((kpi, i) => (
          <div key={i} className="glass-card p-5 rounded-xl shadow-sm cursor-pointer hover:shadow-md transition-shadow" onClick={() => setInfoCard(infoCard === kpi.key ? null : kpi.key)}>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-secondary font-label-md uppercase tracking-wider text-[11px]">{kpi.label}</h4>
              <button onClick={e => { e.stopPropagation(); setInfoCard(infoCard === kpi.key ? null : kpi.key) }}
                className="w-5 h-5 rounded-full bg-surface-container flex items-center justify-center text-secondary hover:bg-surface-container-high transition-colors">
                <span className="text-[12px] font-bold">i</span>
              </button>
            </div>
            <p className="font-display text-headline-md text-on-background">{kpi.value}</p>
            <span className={`text-[11px] font-bold ${kpi.down ? 'text-amber-600' : 'text-green-600'}`}>{kpi.trend}</span>
            {infoCard === kpi.key && (
              <div className="mt-3 p-3 rounded-lg bg-surface-container-low border border-outline-variant text-xs text-secondary leading-relaxed whitespace-pre-line" onClick={e => e.stopPropagation()}>
                {kpi.info}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Live Driver Map */}
        <div className="lg:col-span-2 glass-card rounded-xl shadow-sm overflow-hidden">
          <div className="p-6 border-b border-outline-variant flex justify-between items-center">
            <div>
              <h3 className="font-headline-md font-bold text-on-background">Live Driver Locations</h3>
              <p className="text-body-sm text-secondary">{liveDrivers.length} drivers online in real-time</p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></span>
              <span className="text-[12px] font-bold text-secondary">{connected ? 'LIVE' : 'OFFLINE'}</span>
            </div>
          </div>
          <div className="h-80">
            <MapView
              center={{ lat: 28.6139, lng: 77.2090 }}
              zoom={11}
              drivers={liveDrivers.map(d => ({ id: d.id, location: { lat: d.lat, lng: d.lng } }))}
              style={{ width: '100%', height: '100%' }}
            />
          </div>
        </div>

        {/* Booking Heatmap */}
        <div className="glass-card rounded-xl shadow-sm p-6">
          <h3 className="font-headline-md font-bold text-on-background mb-1">Peak Booking Patterns</h3>
          <p className="text-body-sm text-secondary mb-4">Hourly demand intensity</p>
          <div className="space-y-1">
            {bookingPattern.filter((_, i) => i % 3 === 0).map((hour, ri) => (
              <div key={ri} className="flex items-center gap-1">
                <span className="text-[9px] font-mono-data text-secondary w-12">{hour.hour}:00</span>
                <div
                  className="flex-1 h-4 rounded-sm transition-all hover:opacity-80 cursor-pointer"
                  style={{ backgroundColor: `rgba(23, 3, 56, ${Math.max(hour.intensity * 0.01, 0.05)})` }}
                  title={`${hour.rides} rides at ${hour.hour}:00`}
                />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between mt-4 text-[9px] text-secondary">
            <span>LOW DEMAND</span>
            <div className="flex gap-0.5">
              {[10, 20, 30, 50, 70, 90].map((o, i) => (
                <div key={i} className="w-3 h-3 rounded-sm" style={{ backgroundColor: `rgba(23, 3, 56, ${o * 0.01})` }}></div>
              ))}
            </div>
            <span>PEAK SURGE</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Top Routes */}
        <div className="glass-card rounded-xl shadow-sm p-6">
          <h3 className="font-headline-md font-bold text-on-background mb-4">Top Routes</h3>
          <div className="space-y-3">
            {topRoutes.length === 0 ? (
              <p className="text-body-sm text-secondary">No route data yet</p>
            ) : (
              topRoutes.map((route, i) => (
                <div key={i} className="flex items-center gap-3 p-2 rounded-lg hover:bg-surface-container-low transition-colors">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary text-[10px] font-bold flex items-center justify-center">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-body-sm font-medium truncate">{route.route}</p>
                  </div>
                  <span className="text-body-sm font-bold text-primary">{route.rides}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* City Breakdown */}
        <div className="glass-card rounded-xl shadow-sm p-6">
          <h3 className="font-headline-md font-bold text-on-background mb-4">City Breakdown</h3>
          <div className="space-y-3">
            {cityBreakdown.length === 0 ? (
              <p className="text-body-sm text-secondary">No city data yet</p>
            ) : (
              cityBreakdown.slice(0, 8).map((city, i) => (
                <div key={i} className="flex items-center gap-3">
                  <span className="text-body-sm font-medium w-24 truncate">{city.city}</span>
                  <div className="flex-1 h-2 bg-surface-container-highest rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${Math.min((city.customers / Math.max(cityBreakdown[0]?.customers || 1, 1)) * 100, 100)}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-secondary w-8 text-right">{city.customers}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Ride Status Donut */}
        <div className="glass-card rounded-xl shadow-sm p-6 flex flex-col items-center justify-center">
          <h3 className="font-headline-md font-bold text-on-background mb-6">Today's Ride Status</h3>
          <div className="relative w-32 h-32">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
              <circle className="stroke-surface-container-highest" cx="18" cy="18" fill="none" r="16" strokeWidth="3" />
              <circle className="stroke-primary" cx="18" cy="18" fill="none" r="16"
                strokeDasharray={`${(todayStatus?.completed || 0) * 100 / Math.max((todayStatus?.total || 1), 1)}, 100`}
                strokeWidth="3" />
              <circle className="stroke-error" cx="18" cy="18" fill="none" r="16"
                strokeDasharray={`${(todayStatus?.cancelled || 0) * 100 / Math.max((todayStatus?.total || 1), 1)}, 100`}
                strokeDashoffset={`-${(todayStatus?.completed || 0) * 100 / Math.max((todayStatus?.total || 1), 1)}`}
                strokeWidth="3" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-headline-lg font-display text-primary">{todayStatus?.total || 0}</span>
              <span className="text-[10px] text-secondary">Today</span>
            </div>
          </div>
          <div className="mt-4 w-full space-y-2">
            <div className="flex justify-between text-body-sm">
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-primary"></div><span className="text-secondary">Completed</span></div>
              <span className="font-bold">{todayStatus?.completed || 0}</span>
            </div>
            <div className="flex justify-between text-body-sm">
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-tertiary"></div><span className="text-secondary">Ongoing</span></div>
              <span className="font-bold">{todayStatus?.ongoing || 0}</span>
            </div>
            <div className="flex justify-between text-body-sm">
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-error"></div><span className="text-secondary">Cancelled</span></div>
              <span className="font-bold">{todayStatus?.cancelled || 0}</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
