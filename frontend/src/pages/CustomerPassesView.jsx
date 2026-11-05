import Icon from '../components/Icon'

export default function CustomerPassesView({
  activeSegment,
  customerStats,
  customerPlans,
  customerSubscribers,
  setEditCustomerPlanModal,
  formatCurrency: fmt,
}) {
  return (
    <>
      {/* ── Customer Passes View (Pilot Abstraction) ───────────────────── */}
      {activeSegment === 'customer' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-300 flex items-start gap-3">
            <Icon name="science" size={20} className="text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-bold">Pilot Feature — Client-Side Abstraction</p>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Customer Commute Passes are configured here for pilot modeling and UX validation. Changes are saved in this browser only, are not shared with other admins, and do not modify production PostgreSQL tables. Subscriber and utilization metrics are unavailable until this pilot connects to backend data.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="app-card p-4 sm:p-5 border-l-4 border-l-emerald-500">
              <div className="flex items-center justify-between mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center border bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-100 dark:border-emerald-800/40">
                  <Icon name="group" size={18} />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">Pilot</span>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Active Pilot Riders</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight mt-0.5 tabular-nums">{customerStats.activeSubscribers}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">Commuters enrolled in pilot passes</p>
            </div>

            <div className="app-card p-4 sm:p-5 border-l-4 border-l-blue-500">
              <div className="flex items-center justify-between mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center border bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400 border-blue-100 dark:border-blue-800/40">
                  <Icon name="savings" size={18} />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">Estimated</span>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Rider Savings</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight mt-0.5 tabular-nums">{fmt(customerStats.totalSavings)}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">Discounts delivered to commuters</p>
            </div>

            <div className="app-card p-4 sm:p-5 border-l-4 border-l-purple-600">
              <div className="flex items-center justify-between mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center border bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border-purple-100 dark:border-purple-800/40">
                  <Icon name="payments" size={18} />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300">Revenue</span>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Gross Pilot Fees</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight mt-0.5 tabular-nums">{fmt(customerStats.totalRevenue)}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">Direct pass purchase revenue</p>
            </div>

            <div className="app-card p-4 sm:p-5 border-l-4 border-l-teal-500">
              <div className="flex items-center justify-between mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center border bg-teal-50 text-teal-600 dark:bg-teal-950/40 dark:text-teal-400 border-teal-100 dark:border-teal-800/40">
                  <Icon name="speed" size={18} />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300">Engagement</span>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Avg Utilization</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight mt-0.5 tabular-nums">{customerStats.avgUtilization}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">Trips completed with active pass</p>
            </div>
          </div>

          <section className="app-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">Customer Commute Passes</h2>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                  Configurable customer subscription products designed for commuter loyalty and surge protection.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {customerPlans.map((cp) => (
                <div
                  key={cp.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-800/40 p-5 flex flex-col justify-between hover:shadow-card-hover transition-all space-y-4 relative"
                >
                  {cp.popular && (
                    <span className="brand-gradient absolute -top-2.5 right-4 text-[10px] font-bold px-2.5 py-0.5 rounded-full text-white shadow-soft uppercase tracking-wider">
                      Most Popular
                    </span>
                  )}
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-slate-900 dark:text-white text-sm">{cp.title}</h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">{cp.target}</p>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/40">
                        {cp.discountBadge}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-bold text-slate-900 dark:text-white font-mono">₹{cp.price}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-medium capitalize">/ {cp.billingCycle}</span>
                      </div>
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">Est. Savings: {cp.savingsEst}</p>
                    </div>

                    <ul className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11.5px] text-slate-600 dark:text-slate-300">
                      {cp.benefits.map((b, idx) => (
                        <li key={idx} className="flex items-start gap-1.5 leading-snug">
                          <Icon name="check" size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                      cp.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}>
                      {cp.status === 'active' ? 'Active Pilot' : 'Paused'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditCustomerPlanModal({
                        open: true,
                        plan: cp,
                        price: cp.price,
                        status: cp.status,
                        discountBadge: cp.discountBadge,
                        saving: false,
                      })}
                      className="brand-gradient-text text-xs font-bold hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Icon name="edit" size={14} />
                      <span>Configure</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="app-card p-5 sm:p-6 space-y-4 overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Enrolled Pilot Subscribers</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Commuters currently holding an active or historical pilot pass.</p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-850">
                Pilot Testing Set ({customerSubscribers.length} records)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50/70 dark:bg-slate-800/60 border-b border-slate-200/60 dark:border-slate-700 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="px-4 py-3">Pass ID</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Pass Plan</th>
                    <th className="px-4 py-3">Validity</th>
                    <th className="px-4 py-3">Auto-Renew</th>
                    <th className="px-4 py-3 text-right">Rides Saved</th>
                    <th className="px-4 py-3 text-right">Total Savings</th>
                    <th className="px-4 py-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {customerSubscribers.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">{sub.id}</td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900 dark:text-white">{sub.customerName}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">{sub.phone}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{sub.planTitle}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">₹{sub.price} / {sub.billingCycle}</p>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                        {sub.validFrom} → {sub.validUntil}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          sub.autoRenew ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}>
                          {sub.autoRenew ? 'ON' : 'OFF'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 dark:text-white">{sub.ridesSaved}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">₹{sub.totalSavings}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                          sub.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200'
                        }`}>
                          {sub.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </>
  )
}
