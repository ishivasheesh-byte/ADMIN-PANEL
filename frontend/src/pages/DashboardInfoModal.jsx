import Icon from '../components/Icon'

export default function DashboardInfoModal({ type, carbonEmission: ce, womenSafety: ws, onClose, onViewDrivers }) {
  if (!type) return null

  return (
    <>
      {/* ── Carbon Offset Formula Modal ── */}
      {type === 'carbon' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface border border-slate-200 dark:border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <Icon name="eco" size={20} />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Carbon Offset Calculation Formula</h3>
              </div>
              <button
                onClick={() => onClose()}
                className="p-1 rounded-lg text-slate-400 hover:text-on-surface hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 font-mono text-[12px] space-y-1">
                <p className="font-bold text-slate-900 dark:text-white">Formula:</p>
                <p className="text-emerald-600 dark:text-emerald-400">
                  CO₂ Offset (kg) = Trip Distance (km) × (120g ICE Baseline / 1,000)
                </p>
              </div>

              <div className="space-y-1.5">
                <p className="font-bold text-slate-900 dark:text-white">Data Sources & Parameters:</p>
                <ul className="list-disc pl-4 space-y-1 text-[11.5px]">
                  <li><strong className="text-slate-900 dark:text-white">Baseline:</strong> 120 grams CO₂ per km (Standard Indian urban ICE baseline).</li>
                  <li><strong className="text-slate-900 dark:text-white">Verified Completed Trips:</strong> {Number(ce.totalCompletedTrips ?? 0)} trips ({Number(ce.totalCompletedDistanceKm ?? 0).toFixed(1)} km recorded).</li>
                  <li><strong className="text-slate-900 dark:text-white">Telemetry Status:</strong> Categorized by vehicle category (Auto, Bike, Cab). Dedicated EV tags in pilot rollout.</li>
                </ul>
              </div>

              <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-800 dark:text-blue-300 text-[11px]">
                <strong className="font-bold block">Compliance Note:</strong>
                Actual EV tailpipe savings are only reported when dedicated EV vehicles are verified. Full fleet electrification potential is shown separately as an estimated target.
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => onClose()}
                className="app-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
              >
                Close Breakdown
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Women Safety Policy Modal ── */}
      {type === 'safety' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface border border-slate-200 dark:border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center">
                  <Icon name="shield" size={20} />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Women Safety Architecture</h3>
              </div>
              <button
                onClick={() => onClose()}
                className="p-1 rounded-lg text-slate-400 hover:text-on-surface hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>
                Torkk enforces a strict data classification model to ensure operational safety metrics are truthful and verifiable:
              </p>

              <div className="space-y-2">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center justify-between">
                    <strong className="text-slate-900 dark:text-white">1. Driver Fleet (Actual)</strong>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600">Verified</span>
                  </div>
                  <p className="text-[11.5px] mt-0.5 text-slate-500">
                    {ws.femaleDriversTotal ?? 0} registered female driver partners verified with KYC & background checks.
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center justify-between">
                    <strong className="text-slate-900 dark:text-white">2. Dispatch Operations (Actual + Policy)</strong>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-600">Supported</span>
                  </div>
                  <p className="text-[11.5px] mt-0.5 text-slate-500">
                    Manual administrative reassignment allows dispatchers to assign female drivers to female passengers. The dispatch console prevents assigning female drivers to non-female passengers.
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center justify-between">
                    <strong className="text-slate-900 dark:text-white">3. Automated Matching (Planned)</strong>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-600">Roadmap</span>
                  </div>
                  <p className="text-[11.5px] mt-0.5 text-slate-500">
                    An algorithmic gender-matching dispatch rule is scheduled for Phase 2 once the female driver fleet reaches critical density in active operational zones.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between">
              <button
                onClick={() => {
                  onClose()
                  onViewDrivers()
                }}
                className="text-primary text-sm font-bold hover:underline flex items-center gap-1"
              >
                <span>View Driver Fleet</span>
                <Icon name="arrow_forward" size={16} />
              </button>
              <button
                onClick={() => onClose()}
                className="app-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}