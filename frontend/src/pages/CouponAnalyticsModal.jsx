import Icon from '../components/Icon'

export default function CouponAnalyticsModal({ analyticsOpen, setAnalyticsOpen, analyticsData, analyticsLoading, formatCurrency, formatDate }) {
  return (
    <>
      {/* Analytics Modal */}
      {analyticsOpen && (
        <div className="app-modal-backdrop" onClick={() => setAnalyticsOpen(false)}>
          <div className="app-modal max-w-2xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-6 border-b border-outline-variant/60 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                  <Icon name="analytics" className="text-[20px]" />
                </div>
                <div>
                  <h3 className="font-bold text-on-surface text-body-lg">Coupon Performance</h3>
                  {analyticsData?.coupon && (
                    <p className="text-body-xs text-primary font-mono-data mt-0.5">{analyticsData.coupon.code}</p>
                  )}
                </div>
              </div>
              <button
                onClick={() => setAnalyticsOpen(false)}
                className="p-1.5 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container transition-colors"
              >
                <Icon name="close" className="text-[20px]" />
              </button>
            </div>

            <div className="p-6 space-y-6 overflow-y-auto flex-1">
              {analyticsLoading ? (
                <div className="p-12 text-center text-secondary text-body-sm">Loading campaign metrics...</div>
              ) : analyticsData ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: 'Redemptions', value: analyticsData.stats.totalRedemptions.toLocaleString('en-IN'), icon: 'redeem' },
                      { label: 'Discount Given', value: formatCurrency(analyticsData.stats.totalDiscountGiven), icon: 'account_balance_wallet' },
                      { label: 'Unique Users', value: analyticsData.stats.uniqueCustomers.toLocaleString('en-IN'), icon: 'people' },
                      { label: 'Quota Used', value: `${analyticsData.stats.usagePercentage}%`, icon: 'pie_chart' },
                    ].map((s, i) => (
                      <div key={i} className="p-3.5 rounded-xl bg-surface-container-low/60 border border-outline-variant/60">
                        <div className="flex items-center gap-1.5 text-secondary mb-1">
                          <Icon name={s.icon} className="text-[16px] text-primary" />
                          <span className="text-[10px] font-bold uppercase tracking-wider">{s.label}</span>
                        </div>
                        <p className="text-body-md font-bold text-on-surface">{s.value}</p>
                      </div>
                    ))}
                  </div>

                  {analyticsData.coupon && (
                    <div className="p-4 rounded-xl bg-surface-container-low/60 border border-outline-variant/60">
                      <div className="flex justify-between text-body-xs mb-2">
                        <span className="font-semibold text-on-surface">Usage Progress</span>
                        <span className="text-secondary font-mono-data">
                          {analyticsData.stats.totalRedemptions} / {analyticsData.coupon.maxUsage}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-surface-container-highest rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full transition-all"
                          style={{ width: `${Math.min(analyticsData.stats.usagePercentage, 100)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {analyticsData.recentRedemptions?.length > 0 && (
                    <div>
                      <h4 className="font-semibold text-on-surface text-body-sm mb-3">Recent Redemptions</h4>
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {analyticsData.recentRedemptions.map((r, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between p-3 rounded-xl bg-surface-container-low/40 border border-outline-variant/60"
                          >
                            <div>
                              <div className="text-body-sm font-semibold text-on-surface">
                                {r.customer?.name || 'Customer'}
                              </div>
                              <div className="text-[11px] text-secondary font-mono-data">{r.customer?.phone}</div>
                            </div>
                            <div className="text-right">
                              <div className="text-body-sm font-bold text-primary">
                                -{formatCurrency(r.discountAmount)}
                              </div>
                              <div className="text-[11px] text-secondary">{formatDate(r.createdAt)}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-8 text-center text-secondary">Failed to load analytics telemetry.</div>
              )}
            </div>

            <div className="p-6 border-t border-outline-variant/60 flex justify-end shrink-0">
              <button onClick={() => setAnalyticsOpen(false)} className="app-btn-secondary">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
