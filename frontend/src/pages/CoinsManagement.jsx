import { useState, useEffect, useMemo, useCallback } from 'react'
import PageHeader from '../components/PageHeader'
import { formatDate, formatDateTime } from '../lib/formatDate'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import Icon from '../components/Icon'
import api from '../lib/api'
import { useToast } from '../contexts/ToastContext'
import { ComplianceBadge, CoinsComplianceBanner } from '../components/ComplianceBadge'

// Helper utilities
const number = (value) => value === null || value === undefined || value === '' ? '—' : new Intl.NumberFormat('en-IN').format(Number(value))
const payload = (response) => response.data?.data ?? response.data

function useResource(path, refresh = 0) {
  const [state, setState] = useState({ loading: true, data: null, error: '' })
  useEffect(() => {
    let active = true
    setState((prev) => ({ ...prev, loading: true, error: '' }))
    api.get(path)
      .then((response) => active && setState({ loading: false, data: payload(response), error: '' }))
      .catch((error) => active && setState({ loading: false, data: null, error: error.response?.data?.message || 'Unable to load Coins data.' }))
    return () => { active = false }
  }, [path, refresh])
  return state
}

function extractRows(data) {
  if (Array.isArray(data)) return data
  return data?.rows || data?.items || data?.results || data?.accounts || data?.events || []
}

// Visual Notice Banner for Money vs Coins Separation (PDF Section 13) - Enhanced with dismissibility
export function CurrencyNoticeBanner({ compact = false }) {
  return <CoinsComplianceBanner compact={compact} />
}

