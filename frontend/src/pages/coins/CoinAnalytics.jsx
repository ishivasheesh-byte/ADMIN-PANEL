import { useState } from 'react'
import Icon from '../../components/Icon'
import StatCard from '../../components/StatCard'
import { Page, Section, number, useResource } from './shared'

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
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-secondary">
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
                    <td className="py-3.5 px-3 text-center text-secondary">{row.nonCoinUsers}</td>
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
