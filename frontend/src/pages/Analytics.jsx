import { useState, useEffect } from 'react'
import Icon from '../components/Icon'
import MapView from '../components/MapView'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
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

  const todayTotal = todayStatus?.total || 0
  const todayCompleted = todayStatus?.completed || 0
  const todayCancelled = todayStatus?.cancelled || 0
  const todayOngoing = todayStatus?.ongoing || 0
  const completionRate = todayTotal > 0 ? Math.round((todayCompleted / todayTotal) * 100) : 0

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
      <PageHeader
        eyebrow="Intelligence & Operations"
        title="Platform Analytics"
        subtitle="Operational telemetry, trip demand density, revenue trajectory, and regional breakdown metrics."
        icon="analytics"
        badge={
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 rounded-full text-[11px] font-semibold">
            <div className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
            <span>{connected ? 'Live Feed Connected' : 'Offline Feed'}</span>
          </div>
        }
        actions={
          <button onClick={handleExport} className="app-btn-secondary flex items-center gap-2">
            <Icon name="download" className="text-[18px]" />
            <span>Export Report</span>
          </button>
        }
      />

      {/* Filter and Control Bar */}
      <div className="app-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value)}
              className="app-select"
            >
              <option value="">All Regions</option>
              {regions.map((region) => (
                <option key={region} value={region}>
                  {region}
                </option>
              ))}
            </select>

            {/* Time Window Switcher */}
            <div className="flex items-center gap-1 p-1 bg-surface-container-low/60 rounded-xl border border-outline-variant/60">
              {['7d', '30d', '90d'].map((r) => {
                const isSelected = period === r
                return (
                  <button
                    key={r}
                    onClick={() => setPeriod(r)}
                    className={`px-3 py-1.5 rounded-lg text-[12px] font-bold transition-all uppercase ${
                      isSelected
                        ? 'bg-surface text-on-surface shadow-xs'
                        : 'text-secondary hover:text-on-surface hover:bg-surface-container/50'
                    }`}
                  >
                    {r}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 text-body-xs text-secondary font-mono-data">
            <span>Range:</span>
            <span className="font-semibold text-on-surface">
              {period === '7d' ? 'Last 7 Days' : period === '30d' ? 'Last 30 Days' : 'Last Quarter (90 Days)'}
            </span>
          </div>
        </div>
      </div>

      {/* Primary KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Total Gross Revenue"
          value={summary ? `₹${(summary.grossRevenue || 0).toLocaleString('en-IN')}` : '—'}
          icon="payments"
          subtext={`${summary?.growthPercentage || 0}% vs previous period`}
          trend={summary?.growthPercentage ? { value: `${summary.growthPercentage}%`, isPositive: summary.growthPercentage >= 0 } : null}
          info="Sum of all completed ride payments in the selected region and time window. Growth compares this period directly to the preceding period."
        />
        <StatCard
          title="Completed Trips"
          value={completedRides?.completed?.toLocaleString('en-IN') || '—'}
          icon="hail"
          subtext={`${completedRides?.todayCompleted || 0} completed today`}
          info="Total rides reaching COMPLETED status within the selected filter criteria. Includes passenger pickups across all vehicle categories."
        />
        <StatCard
          title="Active Platform Users"
          value={activeUsers?.totalActive?.toLocaleString('en-IN') || '—'}
          icon="group"
          subtext={`${activeUsers?.onlineDrivers || 0} drivers active now`}
          info="Aggregate count of active riders and verified drivers who have engaged with the platform during this reporting interval."
        />
      </div>

      {/* Secondary Operational Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard
          title="Avg. Trip Fare"
          value={summary ? `₹${summary.avgFare || 0}` : '—'}
          icon="receipt"
          subtext="Per completed ride"
          info="Average gross value generated per completed passenger ride."
        />
        <StatCard
          title="Online Drivers"
          value={onlineDrivers.count || '0'}
          icon="local_taxi"
          subtext={connected ? 'Live on Redis' : 'Database state'}
          livePulse={connected}
          info="Female drivers currently active on the mobile application and available for dispatch."
        />
        <StatCard
          title="Pending Documents"
          value={pendingVerifications?.pending || 0}
          icon="verified_user"
          subtext="Driver review queue"
          info="Driver profiles awaiting document review and verification."
        />
        <StatCard
          title="Open Tickets"
          value={openTickets?.total || 0}
          icon="support_agent"
          subtext="Support Desk cases"
          info="Unresolved customer or driver support complaints requiring attention."
        />
      </div>

      {/* Map & Demand Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live Driver Map */}
        <div className="lg:col-span-8 app-card overflow-hidden flex flex-col">
          <div className="p-4 sm:p-5 border-b border-outline-variant/60 bg-surface-container-low/30 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-on-surface text-body-md">Live Fleet Coverage</h3>
              <p className="text-[12px] text-secondary">
                {liveDrivers.length} active drivers reporting GPS coordinates in real-time
              </p>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-surface-container-high rounded-full text-[11px] font-semibold text-secondary">
              <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
              <span>{connected ? 'GPS STREAM' : 'OFFLINE'}</span>
            </div>
          </div>
          <div className="h-96 w-full relative">
            <MapView
              center={{ lat: 28.6139, lng: 77.2090 }}
              zoom={11}
              drivers={liveDrivers.map((d) => ({ id: d.id, location: { lat: d.lat, lng: d.lng } }))}
              style={{ width: '100%', height: '100%' }}
            />
          </div>
        </div>

        {/* Booking Demand Intensity */}
        <div className="lg:col-span-4 app-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-4 pb-3 border-b border-outline-variant/60">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                <Icon name="schedule" className="text-[20px]" />
              </div>
              <div>
                <h3 className="font-semibold text-on-surface text-body-md">Peak Hourly Demand</h3>
                <p className="text-[12px] text-secondary">Diurnal ride booking density</p>
              </div>
            </div>

            <div className="space-y-1.5 pt-2">
              {bookingPattern.filter((_, i) => i % 3 === 0).map((hour, ri) => (
                <div key={ri} className="flex items-center gap-2">
                  <span className="text-[11px] font-mono-data text-secondary w-12 text-right">
                    {String(hour.hour).padStart(2, '0')}:00
                  </span>
                  <div
                    className="flex-1 h-3.5 rounded-sm transition-all hover:opacity-80 cursor-pointer bg-primary"
                    style={{
                      opacity: Math.max((hour.intensity || 0) * 0.01, 0.08),
                    }}
                    title={`${hour.rides || 0} rides at ${hour.hour}:00`}
                  />
                  <span className="text-[10px] font-mono-data text-secondary w-8 text-right">
                    {hour.rides || 0}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-outline-variant/60 flex items-center justify-between text-[10px] text-secondary uppercase font-semibold">
            <span>Low Demand</span>
            <div className="flex gap-1">
              {[0.1, 0.3, 0.5, 0.7, 1.0].map((op, i) => (
                <div key={i} className="w-3.5 h-3 rounded-xs bg-primary" style={{ opacity: op }} />
              ))}
            </div>
            <span>Surge Peak</span>
          </div>
        </div>
      </div>

      {/* Bottom Insights Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Routes */}
        <div className="app-card p-6 flex flex-col">
          <div className="flex items-center gap-3 mb-4 pb-3 border-b border-outline-variant/60">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
              <Icon name="alt_route" className="text-[20px]" />
            </div>
            <div>
              <h3 className="font-semibold text-on-surface text-body-md">Top Traffic Corridors</h3>
              <p className="text-[12px] text-secondary">High-frequency trip routes</p>
            </div>
          </div>

          <div className="space-y-3 flex-1">
            {topRoutes.length === 0 ? (
              <p className="text-body-xs text-secondary py-8 text-center">No route telemetry available.</p>
            ) : (
              topRoutes.slice(0, 6).map((route, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 p-2.5 rounded-xl bg-surface-container-low/40 border border-outline-variant/40"
                >
                  <span className="w-6 h-6 rounded-lg bg-primary/10 text-primary text-[11px] font-bold flex items-center justify-center shrink-0">
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-body-xs font-semibold text-on-surface truncate">{route.route}</p>
                  </div>
                  <span className="text-body-xs font-mono-data font-bold text-primary shrink-0">
                    {route.rides} rides
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* City Breakdown */}
        <div className="app-card p-6 flex flex-col">
          <div className="flex items-center gap-3 mb-4 pb-3 border-b border-outline-variant/60">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
              <Icon name="location_city" className="text-[20px]" />
            </div>
            <div>
              <h3 className="font-semibold text-on-surface text-body-md">Regional Distribution</h3>
              <p className="text-[12px] text-secondary">Passenger volume by city</p>
            </div>
          </div>

          <div className="space-y-3 flex-1">
            {cityBreakdown.length === 0 ? (
              <p className="text-body-xs text-secondary py-8 text-center">No city telemetry available.</p>
            ) : (
              cityBreakdown.slice(0, 6).map((city, i) => {
                const maxVol = Math.max(cityBreakdown[0]?.customers || 1, 1)
                const pct = Math.min(((city.customers || 0) / maxVol) * 100, 100)
                return (
                  <div key={i} className="space-y-1">
                    <div className="flex items-center justify-between text-body-xs">
                      <span className="font-semibold text-on-surface">{city.city}</span>
                      <span className="font-mono-data text-secondary text-[11px]">
                        {city.customers?.toLocaleString('en-IN')} riders
                      </span>
                    </div>
                    <div className="w-full h-2 bg-surface-container-highest rounded-full overflow-hidden">
                      <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Operational Fulfillment Status */}
        <div className="app-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-4 pb-3 border-b border-outline-variant/60">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                <Icon name="donut_large" className="text-[20px]" />
              </div>
              <div>
                <h3 className="font-semibold text-on-surface text-body-md">Today's Dispatch State</h3>
                <p className="text-[12px] text-secondary">Fulfillment status overview</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-container-low/60 border border-outline-variant/60 text-center mb-5">
              <p className="text-xs font-semibold text-secondary uppercase tracking-wider">Completion Rate</p>
              <p className="text-3xl font-bold text-on-surface tabular-nums mt-1">{completionRate}%</p>
              <p className="text-body-xs text-secondary mt-0.5">{todayCompleted} of {todayTotal} trips fulfilled</p>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-body-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-secondary">Completed</span>
                </div>
                <span className="font-semibold text-on-surface tabular-nums">{todayCompleted}</span>
              </div>

              <div className="flex items-center justify-between text-body-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  <span className="text-secondary">Ongoing / Active</span>
                </div>
                <span className="font-semibold text-on-surface tabular-nums">{todayOngoing}</span>
              </div>

              <div className="flex items-center justify-between text-body-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-error" />
                  <span className="text-secondary">Cancelled</span>
                </div>
                <span className="font-semibold text-on-surface tabular-nums">{todayCancelled}</span>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-outline-variant/60">
            <div className="w-full h-2 rounded-full overflow-hidden flex bg-surface-container-highest">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${todayTotal > 0 ? (todayCompleted / todayTotal) * 100 : 0}%` }}
                title="Completed"
              />
              <div
                className="h-full bg-amber-500 transition-all"
                style={{ width: `${todayTotal > 0 ? (todayOngoing / todayTotal) * 100 : 0}%` }}
                title="Ongoing"
              />
              <div
                className="h-full bg-error transition-all"
                style={{ width: `${todayTotal > 0 ? (todayCancelled / todayTotal) * 100 : 0}%` }}
                title="Cancelled"
              />
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
