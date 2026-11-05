import Icon from '../../components/Icon'
import StatusBadge from '../../components/StatusBadge'
import { formatDateTime } from '../../lib/formatDate'
import { Page, Section, extractRows, number, useResource } from './shared'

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
            <p className="text-xs text-secondary">Reward Per Match</p>
            <p className="text-2xl font-black text-purple-700 dark:text-purple-300 tabular-nums">
              +100 🪙
            </p>
            <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">Instant credit</p>
          </div>
        </div>
      </div>

      <Section title={`Match Reward Dispatches (${rows.length})`}>
        {resource.loading ? (
          <div className="py-12 text-center text-sm text-secondary">Loading match rewards…</div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-secondary">No ride + parcel match bonus events recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-secondary">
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
                      <p className="text-xs text-secondary">{row.driverPhone}</p>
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
                    <td className="py-3.5 px-3 text-right font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      +{number(row.coinsAwarded)} 🪙
                    </td>
                    <td className="py-3.5 px-3">
                      <StatusBadge status={row.status || 'awarded'} />
                    </td>
                    <td className="py-3.5 px-3 text-xs text-secondary">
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
