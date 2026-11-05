import { useState } from 'react'
import StatCard from '../../components/StatCard'
import { ComplianceBadge } from '../../components/ComplianceBadge'
import Icon from '../../components/Icon'
import { LevelBadge, Page, Section, number, useResource } from './shared'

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
                  : 'text-slate-600 dark:text-secondary hover:text-on-surface'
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
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-secondary">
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
                    <td colSpan={4} className="py-6 text-center text-sm text-secondary">No customer records found.</td>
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
                            <p className="text-xs text-secondary">{cust.ownerPhone || '—'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <LevelBadge level={cust.levelName || 'Starter'} audience="customer" />
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-on-surface tabular-nums">
                        🪙 {number(cust.currentBalance)}
                      </td>
                      <td className="py-3 px-3 text-right text-xs text-secondary tabular-nums">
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
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-secondary">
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
                    <td colSpan={4} className="py-6 text-center text-sm text-secondary">No driver records found.</td>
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
                            <p className="text-xs text-secondary">{drv.ownerPhone || '—'}</p>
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
                <span className="text-xs text-secondary uppercase font-semibold">{lvl.audience}</span>
              </div>
              <p className="mt-3 text-2xl font-bold text-on-surface tabular-nums">
                {number(lvl.user_count)} <span className="text-xs font-normal text-secondary">users</span>
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-600 dark:text-secondary">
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