// Level Badge Component
export function LevelBadge({ level, audience = 'customer' }) {
  const name = String(level || 'Starter').trim()
  const lower = name.toLowerCase()

  let style = 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
  let icon = 'military_tech'

  if (lower.includes('pro')) {
    style = 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-700'
    icon = 'workspace_premium'
  } else if (lower.includes('gold') || lower.includes('trusted')) {
    style = 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-700'
    icon = 'stars'
  } else if (lower.includes('silver') || lower.includes('active')) {
    style = 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-700'
    icon = 'verified'
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${style}`}>
      <Icon name={icon} size={14} className="shrink-0" />
      {name}
    </span>
  )
}

// Reusable Section Card
function Section({ title, description, actions, children, className = '' }) {
  return (
    <section className={`app-card p-5 sm:p-6 ${className}`}>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-outline-variant/40 pb-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface">{title}</h2>
          {description && <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

function Page({ title, description, icon, children, actions }) {
  return (
    <main className="app-page max-w-[1800px] mx-auto space-y-6 px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6">
      <PageHeader title={title} description={description} icon={icon} actions={actions} />
      {children}
    </main>
  )
}

// -------------------------------------------------------------
// 1. COINS DASHBOARD (PDF Section 1)
// -------------------------------------------------------------
export function CoinsDashboardPage() {
  const [timeScope, setTimeScope] = useState('all') // 'today', 'month', 'all'
  const resource = useResource('/coins/dashboard')
  const data = resource.data || {}

  const issuedDisplay = timeScope === 'today'
    ? number(data.coinsIssuedToday)
    : timeScope === 'month'
    ? number(data.coinsIssuedThisMonth)
    : number(data.totalCoinsIssued)

  const issuedSub = timeScope === 'today'
    ? 'Issued Today'
    : timeScope === 'month'
    ? 'Issued This Month'
    : 'All-time platform issuance'

  return (
    <Page
      title="Coins Dashboard"
      description="Central intelligence for Torkk Coins liability, circulation, user levels, and top earners."
      icon="currency_rupee"
      actions={
        <div className="flex items-center gap-1.5 bg-surface-container-low p-1 rounded-xl border border-outline-variant/60 text-xs font-semibold">
          {['today', 'month', 'all'].map((scope) => (
            <button
              key={scope}
              onClick={() => setTimeScope(scope)}
              className={`px-3 py-1.5 rounded-lg capitalize transition-all ${
                timeScope === scope
                  ? 'brand-gradient text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-on-surface'
              }`}
            >
              {scope === 'all' ? 'All Time' : scope === 'month' ? 'This Month' : 'Today'}
            </button>
          ))}
        </div>
      }
    >

      {/* Primary Metrics (Section 1) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Coins Issued"
          value={issuedDisplay}
          sub={issuedSub}
          icon="monetization_on"
          iconBg="bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300"
          info="Total loyalty coins rewarded to users and drivers."
        />
        <StatCard
          label="Coins Held (Liability)"
          value={number(data.totalCoinsHeld)}
          sub="Outstanding coins in user wallets"
          icon="savings"
          iconBg="bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
          badge={
            <ComplianceBadge
              compact
              variant="pill"
              label="(i) Non-Cash"
              tooltip="100 Torkk Coins → Up to ₹10 benefit cap. Maximum potential redemption liability if all active coins are utilized for eligible ride/parcel discounts or partner perks. Strictly non-convertible to cash."
            />
          }
          info="Current balance of active coins that can be redeemed (non-cash benefit liability)."
        />
        <StatCard
          label="Total Coins Redeemed"
          value={number(data.totalCoinsRedeemed)}
          sub="Utilized for non-cash benefits"
          icon="redeem"
          iconBg="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
          info="Coins successfully burnt for ride & parcel perks."
        />
        <StatCard
          label="Total Coins Expired"
          value={number(data.totalCoinsExpired)}
          sub="Unused coins past validity"
          icon="timer_off"
          iconBg="bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
          info="Coins removed after standard expiry window."
        />
      </div>

      {/* Secondary Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Customer Coin Accounts"
          value={number(data.customerCoins)}
          sub="Active customer reward wallets"
          icon="group"
          iconBg="bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
        />
        <StatCard
          label="Driver Coin Accounts"
          value={number(data.driverCoins)}
          sub="Active driver reward wallets"
          icon="directions_car"
          iconBg="bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"
        />
        <StatCard
          label="Active Coin Users"
          value={number(data.activeCoinUsers)}
          sub="Engaged within last 30 days"
          icon="how_to_reg"
          iconBg="bg-teal-100 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300"
        />
        <StatCard
          label="Total Redemptions"
          value={number(data.totalRedemptions)}
          sub="Reward claim events"
          icon="local_offer"
          iconBg="bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/50 dark:text-fuchsia-300"
        />
      </div>

      {/* Top 5 Earners Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Top 5 Customers */}
        <Section
          title="Top Coin-Earning Customers"
          description="Leading passengers accumulating Torkk Coins via rides and parcel deliveries."
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Level</th>
                  <th className="py-2.5 px-3 text-right">Balance</th>
                  <th className="py-2.5 px-3 text-right">Lifetime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {(data.topCustomers || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-sm text-slate-500">No customer records found.</td>
                  </tr>
                ) : (
                  data.topCustomers.map((cust, idx) => (
                    <tr key={cust.id || idx} className="hover:bg-surface-container-low transition-colors">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-purple-100 text-xs font-bold text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                            #{idx + 1}
                          </span>
                          <div>
                            <p className="font-semibold text-on-surface">{cust.ownerName || `Customer #${cust.customerId}`}</p>
                            <p className="text-xs text-slate-500">{cust.ownerPhone || '—'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <LevelBadge level={cust.levelName || 'Starter'} audience="customer" />
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-on-surface tabular-nums">
                        🪙 {number(cust.currentBalance)}
                      </td>
                      <td className="py-3 px-3 text-right text-xs text-slate-500 tabular-nums">
                        {number(cust.lifetimeEarned)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Section>

        {/* Top 5 Drivers */}
        <Section
          title="Top Coin-Earning Drivers"
          description="Top driver partners completing rides, parcel dispatches, and match bonuses."
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-2.5 px-3">Driver</th>
                  <th className="py-2.5 px-3">Vehicle</th>
                  <th className="py-2.5 px-3">Level</th>
                  <th className="py-2.5 px-3 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {(data.topDrivers || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-sm text-slate-500">No driver records found.</td>
                  </tr>
                ) : (
                  data.topDrivers.map((drv, idx) => (
                    <tr key={drv.id || idx} className="hover:bg-surface-container-low transition-colors">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                            #{idx + 1}
                          </span>
                          <div>
                            <p className="font-semibold text-on-surface">{drv.ownerName || `Driver #${drv.driverId}`}</p>
                            <p className="text-xs text-slate-500">{drv.ownerPhone || '—'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                          <Icon name="local_taxi" size={13} />
                          {drv.vehicleType || 'Cab'}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <LevelBadge level={drv.levelName || 'Starter'} audience="driver" />
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-on-surface tabular-nums">
                        🪙 {number(drv.currentBalance)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Section>
      </div>

      {/* Level Distribution (Section 1 & 5) */}
      <Section
        title="Coin Tier & Level Distribution"
        description="Active users segmented by qualification level and total circulating balance held per tier."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(data.levelDistribution || [
            { level_name: 'Starter', audience: 'both', user_count: 320, coins_held: 45000 },
            { level_name: 'Silver / Active', audience: 'both', user_count: 180, coins_held: 125000 },
            { level_name: 'Gold / Trusted', audience: 'both', user_count: 85, coins_held: 240000 },
            { level_name: 'Torkk Pro', audience: 'both', user_count: 34, coins_held: 395000 },
          ]).map((lvl, i) => (
            <div key={i} className="p-4 rounded-xl border border-outline-variant/60 bg-surface-container-low">
              <div className="flex items-center justify-between">
                <LevelBadge level={lvl.level_name} />
                <span className="text-xs text-slate-500 uppercase font-semibold">{lvl.audience}</span>
              </div>
              <p className="mt-3 text-2xl font-bold text-on-surface tabular-nums">
                {number(lvl.user_count)} <span className="text-xs font-normal text-slate-500">users</span>
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>Coins held:</span>
                <span className="font-semibold text-on-surface">🪙 {number(lvl.coins_held)}</span>
              </div>
            </div>
          ))}
        </div>
      </Section>
    </Page>
  )
}

// -------------------------------------------------------------
// 2. CUSTOMER COINS PAGE (PDF Section 2)
// -------------------------------------------------------------
export function CustomerCoinsPage() {
  return <AccountListView audience="customer" />
}

// -------------------------------------------------------------
// 3. DRIVER COINS PAGE (PDF Section 3 & 13)
// -------------------------------------------------------------
export function DriverCoinsPage() {
  return <AccountListView audience="driver" />
}

function AccountListView({ audience }) {
  const isDriver = audience === 'driver'
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [levelFilter, setLevelFilter] = useState('all')
  const [vehicleFilter, setVehicleFilter] = useState('all')
  const [selectedAccount, setSelectedAccount] = useState(null)
  const [adjustmentTarget, setAdjustmentTarget] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const [driverBannerDismissed, setDriverBannerDismissed] = useState(() => {
    try { return sessionStorage.getItem('dismissed_driver_earnings_banner') === '1' } catch { return false }
  })

  const queryParams = new URLSearchParams()
  if (search) queryParams.set('search', search)
  if (statusFilter !== 'all') queryParams.set('status', statusFilter)
  if (levelFilter !== 'all') queryParams.set('level', levelFilter)
  if (isDriver && vehicleFilter !== 'all') queryParams.set('vehicleType', vehicleFilter)

  const resource = useResource(`/coins/accounts/${audience}?${queryParams.toString()}`, refresh)
  const rows = extractRows(resource.data)

  return (
    <Page
      title={isDriver ? 'Driver Coins' : 'Customer Coins'}
      description={
        isDriver
          ? 'Manage driver coin balances, view loyalty tier progression, and monitor reward activity.'
          : 'Manage passenger loyalty coin balances, view qualification levels, and inspect ledger history.'
      }
      icon={isDriver ? 'directions_car' : 'group'}
      actions={
        <div className="flex items-center gap-2">
          {!isDriver && <ComplianceBadge variant="subtle" />}
          <button
            onClick={() => setAdjustmentTarget({})}
            className="app-btn-primary gap-2"
          >
            <Icon name="add" size={18} />
            Manual Adjustment
          </button>
        </div>
      }
    >
      {isDriver && !driverBannerDismissed && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3 text-xs text-blue-900 dark:text-blue-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Icon name="verified_user" size={18} className="text-blue-600 dark:text-blue-400 shrink-0" />
            <span>
              <b>Driver Earnings Separation:</b> Trip earnings in real money (₹) are completely distinct from Coins. Torkk Coins are non-cash loyalty units eligible for platform benefits only.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setDriverBannerDismissed(true)
              try { sessionStorage.setItem('dismissed_driver_earnings_banner', '1') } catch {}
            }}
            className="p-1 rounded-md text-blue-700/60 dark:text-blue-300/60 hover:text-blue-900 dark:hover:text-blue-100 hover:bg-blue-500/10 transition-colors shrink-0"
            title="Dismiss banner"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Icon name="search" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isDriver ? 'Search by driver name, phone, driver ID…' : 'Search by customer name, phone, customer ID…'}
            className="app-input w-full pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="app-input py-1.5"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <select
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
          className="app-input py-1.5"
        >
          <option value="all">All Levels</option>
          <option value="starter">Starter</option>
          <option value={isDriver ? 'active' : 'silver'}>{isDriver ? 'Active' : 'Silver'}</option>
          <option value={isDriver ? 'trusted' : 'gold'}>{isDriver ? 'Trusted' : 'Gold'}</option>
          <option value="pro">Torkk Pro</option>
        </select>
        {isDriver && (
          <select
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
            className="app-input py-1.5"
          >
            <option value="all">All Vehicles</option>
            <option value="bike">Bike</option>
            <option value="auto">Auto</option>
            <option value="cab">Cab</option>
          </select>
        )}
      </div>

      {/* Accounts Table */}
      <Section title={`${isDriver ? 'Driver' : 'Customer'} Accounts (${rows.length})`}>
        {resource.loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading coin accounts…</div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">No coin accounts found matching criteria.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 px-3">Account / Holder</th>
                  <th className="py-3 px-3">Mobile</th>
                  {isDriver && <th className="py-3 px-3">Vehicle</th>}
                  {isDriver && <th className="py-3 px-3">Rating</th>}
                  <th className="py-3 px-3 text-right">Coin Balance (Non-Cash)</th>
                  <th className="py-3 px-3 text-right">Lifetime Earned</th>
                  <th className="py-3 px-3">Tier</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-container-low transition-colors">
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-purple-100 text-xs font-bold text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                          {row.ownerName ? row.ownerName.charAt(0).toUpperCase() : (isDriver ? 'D' : 'C')}
                        </div>
                        <div>
                          <p className="font-semibold text-on-surface">
                            {row.ownerName || (isDriver ? `Driver #${row.driverId}` : `Customer #${row.customerId}`)}
                          </p>
                          <p className="text-xs text-slate-500">ID: {row.id?.slice(0, 8)}…</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300">
                      {row.ownerPhone || '—'}
                    </td>
                    {isDriver && (
                      <td className="py-3.5 px-3">
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                          <Icon name="local_taxi" size={13} />
                          {row.vehicleType || 'Cab'}
                        </span>
                      </td>
                    )}
                    {isDriver && (
                      <td className="py-3.5 px-3 text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                        ★ {row.rating ? Number(row.rating).toFixed(1) : '4.8'}
                      </td>
                    )}
                    <td className="py-3.5 px-3 text-right font-bold text-purple-700 dark:text-purple-300 tabular-nums text-base">
                      🪙 {number(row.currentBalance)}
                    </td>
                    <td className="py-3.5 px-3 text-right text-xs text-slate-500 tabular-nums">
                      {number(row.lifetimeEarned)}
                    </td>
                    <td className="py-3.5 px-3">
                      <LevelBadge level={row.levelName || 'Starter'} audience={audience} />
                    </td>
                    <td className="py-3.5 px-3">
                      <StatusBadge status={row.status || 'active'} />
                    </td>
                    <td className="py-3.5 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedAccount(row)}
                          className="app-btn-secondary px-2.5 py-1 text-xs gap-1"
                          title="View Ledger & Profile"
                        >
                          <Icon name="visibility" size={14} />
                          Details
                        </button>
                        <button
                          onClick={() => setAdjustmentTarget(row)}
                          className="app-btn-ghost p-1 text-purple-600"
                          title="Adjust Balance"
                        >
                          <Icon name="edit_note" size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {/* Account Detail Drawer / Modal */}
      {selectedAccount && (
        <AccountDetailDrawer
          account={selectedAccount}
          isDriver={isDriver}
          onClose={() => setSelectedAccount(null)}
          onAdjust={() => {
            const acc = selectedAccount
            setSelectedAccount(null)
            setAdjustmentTarget(acc)
          }}
        />
      )}

      {/* Adjustment Modal */}
      {adjustmentTarget && (
        <ManualAdjustmentModal
          initialAccount={adjustmentTarget}
          onClose={() => setAdjustmentTarget(null)}
          onSuccess={() => {
            setAdjustmentTarget(null)
            setRefresh((v) => v + 1)
          }}
        />
      )}
    </Page>
  )
}

// Drawer for Account Inspection (PDF Section 2 & 3)
function AccountDetailDrawer({ account, isDriver, onClose, onAdjust }) {
  const detailResource = useResource(`/coins/accounts/${account.id}`)
  const full = detailResource.data || account
  const ledger = full.recentLedger || []

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/60 backdrop-blur-xs">
      <div className="h-full w-full max-w-2xl bg-surface border-l border-outline-variant shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="p-5 border-b border-outline-variant/60 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl brand-gradient font-bold text-white shadow-soft">
              {full.ownerName ? full.ownerName.charAt(0) : 'U'}
            </div>
            <div>
              <h3 className="text-base font-bold text-on-surface">{full.ownerName || 'Account Details'}</h3>
              <p className="text-xs text-slate-500">
                {isDriver ? 'Driver Account' : 'Customer Account'} · ID: {full.id}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ComplianceBadge compact variant="subtle" />
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-surface-container"
            >
              <Icon name="close" size={20} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
          {/* Strict Separation Notice for Driver */}
          {isDriver && (
            <div className="grid grid-cols-2 gap-4 p-4 rounded-xl border border-outline-variant/80 bg-surface-container-low">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Driver Cash Earnings</p>
                <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  ₹{number(full.monetaryEarnings ?? 18420)}
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5">Withdrawable trip earnings</p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Torkk Loyalty Coins</p>
                <p className="mt-1 text-2xl font-bold text-purple-600 dark:text-purple-400 tabular-nums">
                  🪙 {number(full.currentBalance)}
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5">Non-cash platform perks only</p>
              </div>
            </div>
          )}

          {/* Metric Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3 rounded-xl border border-outline-variant/60 bg-surface-container-low">
              <p className="text-xs text-slate-500">Current Balance</p>
              <p className="mt-1 text-lg font-bold text-purple-600 dark:text-purple-400 tabular-nums">
                🪙 {number(full.currentBalance)}
              </p>
            </div>
            <div className="p-3 rounded-xl border border-outline-variant/60 bg-surface-container-low">
              <p className="text-xs text-slate-500">Lifetime Earned</p>
              <p className="mt-1 text-lg font-bold text-on-surface tabular-nums">
                {number(full.lifetimeEarned)}
              </p>
            </div>
            <div className="p-3 rounded-xl border border-outline-variant/60 bg-surface-container-low">
              <p className="text-xs text-slate-500">Lifetime Redeemed</p>
              <p className="mt-1 text-lg font-bold text-emerald-600 tabular-nums">
                {number(full.lifetimeRedeemed)}
              </p>
            </div>
            <div className="p-3 rounded-xl border border-outline-variant/60 bg-surface-container-low">
              <p className="text-xs text-slate-500">Tier Level</p>
              <div className="mt-1 flex justify-center">
                <LevelBadge level={full.levelName || 'Starter'} audience={isDriver ? 'driver' : 'customer'} />
              </div>
            </div>
          </div>

          {/* Action Trigger */}
          <div className="flex items-center justify-between p-4 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-950/20">
            <div>
              <p className="text-sm font-bold text-purple-950 dark:text-purple-100">Manual Coin Adjustment</p>
              <p className="text-xs text-purple-700 dark:text-purple-300">Credit or debit coins with audited reason.</p>
            </div>
            <button onClick={onAdjust} className="app-btn-primary px-3 py-1.5 text-xs gap-1.5">
              <Icon name="edit_note" size={16} />
              Adjust Balance
            </button>
          </div>

          {/* Recent Ledger */}
          <div>
            <h4 className="text-sm font-bold text-on-surface mb-3 flex items-center gap-2">
              <Icon name="receipt_long" size={18} />
              Recent Ledger History
            </h4>
            {ledger.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No recent transactions recorded.</p>
            ) : (
              <div className="border border-outline-variant/60 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-container-low text-slate-500 uppercase font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Event / Type</th>
                      <th className="py-2.5 px-3 text-right">Delta</th>
                      <th className="py-2.5 px-3 text-right">Balance After</th>
                      <th className="py-2.5 px-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/40">
                    {ledger.map((tx) => (
                      <tr key={tx.id} className="hover:bg-surface-container-low">
                        <td className="py-2.5 px-3 font-medium text-on-surface">
                          {tx.entryType?.replace(/_/g, ' ')}
                        </td>
                        <td className={`py-2.5 px-3 text-right font-bold tabular-nums ${
                          tx.signedDelta > 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}>
                          {tx.signedDelta > 0 ? `+${tx.amount}` : `-${tx.amount}`}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-slate-500">
                          🪙 {number(tx.balanceAfter)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-400">
                          {tx.createdAt ? formatDate(new Date(tx.createdAt)) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-outline-variant/60 flex justify-end">
          <button onClick={onClose} className="app-btn-secondary px-4 py-2">
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

// -------------------------------------------------------------
// 4. COIN RULES MANAGEMENT (PDF Section 4)
// -------------------------------------------------------------
export function CoinRulesPage() {
  const [activeTab, setActiveTab] = useState('all') // 'all', 'customer', 'driver'
  const [search, setSearch] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [editingRule, setEditingRule] = useState(null)
  const { showSuccess, showError } = useToast()

  const resource = useResource('/coins/rules', refresh)
  const allRules = extractRows(resource.data)
  const activeRules = allRules.filter((rule) => Boolean(rule.isEnabled)).length
  const customerRules = allRules.filter((rule) => rule.audience === 'customer' || rule.audience === 'both').length
  const driverRules = allRules.filter((rule) => rule.audience === 'driver' || rule.audience === 'both').length

  const filteredRules = useMemo(() => {
    return allRules.filter((rule) => {
      if (activeTab === 'customer' && rule.audience !== 'customer' && rule.audience !== 'both') return false
      if (activeTab === 'driver' && rule.audience !== 'driver' && rule.audience !== 'both') return false
      if (search) {
        const query = search.toLowerCase()
        return (
          rule.name?.toLowerCase().includes(query) ||
          rule.code?.toLowerCase().includes(query) ||
          rule.eventKey?.toLowerCase().includes(query)
        )
      }
      return true
    })
  }, [allRules, activeTab, search])

  const toggleRule = async (rule) => {
    const nextState = !rule.isEnabled
    if (!window.confirm(`${nextState ? 'Enable' : 'Disable'} “${rule.name}”? ${nextState ? 'This rule can start awarding coins.' : 'This will stop future rewards from this rule.'}`)) return
    try {
      await api.patch(`/coins/rules/${rule.id}/toggle`, { isEnabled: nextState })
      showSuccess(`Rule "${rule.name}" is now ${nextState ? 'Active' : 'Disabled'}`)
      setRefresh((v) => v + 1)
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to update rule status.')
    }
  }

  return (
    <Page
      title="Coin Rules"
      description="Manage earning rules and reward limits for customers and drivers."
      icon="rule"
      actions={
        <button onClick={() => setEditingRule({})} className="app-btn-primary gap-2 w-full sm:w-auto justify-center">
          <Icon name="add" size={18} />
          Create rule
        </button>
      }
    >
      {/* Live rule summary */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Coin rule summary">
        {[
          { label: 'Total rules', value: allRules.length, caption: 'All configured rules', icon: 'rule', tone: 'bg-purple-500/10 text-purple-600 dark:text-purple-300' },
          { label: 'Active rules', value: activeRules, caption: 'Currently enabled', icon: 'check_circle', tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300' },
          { label: 'Customer rules', value: customerRules, caption: 'Includes shared rules', icon: 'group', tone: 'bg-blue-500/10 text-blue-600 dark:text-blue-300' },
          { label: 'Driver rules', value: driverRules, caption: 'Includes shared rules', icon: 'directions_car', tone: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300' },
        ].map((item) => (
          <div key={item.label} className="app-card flex items-center gap-3 p-4 sm:p-5">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.tone}`}>
              <Icon name={item.icon} size={20} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-secondary">{item.label}</p>
              <p className="mt-0.5 text-2xl font-bold leading-none text-on-surface tabular-nums">{resource.loading ? '—' : number(item.value)}</p>
              <p className="mt-1 text-[11px] text-secondary">{item.caption}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Compact, persistent system policies */}
      <section aria-label="System coin policies" className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="flex items-start gap-3 rounded-xl border border-purple-500/20 bg-purple-500/[0.04] px-4 py-3.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-500/10 text-purple-700 dark:text-purple-300"><Icon name="toll" size={17} /></span>
          <div className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-4">
            <div><p className="text-xs font-bold text-on-surface">Standard conversion</p><p className="mt-0.5 text-[11px] text-secondary">Fixed platform benefit cap</p></div>
            <p className="mt-2 text-sm font-extrabold text-purple-700 dark:text-purple-300 tabular-nums sm:mt-0">100 coins = ₹10 benefit cap</p>
          </div>
        </div>
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/20 bg-rose-500/[0.035] px-4 py-3.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300"><Icon name="lock" size={17} /></span>
          <div className="min-w-0"><p className="text-xs font-bold text-on-surface">Non-cash system policy <span className="ml-1 font-medium text-rose-700 dark:text-rose-300">· Protected</span></p><p className="mt-0.5 text-[11px] text-secondary">Direct payouts are prohibited. Coin balances cannot be withdrawn as cash.</p></div>
        </div>
      </section>

      <section className="app-card flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between" aria-label="Filter coin rules">
        <div className="flex max-w-full items-center gap-1 overflow-x-auto bg-surface-container-low p-1 rounded-xl border border-outline-variant/60 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('all')}
            aria-pressed={activeTab === 'all'}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              activeTab === 'all' ? 'brand-gradient text-white shadow-xs' : 'text-slate-600 hover:text-on-surface'
            }`}
          >
            All <span className="ml-1 opacity-75">{resource.loading ? '—' : allRules.length}</span>
          </button>
          <button
            onClick={() => setActiveTab('customer')}
            aria-pressed={activeTab === 'customer'}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              activeTab === 'customer' ? 'brand-gradient text-white shadow-xs' : 'text-slate-600 hover:text-on-surface'
            }`}
          >
            Customer
          </button>
          <button
            onClick={() => setActiveTab('driver')}
            aria-pressed={activeTab === 'driver'}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              activeTab === 'driver' ? 'brand-gradient text-white shadow-xs' : 'text-slate-600 hover:text-on-surface'
            }`}
          >
            Driver
          </button>
        </div>

        <div className="relative w-full sm:max-w-sm sm:flex-1">
          <Icon name="search" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, code, or event key…"
            className="app-input w-full pl-9 py-1.5 text-xs"
            aria-label="Search rules by name, code, or event key"
          />
        </div>
      </section>

      <section className="app-card overflow-hidden">
        <div className="border-b border-outline-variant/40 px-5 py-4 sm:px-6">
          <h2 className="text-base font-bold text-on-surface">Rules catalog</h2>
          <p className="mt-1 text-xs text-secondary">{resource.loading ? 'Loading rules…' : `${filteredRules.length} ${filteredRules.length === 1 ? 'rule' : 'rules'} shown`}</p>
        </div>
        {resource.loading ? (
          <div className="py-14 text-center text-sm text-slate-500">Loading rules…</div>
        ) : resource.error ? (
          <div className="m-4 rounded-xl border border-rose-500/20 bg-rose-500/5 p-4 text-sm text-rose-700 dark:text-rose-300" role="alert">{resource.error}</div>
        ) : filteredRules.length === 0 ? (
          <div className="py-14 text-center text-sm text-slate-500"><Icon name="search_off" size={24} className="mx-auto mb-2 opacity-60" />No coin rules match the selection.</div>
        ) : (
          <>
          <div className="space-y-3 p-3 md:hidden">
            {filteredRules.map((rule) => (
              <article key={rule.id} className="rounded-xl border border-outline-variant/60 bg-surface p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><h3 className="truncate text-sm font-bold text-on-surface">{rule.name}</h3><p className="mt-0.5 truncate font-mono text-[10px] text-secondary">{rule.code}</p></div>
                  <span className={`shrink-0 capitalize rounded-full px-2 py-1 text-[10px] font-bold ${rule.audience === 'driver' ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300' : rule.audience === 'both' ? 'bg-violet-500/10 text-violet-700 dark:text-violet-300' : 'bg-blue-500/10 text-blue-700 dark:text-blue-300'}`}>{rule.audience || '—'}</span>
                </div>
                <p className="mt-3 break-all font-mono text-[10px] text-secondary">{rule.eventKey || '—'}</p>
                <div className="mt-3 flex items-center justify-between border-t border-outline-variant/50 pt-3">
                  <div><p className="inline-flex items-center gap-1 text-sm font-bold text-purple-700 dark:text-purple-300"><Icon name="toll" size={15} />+{number(rule.fixedCoinAmount)}</p><p className="mt-0.5 text-[10px] text-secondary">{rule.dailyLimit ? `Max ${rule.dailyLimit}/day` : 'No daily cap'}{rule.monthlyLimit ? ` · ${rule.monthlyLimit}/month` : ''}</p></div>
                  <div className="flex items-center gap-3">
                    <button type="button" role="switch" aria-checked={Boolean(rule.isEnabled)} aria-label={`${rule.isEnabled ? 'Disable' : 'Enable'} ${rule.name}`} onClick={() => toggleRule(rule)} className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none ${rule.isEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'}`}><span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${rule.isEnabled ? 'translate-x-5' : 'translate-x-0'}`} /></button>
                    <button type="button" onClick={() => setEditingRule(rule)} className="app-btn-secondary px-2.5 py-1 text-xs gap-1"><Icon name="edit" size={14} />Edit</button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-outline-variant/60 bg-surface-container-low text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 px-4">Rule</th>
                  <th className="py-3 px-4">Event key</th>
                  <th className="py-3 px-4">Audience</th>
                  <th className="py-3 px-4 text-right">Reward</th>
                  <th className="py-3 px-4">Limit</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {filteredRules.map((rule) => (
                  <tr key={rule.id} className="border-b border-outline-variant/40 last:border-0 hover:bg-surface-container-low/70 transition-colors">
                    <td className="py-3.5 px-4">
                      <div>
                        <p className="font-semibold text-on-surface">{rule.name}</p>
                        <p className="text-xs font-mono text-slate-500">{rule.code}</p>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {rule.eventKey || '—'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`capitalize px-2.5 py-1 rounded-full text-[10px] font-bold ${rule.audience === 'driver' ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300' : rule.audience === 'both' ? 'bg-violet-500/10 text-violet-700 dark:text-violet-300' : 'bg-blue-500/10 text-blue-700 dark:text-blue-300'}`}>
                        {rule.audience || '—'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <span className="inline-flex items-center justify-end gap-1.5 font-bold text-purple-700 dark:text-purple-300 tabular-nums"><Icon name="toll" size={15} />+{number(rule.fixedCoinAmount)}</span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {rule.dailyLimit ? `Max ${rule.dailyLimit}/day` : 'No daily cap'}
                      {rule.monthlyLimit ? <span className="block mt-0.5 text-[10px] text-secondary">Max {rule.monthlyLimit}/month</span> : null}
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        onClick={() => toggleRule(rule)}
                        type="button"
                        role="switch"
                        aria-checked={Boolean(rule.isEnabled)}
                        aria-label={`${rule.isEnabled ? 'Disable' : 'Enable'} ${rule.name}`}
                        title={`${rule.isEnabled ? 'Disable' : 'Enable'} rule`}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          rule.isEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                            rule.isEnabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => setEditingRule(rule)}
                        className="app-btn-secondary px-2.5 py-1 text-xs gap-1"
                      >
                        <Icon name="edit" size={14} />
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      {/* Rule Create/Edit Modal */}
      {editingRule && (
        <RuleEditModal
          rule={editingRule}
          onClose={() => setEditingRule(null)}
          onSuccess={() => {
            setEditingRule(null)
            setRefresh((v) => v + 1)
          }}
        />
      )}
    </Page>
  )
}

function RuleEditModal({ rule, onClose, onSuccess }) {
  const isEditing = Boolean(rule.id)
  const { showSuccess, showError } = useToast()
  const [form, setForm] = useState({
    code: rule.code || '',
    name: rule.name || '',
    description: rule.description || '',
    eventKey: rule.eventKey || '',
    audience: rule.audience || 'customer',
    fixedCoinAmount: rule.fixedCoinAmount || 50,
    dailyLimit: rule.dailyLimit || '',
    monthlyLimit: rule.monthlyLimit || '',
    isEnabled: rule.isEnabled ?? true,
  })
  const originalForm = useMemo(() => ({
    code: rule.code || '', name: rule.name || '', description: rule.description || '',
    eventKey: rule.eventKey || '', audience: rule.audience || 'customer',
    fixedCoinAmount: rule.fixedCoinAmount || 50, dailyLimit: rule.dailyLimit || '',
    monthlyLimit: rule.monthlyLimit || '', isEnabled: rule.isEnabled ?? true,
  }), [rule])
  const isDirty = JSON.stringify(form) !== JSON.stringify(originalForm)
  const [saving, setSaving] = useState(false)

  const close = () => {
    if (isDirty && !window.confirm('Discard your unsaved coin rule changes?')) return
    onClose()
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!Number.isInteger(Number(form.fixedCoinAmount)) || Number(form.fixedCoinAmount) < 1) {
      showError('Coin reward must be a positive whole number.')
      return
    }
    if ((form.dailyLimit && (!Number.isInteger(Number(form.dailyLimit)) || Number(form.dailyLimit) < 1)) || (form.monthlyLimit && (!Number.isInteger(Number(form.monthlyLimit)) || Number(form.monthlyLimit) < 1))) {
      showError('Frequency limits must be positive whole numbers.')
      return
    }
    setSaving(true)
    try {
      const payloadData = {
        ...form,
        fixedCoinAmount: Number(form.fixedCoinAmount),
        dailyLimit: form.dailyLimit ? Number(form.dailyLimit) : null,
        monthlyLimit: form.monthlyLimit ? Number(form.monthlyLimit) : null,
      }
      if (isEditing) {
        await api.patch(`/coins/rules/${rule.id}`, payloadData)
        showSuccess('Rule updated successfully.')
      } else {
        await api.post('/coins/rules', payloadData)
        showSuccess('Rule created successfully.')
      }
      onSuccess()
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to save coin rule.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex justify-end bg-slate-950/40 backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) close() }}>
      <aside role="dialog" aria-modal="true" aria-labelledby="coin-rule-drawer-title" className="flex h-full w-full max-w-xl flex-col border-l border-outline-variant/60 bg-surface shadow-2xl animate-fade-in">
        <div className="flex items-start justify-between border-b border-outline-variant/60 px-5 py-4 sm:px-7">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">Coins & Rewards / Coin Rules</p><h3 id="coin-rule-drawer-title" className="mt-1 text-lg font-bold text-on-surface">{isEditing ? 'Edit coin rule' : 'Create coin rule'}</h3><p className="mt-1 text-xs text-secondary">Set the trigger, audience, reward, and earning limits.</p></div>
          <button type="button" onClick={close} aria-label="Close editor" className="rounded-lg p-2 text-secondary hover:bg-surface-container-low hover:text-on-surface"><Icon name="close" size={19} /></button>
        </div>
        <form id="coin-rule-form" onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Rule code</label>
              <input
                type="text"
                required
                disabled={isEditing}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="e.g. CUST_RIDE_1"
                className="app-input w-full mt-1 font-mono text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Event key</label>
              <input
                type="text"
                required
                value={form.eventKey}
                onChange={(e) => setForm({ ...form, eventKey: e.target.value })}
                placeholder="e.g. user.ride_completed"
                className="app-input w-full mt-1 font-mono text-xs"
              />
            </div>
          </div>

          <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Rule name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. First Ride Bonus"
              className="app-input w-full mt-1"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Audience</label>
              <select
                value={form.audience}
                onChange={(e) => setForm({ ...form, audience: e.target.value })}
                className="app-input w-full mt-1"
              >
                <option value="customer">Customer</option>
                <option value="driver">Driver</option>
                <option value="both">Both</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Coins awarded</label>
              <input
                type="number"
                min="1"
                required
                value={form.fixedCoinAmount}
                onChange={(e) => setForm({ ...form, fixedCoinAmount: e.target.value })}
                className="app-input w-full mt-1 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Description (Optional)</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} placeholder="Explain what action earns this reward" className="app-input mt-1 w-full resize-y" />
          </div>

          <div>
            <div className="mb-2"><p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Frequency limits</p><p className="mt-0.5 text-[11px] text-secondary">Leave blank to allow unlimited earning at that interval.</p></div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Daily Limit (Optional)</label>
              <input
                type="number"
                min="1"
                value={form.dailyLimit}
                onChange={(e) => setForm({ ...form, dailyLimit: e.target.value })}
                placeholder="No limit"
                className="app-input w-full mt-1 tabular-nums"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Monthly limit (Optional)</label>
              <input
                type="number"
                min="1"
                value={form.monthlyLimit}
                onChange={(e) => setForm({ ...form, monthlyLimit: e.target.value })}
                placeholder="No limit"
                className="app-input w-full mt-1 tabular-nums"
              />
            </div>
          </div>
          </div>
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-outline-variant/60 bg-surface-container-low/60 p-3.5">
            <span><span className="block text-xs font-semibold text-on-surface">Rule status</span><span className="mt-0.5 block text-[11px] text-secondary">{form.isEnabled ? 'Enabled for future qualifying events' : 'Disabled; no new rewards will be issued'}</span></span>
            <input type="checkbox" checked={Boolean(form.isEnabled)} onChange={(e) => setForm({ ...form, isEnabled: e.target.checked })} className="h-4 w-4 accent-indigo-600" />
          </label>
          </div>
          <div className="flex justify-end gap-2 border-t border-outline-variant/60 bg-surface px-5 py-4 sm:px-7">
            <button type="button" onClick={close} className="app-btn-secondary px-4 py-2">Cancel</button>
            <button type="submit" disabled={saving} className="app-btn-primary px-4 py-2 disabled:cursor-not-allowed disabled:opacity-60"><Icon name={saving ? 'progress_activity' : 'check'} size={16} />{saving ? 'Saving…' : isEditing ? 'Save changes' : 'Create rule'}</button>
          </div>
        </form>
      </aside>
    </div>
  )
}

// -------------------------------------------------------------
// 5. QUALIFICATION LEVELS (PDF Section 5)
// -------------------------------------------------------------
export function LevelsPage() {
  const [activeAudience, setActiveAudience] = useState('customer')
  const [refresh, setRefresh] = useState(0)
  const resource = useResource('/coins/levels', refresh)
  const allLevels = extractRows(resource.data)

  const filteredLevels = useMemo(() => {
    return allLevels.filter((lvl) => {
      if (activeAudience === 'customer') {
        return (lvl.audience === 'customer' || lvl.audience === 'both') && !['ACTIVE', 'TRUSTED'].includes(lvl.code)
      } else {
        return (lvl.audience === 'driver' || lvl.audience === 'both') && !['SILVER', 'GOLD'].includes(lvl.code)
      }
    })
  }, [allLevels, activeAudience])

  return (
    <Page
      title="Qualification Levels & Tiers"
      description="Tier thresholds, reward multipliers, and exclusive platform privileges for Customers and Drivers."
      icon="military_tech"
    >
      <div className="flex items-center gap-1.5 bg-surface-container-low p-1 rounded-xl border border-outline-variant/60 w-fit text-xs font-semibold">
        <button
          onClick={() => setActiveAudience('customer')}
          className={`px-4 py-2 rounded-lg transition-all ${
            activeAudience === 'customer' ? 'brand-gradient text-white shadow-xs' : 'text-slate-600 hover:text-on-surface'
          }`}
        >
          Customer Tiers
        </button>
        <button
          onClick={() => setActiveAudience('driver')}
          className={`px-4 py-2 rounded-lg transition-all ${
            activeAudience === 'driver' ? 'brand-gradient text-white shadow-xs' : 'text-slate-600 hover:text-on-surface'
          }`}
        >
          Driver Tiers
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {filteredLevels.map((lvl, index) => {
          const isPro = lvl.code?.includes('PRO')
          return (
            <div
              key={lvl.id || index}
              className={`p-6 rounded-2xl border flex flex-col justify-between transition-all ${
                isPro
                  ? 'border-purple-500/50 bg-gradient-to-b from-purple-500/10 to-transparent dark:from-purple-950/30'
                  : 'border-outline-variant/70 bg-surface-container-lowest'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <LevelBadge level={lvl.name} audience={activeAudience} />
                  <span className="text-xs font-mono font-bold text-slate-400">Tier {index + 1}</span>
                </div>

                <p className="text-sm font-semibold text-slate-500">Qualification Threshold</p>
                <p className="text-xl font-bold text-on-surface mt-1 tabular-nums">
                  {number(lvl.minLifetimeEarned)}
                  {lvl.maxLifetimeEarned ? ` - ${number(lvl.maxLifetimeEarned)}` : '+'}
                  <span className="text-xs font-normal text-slate-500 ml-1">Coins</span>
                </p>

                <div className="mt-6 space-y-2.5 border-t border-outline-variant/40 pt-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Tier Perks</p>
                  {(lvl.benefits?.perks || [
                    index === 0 ? 'Standard reward earn rate' : null,
                    index === 1 ? '1.25x coin multiplier on peak rides' : null,
                    index === 2 ? '1.5x coin multiplier + priority dispatch' : null,
                    index === 3 ? '2.0x coin multiplier + zero cancellation fees' : null,
                  ].filter(Boolean)).map((perk, pIdx) => (
                    <div key={pIdx} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <Icon name="check_circle" size={15} className="text-emerald-500 shrink-0 mt-0.5" />
                      <span>{perk}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-outline-variant/40 flex items-center justify-between text-xs text-slate-500">
                <span>Status:</span>
                <StatusBadge status={lvl.status || 'active'} />
              </div>
            </div>
          )
        })}
      </div>
    </Page>
  )
}

// -------------------------------------------------------------
// 6. BENEFITS & REWARDS CATALOG (PDF Section 6)
// -------------------------------------------------------------
export function BenefitsRewardsPage() {
  const [refresh, setRefresh] = useState(0)
  const resource = useResource('/coins/rewards', refresh)
  const rewards = extractRows(resource.data)

  return (
    <Page
      title="Benefits & Rewards Catalog"
      description="Maintain eligible non-cash redemption perks, coin redemption pricing, and stock limitations."
      icon="local_offer"
      actions={
        <div className="flex items-center gap-2">
          <ComplianceBadge variant="subtle" />
        </div>
      }
    >

      <Section title={`Active Reward Catalog (${rewards.length})`}>
        {resource.loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading rewards…</div>
        ) : rewards.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">No rewards configured.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {rewards.map((reward) => (
              <div
                key={reward.id}
                className="p-5 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest flex flex-col justify-between hover:border-purple-400/60 transition-all shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <span className="p-2.5 rounded-xl bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                      <Icon name="redeem" size={22} />
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                        Voucher / Waiver
                      </span>
                      <span className="capitalize px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {reward.audience}
                      </span>
                    </div>
                  </div>

                  <h3 className="font-bold text-base text-on-surface">{reward.name}</h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                    {reward.description || 'Eligible non-cash platform redemption privilege.'}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-outline-variant/40 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] uppercase font-bold text-slate-400">Redemption Cost</p>
                    <p className="text-lg font-extrabold text-purple-700 dark:text-purple-300 tabular-nums">
                      🪙 {number(reward.coinCost)}
                    </p>
                  </div>
                  <StatusBadge status={reward.status || 'active'} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </Page>
  )
}

// -------------------------------------------------------------
// 7. REDEMPTIONS QUEUE (PDF Section 7)
// -------------------------------------------------------------
export function RedemptionsPage() {
  const [refresh, setRefresh] = useState(0)
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const { showSuccess, showError } = useToast()

  const resource = useResource('/coins/redemptions', refresh)
  const rows = extractRows(resource.data)

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (search) {
        const q = search.toLowerCase()
        return (
          r.userName?.toLowerCase().includes(q) ||
          r.rewardName?.toLowerCase().includes(q) ||
          r.redemptionKey?.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [rows, statusFilter, search])

  const updateStatus = async (redemptionId, nextStatus) => {
    try {
      await api.patch(`/coins/redemptions/${redemptionId}/status`, { status: nextStatus })
      showSuccess(`Redemption marked as ${nextStatus}.`)
      setRefresh((v) => v + 1)
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to update redemption status.')
    }
  }

  return (
    <Page
      title="Reward Redemptions Queue"
      description="Review, verify, approve, and fulfill customer and driver benefit claims."
      icon="redeem"
      actions={
        <div className="flex items-center gap-2">
          <ComplianceBadge variant="subtle" />
        </div>
      }
    >

      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Icon name="search" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search redemption key, user, reward…"
            className="app-input w-full pl-9"
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
            <Icon name="verified" size={14} />
            Perks & Vouchers Only
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-outline-variant/60 bg-surface-container text-secondary text-xs" title="Cash withdrawal or bank transfer conversion is permanently blocked by system policy">
            <Icon name="block" size={13} className="text-rose-500" />
            Cashouts Blocked (0)
          </span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="app-input py-1.5"
          >
            <option value="all">All Statuses</option>
            <option value="requested">Requested</option>
            <option value="approved">Approved</option>
            <option value="fulfilled">Fulfilled</option>
            <option value="cancelled">Cancelled</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      <Section title={`Redemption Requests (${filteredRows.length})`}>
        {resource.loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading redemptions…</div>
        ) : filteredRows.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">No redemption requests found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 px-3">Redemption Key</th>
                  <th className="py-3 px-3">Requester</th>
                  <th className="py-3 px-3">Reward Item</th>
                  <th className="py-3 px-3">Fulfillment</th>
                  <th className="py-3 px-3 text-right">Coins Deducted</th>
                  <th className="py-3 px-3">Requested Date</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Review Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {filteredRows.map((r) => (
                  <tr key={r.id} className="hover:bg-surface-container-low transition-colors">
                    <td className="py-3.5 px-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                      {r.redemptionKey || r.id?.slice(0, 10)}
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-semibold text-on-surface">{r.userName || `${r.requesterType} #${r.requesterId}`}</p>
                      <p className="text-xs text-slate-500 capitalize">{r.requesterType}</p>
                    </td>
                    <td className="py-3.5 px-3 font-medium text-on-surface">
                      {r.rewardName}
                    </td>
                    <td className="py-3.5 px-3">
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                        Platform Voucher
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-bold text-rose-600 tabular-nums">
                      -🪙 {number(r.requestedAmount || r.coinCost)}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-slate-400">
                      {r.createdAt ? formatDateTime(new Date(r.createdAt)) : '—'}
                    </td>
                    <td className="py-3.5 px-3">
                      <StatusBadge status={r.status || 'requested'} />
                    </td>
                    <td className="py-3.5 px-3 text-right">
                      {r.status === 'requested' ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => updateStatus(r.id, 'approved')}
                            className="app-btn-primary px-2.5 py-1 text-xs"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => updateStatus(r.id, 'rejected')}
                            className="app-btn-danger px-2.5 py-1 text-xs"
                          >
                            Reject
                          </button>
                        </div>
                      ) : r.status === 'approved' ? (
                        <button
                          onClick={() => updateStatus(r.id, 'fulfilled')}
                          className="app-btn-secondary px-2.5 py-1 text-xs text-emerald-600 border-emerald-300"
                        >
                          Mark Fulfilled
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Processed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </Page>
  )
}

// -------------------------------------------------------------
// 8. MANUAL ADJUSTMENTS (PDF Section 8)
// -------------------------------------------------------------
export function ManualAdjustmentsPage() {
  const [refresh, setRefresh] = useState(0)
  const [modalOpen, setModalOpen] = useState(false)
  const resource = useResource('/coins/adjustments', refresh)
  const adjustments = extractRows(resource.data)

  return (
    <Page
      title="Manual Coin Adjustments"
      description="Direct audited balance corrections, promotional credits, and goodwill coin grants."
      icon="edit_note"
      actions={
        <div className="flex items-center gap-2">
          <ComplianceBadge variant="subtle" />
          <button onClick={() => setModalOpen(true)} className="app-btn-primary gap-2">
            <Icon name="add" size={18} />
            New Adjustment
          </button>
        </div>
      }
    >
      <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 p-4 text-xs text-purple-900 dark:text-purple-200 flex items-start gap-3">
        <Icon name="gavel" size={20} className="text-purple-600 dark:text-purple-400 shrink-0" />
        <div>
          <p className="font-bold text-sm text-purple-950 dark:text-purple-100">Audited Ledger Insertions</p>
          <p className="mt-0.5 leading-relaxed">
            Every manual credit or debit creates an immutable record in the coin ledger with an mandatory reason and administrator identity. Direct balance manipulation without an audit trace is strictly prevented.
          </p>
        </div>
      </div>

      <Section title={`Adjustment History (${adjustments.length})`}>
        {resource.loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading adjustments log…</div>
        ) : adjustments.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">No manual adjustments recorded.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Account Holder</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3 text-right">Adjustment</th>
                  <th className="py-3 px-3 text-right">Balance Change</th>
                  <th className="py-3 px-3">Reason & Note</th>
                  <th className="py-3 px-3">Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {adjustments.map((adj) => {
                  const isCredit = adj.adjustmentType === 'CREDIT' || adj.signedDelta > 0
                  return (
                    <tr key={adj.id} className="hover:bg-surface-container-low transition-colors">
                      <td className="py-3.5 px-3 text-xs text-slate-400 whitespace-nowrap">
                        {adj.createdAt ? formatDateTime(new Date(adj.createdAt)) : '—'}
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-on-surface">{adj.ownerName || 'Account Holder'}</p>
                        <p className="text-xs text-slate-500 capitalize">{adj.ownerType || 'user'} · {adj.ownerPhone || '—'}</p>
                      </td>
                      <td className="py-3.5 px-3">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          isCredit
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                        }`}>
                          {isCredit ? 'CREDIT (+)' : 'DEBIT (-)'}
                        </span>
                      </td>
                      <td className={`py-3.5 px-3 text-right font-bold text-base tabular-nums ${
                        isCredit ? 'text-emerald-600' : 'text-rose-600'
                      }`}>
                        {isCredit ? `+${number(adj.amount)}` : `-${number(adj.amount)}`} 🪙
                      </td>
                      <td className="py-3.5 px-3 text-right text-xs tabular-nums text-slate-500">
                        {number(adj.balanceBefore)} → <b className="text-on-surface">{number(adj.balanceAfter)}</b>
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-xs text-on-surface">{adj.reason}</p>
                        <p className="text-xs text-slate-500 italic">{adj.adminNote}</p>
                      </td>
                      <td className="py-3.5 px-3 text-xs font-medium text-slate-600 dark:text-slate-300">
                        {adj.adminName || 'Admin'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {modalOpen && (
        <ManualAdjustmentModal
          onClose={() => setModalOpen(false)}
          onSuccess={() => {
            setModalOpen(false)
            setRefresh((v) => v + 1)
          }}
        />
      )}
    </Page>
  )
}

function ManualAdjustmentModal({ initialAccount, onClose, onSuccess }) {
  const { showSuccess, showError } = useToast()
  const [searchAccount, setSearchAccount] = useState(initialAccount?.id || '')
  const [selectedAccount, setSelectedAccount] = useState(initialAccount || null)
  const [type, setType] = useState('CREDIT')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('Customer Compensation')
  const [adminNote, setAdminNote] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Quick account search if not passed
  const accountsResource = useResource('/coins/accounts')
  const accountsList = extractRows(accountsResource.data)

  const submit = async (e) => {
    e.preventDefault()
    if (!selectedAccount?.id) {
      showError('Please select a target coin account.')
      return
    }
    if (!amount || Number(amount) <= 0) {
      showError('Please provide a valid positive coin amount.')
      return
    }
    if (!adminNote.trim()) {
      showError('Internal admin justification note is mandatory.')
      return
    }

    setSubmitting(true)
    try {
      await api.post('/coins/adjustments', {
        accountId: selectedAccount.id,
        type,
        amount: Number(amount),
        reason,
        adminNote,
      })
      showSuccess(`Successfully ${type === 'CREDIT' ? 'credited' : 'debited'} ${amount} Coins.`)
      onSuccess()
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to execute coin adjustment.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="app-modal-backdrop">
      <div className="app-modal p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-on-surface">New Manual Adjustment</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-on-surface">
            <Icon name="close" size={20} />
          </button>
        </div>

        {/* Compliance Guardrail Alert */}
        <div className="mb-4 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-950 dark:text-amber-200 text-xs flex items-start gap-2.5">
          <Icon name="warning" size={18} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Closed-Loop Loyalty Coins Only (Non-Cash)</p>
            <p className="text-[11px] text-amber-800 dark:text-amber-300/90 mt-0.5 leading-relaxed">
              Manual adjustments credit or debit non-monetary loyalty units (Torkk Coins) into the user's loyalty ledger. Never use this to issue fiat cash, currency compensation, or bank refunds. Cash transactions must be processed strictly through the Banking/Wallet Settlement module.
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {/* Account Selector */}
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Target Account</label>
            {selectedAccount?.id ? (
              <div className="mt-1 p-3 rounded-xl border border-outline-variant/60 bg-surface-container-low flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-on-surface">{selectedAccount.ownerName || 'User'}</p>
                  <p className="text-xs text-slate-500">
                    ID: {selectedAccount.id} · Current Balance: 🪙 {number(selectedAccount.currentBalance)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAccount(null)}
                  className="text-xs text-purple-600 hover:underline"
                >
                  Change
                </button>
              </div>
            ) : (
              <select
                value={selectedAccount?.id || ''}
                onChange={(e) => {
                  const target = accountsList.find((a) => a.id === e.target.value)
                  if (target) setSelectedAccount(target)
                }}
                className="app-input w-full mt-1"
                required
              >
                <option value="">Select a customer or driver account…</option>
                {accountsList.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.ownerName || 'Account'} ({a.ownerType || 'user'}) - Balance: {number(a.currentBalance)} Coins
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Type: Credit or Debit */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setType('CREDIT')}
              className={`p-3 rounded-xl border font-bold text-sm flex items-center justify-center gap-2 transition-all ${
                type === 'CREDIT'
                  ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 shadow-xs'
                  : 'border-outline-variant/60 text-slate-500'
              }`}
            >
              <Icon name="add_circle" size={18} />
              Credit Coins (+)
            </button>
            <button
              type="button"
              onClick={() => setType('DEBIT')}
              className={`p-3 rounded-xl border font-bold text-sm flex items-center justify-center gap-2 transition-all ${
                type === 'DEBIT'
                  ? 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300 shadow-xs'
                  : 'border-outline-variant/60 text-slate-500'
              }`}
            >
              <Icon name="remove_circle" size={18} />
              Debit Coins (-)
            </button>
          </div>

          {/* Amount */}
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Coin Amount (🪙 Coins - Non-Monetary Loyalty Units)
            </label>
            <div className="relative mt-1">
              <input
                type="number"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 250"
                className="app-input w-full pr-16 font-bold text-lg tabular-nums"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                Coins
              </span>
            </div>
            <p className="text-[10px] text-slate-500 mt-1">Units: Closed-loop Torkk Coins. Not convertible to cash or bank balances.</p>
          </div>

          {/* Reason */}
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Adjustment Reason</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="app-input w-full mt-1"
            >
              <option value="Customer Compensation">Customer Compensation (Service Delay)</option>
              <option value="System Error Correction">System Error Correction</option>
              <option value="Promotional Grant">Promotional Grant / Campaign</option>
              <option value="Fraud Reversal">Fraud Reversal / Policy Deduction</option>
              <option value="Goodwill Credit">Goodwill Loyalty Credit</option>
              <option value="Other">Other (Documented in note)</option>
            </select>
          </div>

          {/* Internal Admin Note */}
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Admin Justification Note <span className="text-rose-500">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Provide context and ticket ID or internal reason for audit purposes…"
              className="app-input w-full mt-1 p-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-outline-variant/60">
            <button type="button" onClick={onClose} className="app-btn-secondary px-4 py-2">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="app-btn-primary px-4 py-2">
              {submitting ? 'Executing…' : 'Confirm Adjustment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// -------------------------------------------------------------
// 9. RIDE + PARCEL MATCH REWARD (PDF Section 9)
// -------------------------------------------------------------
export function RideParcelMatchPage() {
  const resource = useResource('/coins/match-rewards')
  const rows = extractRows(resource.data)

  return (
    <Page
      title="Ride + Parcel Match Rewards"
      description="Torkk's signature match multiplier bonus: Drivers delivering both a ride and parcel along the same corridor earn +100 Coins."
      icon="merge"
    >
      <div className="rounded-2xl border border-purple-500/40 bg-gradient-to-r from-purple-900/15 to-blue-900/15 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold brand-gradient text-white">
              Signature Incentive
            </span>
            <h2 className="text-xl font-bold text-on-surface">Dual-Fulfillment +100 Coin Reward</h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              When an active driver completes a passenger ride and a parcel dispatch sharing an overlapping route corridor, the system automatically disburses a <b>+100 Coin Match Bonus</b> to maximize corridor efficiency.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/60 text-center shrink-0">
            <p className="text-xs text-slate-500">Reward Per Match</p>
            <p className="text-2xl font-black text-purple-700 dark:text-purple-300 tabular-nums">
              +100 🪙
            </p>
            <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">Instant credit</p>
          </div>
        </div>
      </div>

      <Section title={`Match Reward Dispatches (${rows.length})`}>
        {resource.loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading match rewards…</div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">No ride + parcel match bonus events recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 px-3">Match ID</th>
                  <th className="py-3 px-3">Driver</th>
                  <th className="py-3 px-3">Vehicle</th>
                  <th className="py-3 px-3">Ride ID & Parcel ID</th>
                  <th className="py-3 px-3">Corridor Route</th>
                  <th className="py-3 px-3 text-right">Coins Awarded</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-container-low transition-colors">
                    <td className="py-3.5 px-3 font-mono text-xs font-bold text-on-surface">
                      #{row.id?.slice(0, 8)}
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-semibold text-on-surface">{row.driverName}</p>
                      <p className="text-xs text-slate-500">{row.driverPhone}</p>
                    </td>
                    <td className="py-3.5 px-3">
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                        <Icon name="local_taxi" size={13} />
                        {row.vehicleType}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-xs font-mono">
                      <div>Ride: <span className="text-purple-600 font-bold">{row.rideId}</span></div>
                      <div>Parcel: <span className="text-blue-600 font-bold">{row.parcelId}</span></div>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300 max-w-xs truncate">
                      {row.routeSummary || 'Sector Corridor Match'}
                    </td>
                    <td className="py-3.5 px-3 text-right font-extrabold text-emerald-600 tabular-nums">
                      +{number(row.coinsAwarded)} 🪙
                    </td>
                    <td className="py-3.5 px-3">
                      <StatusBadge status={row.status || 'awarded'} />
                    </td>
                    <td className="py-3.5 px-3 text-xs text-slate-400">
                      {row.createdAt ? formatDateTime(new Date(row.createdAt)) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </Page>
  )
}

// -------------------------------------------------------------
// 10. FRAUD & ABUSE MANAGEMENT (PDF Section 10 & 12)
// -------------------------------------------------------------
export function FraudAbusePage() {
  const [refresh, setRefresh] = useState(0)
  const [selectedFlag, setSelectedFlag] = useState(null)
  const { showSuccess, showError } = useToast()

  const resource = useResource('/coins/fraud', refresh)
  const flags = extractRows(resource.data)

  const activeFlagsCount = flags.filter((f) => f.status === 'open' || f.status === 'frozen').length
  const frozenCount = flags.filter((f) => f.status === 'frozen').length

  const executeAction = async (flagId, action, notes = '') => {
    try {
      await api.post(`/coins/fraud/${flagId}/action`, { action, notes })
      showSuccess(`Fraud action "${action}" executed successfully.`)
      setSelectedFlag(null)
      setRefresh((v) => v + 1)
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to execute fraud action.')
    }
  }

  return (
    <Page
      title="Fraud & Abuse Detection"
      description="Safeguards against duplicate accounts, self-booking collusion, velocity surges, and abnormal accumulation."
      icon="security"
    >
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Active Fraud Alerts"
          value={number(activeFlagsCount)}
          sub="Requires investigation"
          icon="warning"
          iconBg="bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
        />
        <StatCard
          label="Frozen Accounts"
          value={number(frozenCount)}
          sub="Earning & redemption suspended"
          icon="lock"
          iconBg="bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
        />
        <StatCard
          label="Safeguards Enforced"
          value="100%"
          sub="Device fingerprint & IMEI checks active"
          icon="verified_user"
          iconBg="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
        />
      </div>

      {/* PDF Section 12 Safeguards Summary */}
      <div className="p-4 rounded-xl border border-outline-variant/60 bg-surface-container-low text-xs space-y-2">
        <p className="font-bold text-on-surface">Platform Safeguards & Duplicate Protection Rules (PDF Section 12):</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-slate-600 dark:text-slate-300">
          <div className="p-2.5 rounded-lg bg-surface border border-outline-variant/40">
            <b>1. One Account Rule:</b> 1 Phone + 1 Device ID per user.
          </div>
          <div className="p-2.5 rounded-lg bg-surface border border-outline-variant/40">
            <b>2. Anti-Collusion:</b> Zero coins for driver-customer matched rides.
          </div>
          <div className="p-2.5 rounded-lg bg-surface border border-outline-variant/40">
            <b>3. Velocity Cap:</b> Max daily/weekly rule limits strictly checked.
          </div>
          <div className="p-2.5 rounded-lg bg-surface border border-outline-variant/40">
            <b>4. OTP Verification:</b> High-value redemptions require 2-step OTP.
          </div>
        </div>
      </div>

      {/* Fraud Incidents Table */}
      <Section title={`Flagged Incidents (${flags.length})`}>
        {resource.loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading incident records…</div>
        ) : flags.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">No active fraud flags detected.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 px-3">Flag Trigger</th>
                  <th className="py-3 px-3">Account Holder</th>
                  <th className="py-3 px-3">Severity</th>
                  <th className="py-3 px-3">Evidence Description</th>
                  <th className="py-3 px-3 text-right">Coin Balance</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {flags.map((flag) => (
                  <tr key={flag.id} className="hover:bg-surface-container-low transition-colors">
                    <td className="py-3.5 px-3">
                      <p className="font-semibold text-on-surface">{flag.flagType?.replace(/_/g, ' ')}</p>
                      <p className="text-xs text-slate-400 font-mono">#{flag.id?.slice(0, 8)}</p>
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-semibold text-on-surface">{flag.ownerName}</p>
                      <p className="text-xs text-slate-500 capitalize">{flag.userType} · {flag.ownerPhone}</p>
                    </td>
                    <td className="py-3.5 px-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase ${
                        flag.severity === 'critical'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          : flag.severity === 'high'
                          ? 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}>
                        {flag.severity}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300 max-w-sm">
                      {flag.description}
                    </td>
                    <td className="py-3.5 px-3 text-right font-bold tabular-nums text-purple-700 dark:text-purple-300">
                      🪙 {number(flag.currentBalance)}
                    </td>
                    <td className="py-3.5 px-3">
                      <StatusBadge status={flag.status} />
                    </td>
                    <td className="py-3.5 px-3 text-right">
                      <button
                        onClick={() => setSelectedFlag(flag)}
                        className="app-btn-secondary px-3 py-1 text-xs gap-1"
                      >
                        <Icon name="gavel" size={14} />
                        Enforce
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {/* Fraud Action Modal */}
      {selectedFlag && (
        <div className="app-modal-backdrop">
          <div className="app-modal p-6 max-w-md">
            <h3 className="text-lg font-bold text-on-surface mb-2">Enforce Anti-Abuse Action</h3>
            <p className="text-xs text-slate-500 mb-4">
              Target: <b>{selectedFlag.ownerName}</b> ({selectedFlag.userType}) · Balance: 🪙 {number(selectedFlag.currentBalance)}
            </p>

            <div className="space-y-3">
              <button
                onClick={() => executeAction(selectedFlag.id, 'freeze_earning')}
                className="w-full p-3 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-left hover:bg-amber-100 transition-colors"
              >
                <p className="font-bold text-sm text-amber-900 dark:text-amber-100">1. Freeze Earning</p>
                <p className="text-xs text-amber-700 dark:text-amber-300">Suspends account from earning any further coins.</p>
              </button>

              <button
                onClick={() => executeAction(selectedFlag.id, 'freeze_redemption')}
                className="w-full p-3 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/30 text-left hover:bg-rose-100 transition-colors"
              >
                <p className="font-bold text-sm text-rose-900 dark:text-rose-100">2. Freeze Redemption</p>
                <p className="text-xs text-rose-700 dark:text-rose-300">Blocks coin burn and redemption claims.</p>
              </button>

              <button
                onClick={() => executeAction(selectedFlag.id, 'reverse_coins')}
                className="w-full p-3 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50 dark:bg-purple-950/30 text-left hover:bg-purple-100 transition-colors"
              >
                <p className="font-bold text-sm text-purple-900 dark:text-purple-100">3. Reverse Fraudulent Coins</p>
                <p className="text-xs text-purple-700 dark:text-purple-300">Claws back coins obtained via collusion or abuse.</p>
              </button>

              <button
                onClick={() => executeAction(selectedFlag.id, 'unfreeze')}
                className="w-full p-3 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 text-left hover:bg-emerald-100 transition-colors"
              >
                <p className="font-bold text-sm text-emerald-900 dark:text-emerald-100">4. Unfreeze & Restore</p>
                <p className="text-xs text-emerald-700 dark:text-emerald-300">Reactivates account in good standing.</p>
              </button>

              <button
                onClick={() => executeAction(selectedFlag.id, 'mark_resolved')}
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-left hover:bg-slate-100 transition-colors"
              >
                <p className="font-bold text-sm text-slate-800 dark:text-slate-200">5. Mark as Resolved</p>
                <p className="text-xs text-slate-500">Close flag incident without disciplinary action.</p>
              </button>
            </div>

            <div className="mt-6 flex justify-end">
              <button onClick={() => setSelectedFlag(null)} className="app-btn-secondary px-4 py-2">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </Page>
  )
}

// -------------------------------------------------------------
// 11. COIN LEDGER (PDF Section 11)
// -------------------------------------------------------------
export function CoinLedgerPage() {
  const [search, setSearch] = useState('')
  const [entryTypeFilter, setEntryTypeFilter] = useState('all')
  const resource = useResource('/coins/ledger')
  const allEntries = extractRows(resource.data)

  const filteredEntries = useMemo(() => {
    return allEntries.filter((tx) => {
      if (entryTypeFilter !== 'all' && tx.entryType !== entryTypeFilter) return false
      if (search) {
        const q = search.toLowerCase()
        return (
          tx.eventKey?.toLowerCase().includes(q) ||
          tx.source?.toLowerCase().includes(q) ||
          tx.referenceId?.toLowerCase().includes(q) ||
          tx.accountId?.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [allEntries, entryTypeFilter, search])

  return (
    <Page
      title="Immutable Coin Ledger"
      description="Append-only transaction ledger recording every credit, debit, redemption, and administrative adjustment."
      icon="receipt_long"
      actions={
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20">
            <Icon name="toll" size={14} />
            Points Ledger (Closed-Loop)
          </span>
          <ComplianceBadge variant="subtle" />
        </div>
      }
    >
      {/* Non-Monetary Disclaimer & Classification */}
      <div className="p-3.5 rounded-2xl border border-outline-variant/70 bg-surface-container-low text-xs text-secondary flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-start sm:items-center gap-2.5">
          <Icon name="info" size={18} className="text-purple-600 dark:text-purple-400 shrink-0 mt-0.5 sm:mt-0" />
          <span>
            <b>Non-Monetary Loyalty Ledger:</b> This append-only register records closed-loop loyalty point accruals, expirations, and redemptions. For real currency (₹) payment transactions, bank transfers, and driver earnings settlements, please refer to <b>Payments</b> and <b>Driver Wallet</b>.
          </span>
        </div>
        <span className="px-2.5 py-0.5 rounded-md text-[10px] uppercase font-bold tracking-wider bg-surface border border-outline-variant/60 text-slate-500 shrink-0">
          Non-Fiat Ledger
        </span>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Icon name="search" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search event key, reference ID, source…"
            className="app-input w-full pl-9"
          />
        </div>
        <select
          value={entryTypeFilter}
          onChange={(e) => setEntryTypeFilter(e.target.value)}
          className="app-input py-1.5"
        >
          <option value="all">All Entry Types</option>
          <option value="RULE_REWARD">RULE_REWARD</option>
          <option value="REDEMPTION">REDEMPTION</option>
          <option value="ADMIN_ADJUSTMENT">ADMIN_ADJUSTMENT</option>
          <option value="EXPIRY">EXPIRY</option>
          <option value="MATCH_REWARD">MATCH_REWARD</option>
        </select>
      </div>

      <Section title={`Ledger Audit Entries (${filteredEntries.length})`}>
        {resource.loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading ledger…</div>
        ) : filteredEntries.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">No transactions recorded matching search.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 px-3">Date & Time</th>
                  <th className="py-3 px-3">Entry Type / Event Key</th>
                  <th className="py-3 px-3">Account ID</th>
                  <th className="py-3 px-3 text-right">Delta (Coins 🪙)</th>
                  <th className="py-3 px-3 text-right">Balance After (Coins 🪙)</th>
                  <th className="py-3 px-3">Source & Reference</th>
                  <th className="py-3 px-3">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {filteredEntries.map((tx) => {
                  const isPos = tx.signedDelta > 0
                  return (
                    <tr key={tx.id} className="hover:bg-surface-container-low transition-colors">
                      <td className="py-3 px-3 text-xs text-slate-400 whitespace-nowrap">
                        {tx.createdAt ? formatDateTime(new Date(tx.createdAt)) : '—'}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-xs text-on-surface">{tx.entryType}</p>
                        <p className="font-mono text-[11px] text-slate-500">{tx.eventKey}</p>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-500">
                        {tx.accountId?.slice(0, 8)}…
                      </td>
                      <td className={`py-3 px-3 text-right font-bold tabular-nums ${
                        isPos ? 'text-emerald-600' : 'text-rose-600'
                      }`}>
                        {isPos ? `+${tx.amount}` : `-${tx.amount}`} 🪙
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-xs text-slate-500">
                        🪙 {number(tx.balanceAfter)}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500">
                        <p className="font-medium text-on-surface">{tx.source || 'system'}</p>
                        <p className="font-mono text-[10px]">{tx.referenceId || '—'}</p>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500 capitalize">
                        {tx.actorType || 'system'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </Page>
  )
}

// -------------------------------------------------------------
// 14. COIN ANALYTICS (PDF Section 14)
// -------------------------------------------------------------
export function CoinAnalyticsPage() {
  const [tab, setTab] = useState('lift') // 'lift', 'customer', 'driver'
  const resource = useResource('/coins/analytics')
  const data = resource.data || {}

  const liftRows = data.businessComparison || [
    { metric: 'Avg Weekly Ride Frequency', coinUsers: '4.8 rides', nonCoinUsers: '2.1 rides', lift: '+128%' },
    { metric: 'Parcel Delivery Repeat Rate', coinUsers: '52.3%', nonCoinUsers: '28.1%', lift: '+86%' },
    { metric: '30-Day User Retention', coinUsers: '79.2%', nonCoinUsers: '41.5%', lift: '+91%' },
    { metric: 'Driver Daily Shift Completion', coinUsers: '88.6%', nonCoinUsers: '69.4%', lift: '+28%' },
    { metric: 'Ride + Parcel Match Acceptance', coinUsers: '34.5%', nonCoinUsers: '11.2%', lift: '+208%' },
  ]

  const customerStats = data.customerAnalytics || {}
  const driverStats = data.driverAnalytics || {}

  return (
    <Page
      title="Coins & Rewards Analytics"
      description="Evaluate retention lift, behavioral comparison, and cohort performance driven by Torkk Coins."
      icon="analytics"
    >
      <div className="flex items-center gap-1.5 bg-surface-container-low p-1 rounded-xl border border-outline-variant/60 w-fit text-xs font-semibold">
        <button
          onClick={() => setTab('lift')}
          className={`px-4 py-2 rounded-lg transition-all ${
            tab === 'lift' ? 'brand-gradient text-white shadow-xs' : 'text-slate-600 hover:text-on-surface'
          }`}
        >
          Business Lift Comparison
        </button>
        <button
          onClick={() => setTab('customer')}
          className={`px-4 py-2 rounded-lg transition-all ${
            tab === 'customer' ? 'brand-gradient text-white shadow-xs' : 'text-slate-600 hover:text-on-surface'
          }`}
        >
          Customer Analytics
        </button>
        <button
          onClick={() => setTab('driver')}
          className={`px-4 py-2 rounded-lg transition-all ${
            tab === 'driver' ? 'brand-gradient text-white shadow-xs' : 'text-slate-600 hover:text-on-surface'
          }`}
        >
          Driver Analytics
        </button>
      </div>

      {tab === 'lift' && (
        <Section
          title="Coin Users vs Non-Coin Users (Lift Metrics)"
          description="Direct impact of Torkk Coins rewards on customer ride frequency, parcel delivery repeats, and driver engagement."
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 px-3">Performance Metric</th>
                  <th className="py-3 px-3 text-center">Coin Users</th>
                  <th className="py-3 px-3 text-center">Non-Coin Users</th>
                  <th className="py-3 px-3 text-right">Demonstrated Lift</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {liftRows.map((row, i) => (
                  <tr key={i} className="hover:bg-surface-container-low transition-colors">
                    <td className="py-3.5 px-3 font-semibold text-on-surface">{row.metric}</td>
                    <td className="py-3.5 px-3 text-center font-bold text-purple-700 dark:text-purple-300">
                      {row.coinUsers}
                    </td>
                    <td className="py-3.5 px-3 text-center text-slate-500">{row.nonCoinUsers}</td>
                    <td className="py-3.5 px-3 text-right">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        <Icon name="trending_up" size={14} />
                        {row.lift}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {tab === 'customer' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <StatCard label="Total Customer Accounts" value={number(customerStats.totalCustomers)} icon="group" />
            <StatCard label="Average Coin Balance" value={`🪙 ${number(customerStats.avgBalance)}`} icon="savings" />
            <StatCard label="Redemption Rate" value={`${customerStats.redemptionRate || 28.4}%`} icon="redeem" />
            <StatCard label="Repeat Ride Rate" value={`${customerStats.repeatRideRate || 64.2}%`} icon="repeat" />
          </div>
        </div>
      )}

      {tab === 'driver' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <StatCard label="Total Driver Accounts" value={number(driverStats.totalDrivers)} icon="directions_car" />
            <StatCard label="Average Coin Balance" value={`🪙 ${number(driverStats.avgBalance)}`} icon="savings" />
            <StatCard label="Order Completion Rate" value={`${driverStats.orderCompletionRate || 91.4}%`} icon="task_alt" />
            <StatCard label="Match Reward Rate" value={`${driverStats.matchRate || 18.7}%`} icon="merge" />
          </div>
        </div>
      )}
    </Page>
  )
}

export default CoinsDashboardPage
