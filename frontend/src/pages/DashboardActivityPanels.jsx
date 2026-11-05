import { useNavigate } from 'react-router-dom'
import Icon from '../components/Icon'
import EmptyState from '../components/EmptyState'

export default function DashboardActivityPanels({ groupedActivity, timeAgo, categoryBadges }) {
  const navigate = useNavigate()

  return (
    <>
          {/* 2. Recent Activity Card */}
          <section className="app-card p-5 overflow-hidden">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Recent Activity
              </h3>
              <button
                type="button"
                onClick={() => navigate('/activity-logs')}
                className="text-xs font-semibold text-primary hover:underline"
              >
                View All
              </button>
            </div>

            <div className="pt-2 space-y-3.5">
              {groupedActivity.slice(0, 4).length ? groupedActivity.slice(0, 4).map((act) => {
                const category = categoryBadges[act.type] || categoryBadges.system
                const activityIcon = {
                  verification: 'verified_user', kyc: 'verified_user', ticket: 'support_agent',
                  ride: 'local_taxi', admin: 'admin_panel_settings', payment: 'payments',
                  finance: 'payments', safety: 'shield', sos: 'emergency', system: 'history',
                }[act.type] || 'history'
                return (
                  <div key={act.key} className="flex items-start gap-3 text-xs">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 border ${category.tone}`}>
                      <Icon name={activityIcon} size={15} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-900 dark:text-white leading-tight">{act.text}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {act.count > 1 ? `Repeated ${act.count} times · ` : ''}{category.label}
                      </p>
                    </div>
                    <span className="text-[10px] text-slate-400 tabular-nums shrink-0 mt-0.5">{timeAgo(act.latestDate)}</span>
                  </div>
                )
              }) : <EmptyState compact icon="history" title="No recent activity" description="New admin and operational events will appear here." />}
            </div>
          </section>

          {/* 3. Audit Trail Card */}
          <section className="app-card p-5 overflow-hidden">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Audit Trail
              </h3>
              <button
                type="button"
                onClick={() => navigate('/activity-logs')}
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
              >
                <span>View Logs</span>
                <Icon name="open_in_new" size={13} />
              </button>
            </div>

            <div className="pt-2 space-y-3">
              {groupedActivity.slice(0, 7).length ? groupedActivity.slice(0, 7).map((trail) => (
                <div key={trail.key} className="flex items-start gap-2.5 text-xs">
                  <span title={trail.admin || 'System'} className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-mono text-[9px] font-bold uppercase tracking-wider shrink-0 mt-0.5 max-w-20 truncate">
                    {trail.admin || 'SYSTEM'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 dark:text-white leading-tight">{trail.text || 'Activity recorded'}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{trail.type || 'System'}</p>
                  </div>
                  <span className="text-[10px] text-slate-400 tabular-nums shrink-0 mt-0.5">{timeAgo(trail.latestDate)}</span>
                </div>
              )) : <EmptyState compact icon="history" title="No audit events" description="Recorded admin activity will appear here." />}
            </div>

            <div className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 text-center">
              <button
                type="button"
                onClick={() => navigate('/activity-logs')}
                className="text-xs font-semibold text-primary hover:underline flex items-center justify-center gap-1 w-full"
              >
                <span>View full audit trail</span>
                <Icon name="chevron_right" size={14} />
              </button>
            </div>
          </section>
    </>
  )
}
