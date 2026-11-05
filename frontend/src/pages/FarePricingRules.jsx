import Icon from '../components/Icon'

export default function FarePricingRules({ canEdit, regionSettings, setRegionSettings, nightEnabled, formatCurrency }) {
  return (
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="app-card p-5">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <p className="text-[11px] uppercase tracking-wider font-bold text-primary">
                Global Rules
              </p>
              <h3 className="font-bold text-lg mt-1">
                Waiting & Peak Pricing
              </h3>
            </div>

            <Icon
              name="schedule"
              size={21}
              className="text-secondary"
            />
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 py-3 border-b border-outline-variant">
              <div>
                <p className="font-bold text-sm">
                  Default Waiting Charge
                </p>
                <p className="text-xs text-secondary">
                  Applied after the grace period
                </p>
              </div>

              {canEdit ? (
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={
                    regionSettings?.waitingCharge ??
                    1
                  }
                  onChange={(event) =>
                    setRegionSettings({
                      ...regionSettings,
                      waitingCharge:
                        Number(
                          event.target.value
                        ),
                    })
                  }
                  className="w-24 px-3 py-2 rounded-lg border border-outline-variant bg-surface text-right font-mono font-bold dark:bg-gray-700"
                />
              ) : (
                <span className="font-mono font-bold">
                  {formatCurrency(
                    regionSettings?.waitingCharge ??
                      1
                  )}
                  /min
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-4 py-3 border-b border-outline-variant">
              <div>
                <p className="font-bold text-sm">
                  Free Waiting Period
                </p>
                <p className="text-xs text-secondary">
                  Customer grace period
                </p>
              </div>

              {canEdit ? (
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={
                    regionSettings?.freeWaitingMinutes ??
                    4
                  }
                  onChange={(event) =>
                    setRegionSettings({
                      ...regionSettings,
                      freeWaitingMinutes:
                        Number(
                          event.target.value
                        ),
                    })
                  }
                  className="w-24 px-3 py-2 rounded-lg border border-outline-variant bg-surface text-right font-mono font-bold dark:bg-gray-700"
                />
              ) : (
                <span className="font-mono font-bold">
                  {regionSettings?.freeWaitingMinutes ??
                    4}{' '}
                  min
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="font-bold text-sm">
                  Night / Peak Pricing
                </p>
                <p className="text-xs text-secondary">
                  Global surcharge for eligible rides
                </p>
              </div>

              <span
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold ${
                  nightEnabled
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400'
                    : 'bg-gray-100 text-gray-500 dark:bg-gray-700'
                }`}
              >
                {nightEnabled
                  ? `${
                      regionSettings?.nightPercentage ??
                      10
                    }% Active`
                  : 'Normal'}
              </span>
            </div>
          </div>
        </div>

        <div className="app-card p-5">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <p className="text-[11px] uppercase tracking-wider font-bold text-primary">
                Customer Experience
              </p>
              <h3 className="font-bold text-lg mt-1">
                Pricing Behaviour
              </h3>
            </div>

            <Icon
              name="tune"
              size={21}
              className="text-secondary"
            />
          </div>

          <div className="space-y-3">
            <div className="rounded-xl bg-surface-container-low p-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Icon
                    name="payments"
                    size={17}
                  />
                </div>

                <div>
                  <p className="font-bold text-sm">
                    Minimum fare protection
                  </p>
                  <p className="text-xs text-secondary mt-1">
                    Customers will never be charged below
                    the configured minimum ride fare for a
                    vehicle category.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-surface-container-low p-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Icon
                    name="route"
                    size={17}
                  />
                </div>

                <div>
                  <p className="font-bold text-sm">
                    Distance-based pricing
                  </p>
                  <p className="text-xs text-secondary mt-1">
                    Base distance is included first, followed
                    by the configured per-kilometre tariff.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-surface-container-low p-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Icon
                    name="timer"
                    size={17}
                  />
                </div>

                <div>
                  <p className="font-bold text-sm">
                    Time-based pricing
                  </p>
                  <p className="text-xs text-secondary mt-1">
                    Ride duration can contribute to the final
                    fare using the configured per-minute rate.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
  )
}