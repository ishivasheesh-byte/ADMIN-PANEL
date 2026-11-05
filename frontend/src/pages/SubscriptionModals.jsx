import Icon from '../components/Icon'
import { VehicleGraphic } from './SubscriptionCatalog'

export function EditPlanModal({ editPlanModal, setEditPlanModal, handleSavePlanEdit }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={() => !editPlanModal.saving && setEditPlanModal((prev) => ({ ...prev, open: false }))}
    >
      <div
        className="app-card bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-[480px] overflow-hidden border border-slate-200 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-50 dark:from-slate-850 to-white dark:to-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="brand-gradient w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-soft">
              <Icon name="edit" size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">Edit Subscription Plan</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Update pricing and availability for this plan.</p>
            </div>
          </div>
          <button
            onClick={() => setEditPlanModal((prev) => ({ ...prev, open: false }))}
            disabled={editPlanModal.saving}
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
  
        {/* Form */}
        <form onSubmit={handleSavePlanEdit} className="p-5 space-y-4">
          {editPlanModal.errors.submit && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/40 text-xs text-rose-700 dark:text-rose-300 font-medium">
              {editPlanModal.errors.submit}
            </div>
          )}
  
          {/* Vehicle Category & Status */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                Vehicle Category
              </label>
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 uppercase flex items-center gap-2">
                <VehicleGraphic vehicleType={editPlanModal.vehicleType} />
                <span>{editPlanModal.label}</span>
              </div>
            </div>
  
            <div>
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                Plan Status
              </label>
              <select
                value={editPlanModal.status}
                onChange={(e) => setEditPlanModal((prev) => ({ ...prev, status: e.target.value }))}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 dark:text-slate-200 font-bold"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
  
          {/* Display Label */}
          <div>
            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
              Plan Display Label
            </label>
            <input
              type="text"
              value={editPlanModal.label}
              onChange={(e) => setEditPlanModal((prev) => ({ ...prev, label: e.target.value }))}
              placeholder="e.g. Cab Standard"
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 dark:text-slate-200 font-medium"
            />
          </div>
  
          {/* Pricing Grid */}
          <div className="p-3 bg-slate-50/70 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
            <p className="text-[11px] font-bold uppercase text-primary dark:text-purple-300 tracking-wider">Plan Pricing Tiers</p>
  
            <div className="grid grid-cols-3 gap-2.5">
              {/* Daily */}
              <div>
                <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">Daily (₹)</label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={editPlanModal.dailyPrice}
                    onChange={(e) => setEditPlanModal((prev) => ({ ...prev, dailyPrice: e.target.value }))}
                    className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-900 dark:text-white"
                  />
                </div>
                {editPlanModal.errors.dailyPrice && (
                  <p className="text-[11px] text-rose-600 font-bold mt-0.5">{editPlanModal.errors.dailyPrice}</p>
                )}
              </div>
  
              {/* Weekly */}
              <div>
                <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">Weekly (₹)</label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={editPlanModal.weeklyPrice}
                    onChange={(e) => setEditPlanModal((prev) => ({ ...prev, weeklyPrice: e.target.value }))}
                    className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-900 dark:text-white"
                  />
                </div>
                {editPlanModal.errors.weeklyPrice && (
                  <p className="text-[11px] text-rose-600 font-bold mt-0.5">{editPlanModal.errors.weeklyPrice}</p>
                )}
              </div>
  
              {/* Monthly */}
              <div>
                <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">Monthly (₹)</label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={editPlanModal.monthlyPrice}
                    onChange={(e) => setEditPlanModal((prev) => ({ ...prev, monthlyPrice: e.target.value }))}
                    className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-900 dark:text-white"
                  />
                </div>
                {editPlanModal.errors.monthlyPrice && (
                  <p className="text-[11px] text-rose-600 font-bold mt-0.5">{editPlanModal.errors.monthlyPrice}</p>
                )}
              </div>
            </div>
          </div>
  
          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setEditPlanModal((prev) => ({ ...prev, open: false }))}
              disabled={editPlanModal.saving}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editPlanModal.saving}
              className="brand-gradient hover:opacity-95 text-white px-5 py-2 rounded-xl text-xs font-bold shadow-soft disabled:opacity-50 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              {editPlanModal.saving ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <>
                  <Icon name="check" size={16} />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export function CreatePlanModal({ createPlanModal, setCreatePlanModal, handleSaveCreatePlan }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={() => !createPlanModal.saving && setCreatePlanModal((prev) => ({ ...prev, open: false }))}
    >
      <div
        className="app-card bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-[480px] overflow-hidden border border-slate-200 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-50 dark:from-slate-850 to-white dark:to-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="brand-gradient w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-soft">
              <Icon name="add" size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">Create Subscription Plan</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Add pricing for a new vehicle category.</p>
            </div>
          </div>
          <button
            onClick={() => setCreatePlanModal((prev) => ({ ...prev, open: false }))}
            disabled={createPlanModal.saving}
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
  
        {/* Form */}
        <form onSubmit={handleSaveCreatePlan} className="p-5 space-y-4">
          {createPlanModal.errors.submit && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/40 text-xs text-rose-700 dark:text-rose-300 font-medium">
              {createPlanModal.errors.submit}
            </div>
          )}
  
          {/* Vehicle Type Identifier & Status */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                Category Key
              </label>
              <input
                type="text"
                value={createPlanModal.vehicleType}
                onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, vehicleType: e.target.value }))}
                placeholder="e.g. e_rickshaw"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 dark:text-slate-200 font-medium"
              />
              {createPlanModal.errors.vehicleType && (
                <p className="text-[11px] text-rose-600 font-bold mt-0.5">{createPlanModal.errors.vehicleType}</p>
              )}
            </div>
  
            <div>
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                Plan Status
              </label>
              <select
                value={createPlanModal.status}
                onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, status: e.target.value }))}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 dark:text-slate-200 font-bold"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
  
          {/* Display Label */}
          <div>
            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
              Display Label
            </label>
            <input
              type="text"
              value={createPlanModal.label}
              onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, label: e.target.value }))}
              placeholder="e.g. E-Rickshaw"
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 dark:text-slate-200 font-medium"
            />
            {createPlanModal.errors.label && (
              <p className="text-[11px] text-rose-600 font-bold mt-0.5">{createPlanModal.errors.label}</p>
            )}
          </div>
  
          {/* Pricing Grid */}
          <div className="p-3 bg-slate-50/70 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
            <p className="text-[11px] font-bold uppercase text-primary dark:text-purple-300 tracking-wider">Plan Pricing Tiers</p>
  
            <div className="grid grid-cols-3 gap-2.5">
              {/* Daily */}
              <div>
                <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">Daily (₹)</label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="0"
                    value={createPlanModal.dailyPrice}
                    onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, dailyPrice: e.target.value }))}
                    className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-900 dark:text-white"
                  />
                </div>
                {createPlanModal.errors.dailyPrice && (
                  <p className="text-[11px] text-rose-600 font-bold mt-0.5">{createPlanModal.errors.dailyPrice}</p>
                )}
              </div>
  
              {/* Weekly */}
              <div>
                <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">Weekly (₹)</label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="0"
                    value={createPlanModal.weeklyPrice}
                    onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, weeklyPrice: e.target.value }))}
                    className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-900 dark:text-white"
                  />
                </div>
                {createPlanModal.errors.weeklyPrice && (
                  <p className="text-[11px] text-rose-600 font-bold mt-0.5">{createPlanModal.errors.weeklyPrice}</p>
                )}
              </div>
  
              {/* Monthly */}
              <div>
                <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">Monthly (₹)</label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="0"
                    value={createPlanModal.monthlyPrice}
                    onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, monthlyPrice: e.target.value }))}
                    className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-900 dark:text-white"
                  />
                </div>
                {createPlanModal.errors.monthlyPrice && (
                  <p className="text-[11px] text-rose-600 font-bold mt-0.5">{createPlanModal.errors.monthlyPrice}</p>
                )}
              </div>
            </div>
          </div>
  
          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setCreatePlanModal((prev) => ({ ...prev, open: false }))}
              disabled={createPlanModal.saving}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createPlanModal.saving}
              className="brand-gradient hover:opacity-95 text-white px-5 py-2 rounded-xl text-xs font-bold shadow-soft disabled:opacity-50 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              {createPlanModal.saving ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Creating Plan...</span>
                </>
              ) : (
                <>
                  <Icon name="add" size={16} />
                  <span>Create Plan</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export function DriverSubscriptionModal({ state, actions, data, formatCurrency }) {
  const {
    showBuyModal,
    processing,
    step,
    driverSearch,
    selectedDriver,
    selectedVehicle,
    selectedPlan,
    paymentMethod,
  } = state
  const {
    setShowBuyModal,
    setStep,
    setDriverSearch,
    setSelectedDriver,
    setSelectedVehicle,
    setSelectedPlan,
    setPaymentMethod,
    handleProceedToConfirm,
    handleCreateSubscription,
  } = actions
  const { filteredDrivers, plansByVehicle, selectedPlanPrice } = data
  const fmt = formatCurrency

  return showBuyModal ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={() => !processing && setShowBuyModal(false)}
    >
      <div
        className="app-card bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-[520px] max-h-[90vh] overflow-y-auto border border-slate-200 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {step === 1 && (
          <>
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-50 dark:from-slate-850 to-white dark:to-slate-900">
              <div className="flex items-center gap-2">
                <div className="brand-gradient w-8 h-8 rounded-lg flex items-center justify-center text-white shadow-soft">
                  <Icon name="add_card" size={18} />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">Assign Driver Subscription</h3>
              </div>
              <button
                onClick={() => setShowBuyModal(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Driver Selection */}
              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1.5">
                  Select Driver
                </label>
                <input
                  type="text"
                  value={driverSearch}
                  onChange={(e) => setDriverSearch(e.target.value)}
                  placeholder="Search driver by name, phone or city..."
                  className="w-full border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs bg-white dark:bg-slate-800 focus:ring-2 focus:ring-primary/20 outline-none text-slate-800 dark:text-slate-200 placeholder-slate-400"
                />
                <div className="mt-1.5 max-h-36 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredDrivers.length === 0 ? (
                    <p className="p-3 text-xs text-slate-400 text-center">No drivers found</p>
                  ) : (
                    filteredDrivers.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          setSelectedDriver(d)
                          setDriverSearch(d.name)
                        }}
                        className={`w-full text-left px-3 py-2 flex items-center gap-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${
                          selectedDriver?.id === d.id ? 'bg-purple-50/70 dark:bg-purple-950/40 text-primary dark:text-purple-300 font-bold' : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="brand-gradient w-6 h-6 rounded-full text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                          {d.name?.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold truncate">{d.name}</p>
                          <p className="text-[10px] text-slate-400">{d.phone} • {d.city || '—'}</p>
                        </div>
                        {selectedDriver?.id === d.id && (
                          <Icon name="check_circle" size={16} className="text-primary dark:text-purple-400" />
                        )}
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Vehicle Type */}
              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1.5">
                  Vehicle Category
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {plansByVehicle.map((v) => {
                    const isSel = selectedVehicle === v.vehicleType
                    return (
                      <button
                        key={v.vehicleType}
                        type="button"
                        onClick={() => setSelectedVehicle(v.vehicleType)}
                        className={`p-2 rounded-xl border text-center transition-all ${
                          isSel
                            ? 'border-primary bg-purple-50/60 dark:bg-purple-950/50 text-slate-900 dark:text-white font-bold ring-2 ring-primary/20'
                            : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex justify-center mb-0.5">
                          <VehicleGraphic vehicleType={v.vehicleType} />
                        </div>
                        <p className="text-[11px] font-bold uppercase truncate">{v.label}</p>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Plan Type (Daily / Weekly / Monthly) */}
              {selectedVehicle && (
                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1.5">
                    Billing Frequency
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {['daily', 'weekly', 'monthly'].map((pt) => {
                      const isSel = selectedPlan === pt
                      const vObj = plansByVehicle.find((v) => v.vehicleType === selectedVehicle)
                      const pVal = vObj ? vObj[pt] : 0
                      return (
                        <button
                          key={pt}
                          type="button"
                          onClick={() => setSelectedPlan(pt)}
                          className={`p-2.5 rounded-xl border text-center transition-all ${
                            isSel
                              ? 'border-primary bg-purple-50/60 dark:bg-purple-950/50 ring-2 ring-primary/20'
                              : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                        >
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">{pt}</span>
                          <span className="text-base font-bold text-slate-900 dark:text-white block mt-0.5 tabular-nums">{fmt(pVal)}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Payment Method */}
              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1.5">
                  Payment Method
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { value: 'wallet', label: 'Wallet', icon: 'account_balance_wallet' },
                    { value: 'cash', label: 'Cash', icon: 'payments' },
                    { value: 'upi', label: 'UPI', icon: 'phone_iphone' },
                    { value: 'bank_transfer', label: 'Bank', icon: 'account_balance' },
                  ].map((m) => {
                    const isSel = paymentMethod === m.value
                    return (
                      <button
                        key={m.value}
                        type="button"
                        onClick={() => setPaymentMethod(m.value)}
                        className={`p-2 rounded-xl border text-center flex flex-col items-center gap-1 transition-all ${
                          isSel
                            ? 'border-primary bg-purple-50/60 dark:bg-purple-950/50 text-slate-900 dark:text-white font-bold ring-1 ring-primary/20'
                            : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Icon name={m.icon} size={16} className={isSel ? 'text-primary dark:text-purple-400' : 'text-slate-400'} />
                        <span className="text-[11px] font-bold">{m.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 bg-slate-50/50 dark:bg-slate-800/40">
              <button
                type="button"
                onClick={() => setShowBuyModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleProceedToConfirm}
                disabled={!selectedDriver || !selectedVehicle || !selectedPlan}
                className="brand-gradient hover:opacity-95 text-white px-5 py-2 rounded-xl text-xs font-bold disabled:opacity-40 transition-all shadow-soft cursor-pointer"
              >
                Review Subscription
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-50 dark:from-slate-850 to-white dark:to-slate-900">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                >
                  <Icon name="arrow_back" size={18} />
                </button>
                <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">Confirm Subscription</h3>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Driver</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedDriver?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Phone</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedDriver?.phone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Vehicle Category</span>
                  <span className="font-bold uppercase text-primary dark:text-purple-400">{selectedVehicle?.replace(/_/g, ' ')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Billing Duration</span>
                  <span className="font-bold uppercase text-slate-900 dark:text-white">{selectedPlan}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Payment Method</span>
                  <span className="font-bold uppercase text-slate-900 dark:text-white">{paymentMethod.replace(/_/g, ' ')}</span>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">Total Price</span>
                  <span className="text-lg font-bold text-primary dark:text-purple-400 font-mono-data">{fmt(selectedPlanPrice)}</span>
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-800/40 flex items-start gap-2 text-[11px] text-blue-800 dark:text-blue-300 font-medium">
                <Icon name="info" size={16} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <span>This will instantly activate the driver subscription and reset platform commission to 0% during this period.</span>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 bg-slate-50/50 dark:bg-slate-800/40">
              <button
                type="button"
                onClick={() => setStep(1)}
                disabled={processing}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleCreateSubscription}
                disabled={processing}
                className="brand-gradient hover:opacity-95 text-white px-5 py-2 rounded-xl text-xs font-bold disabled:opacity-40 transition-all flex items-center gap-1.5 shadow-soft cursor-pointer"
              >
                {processing ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Activating...</span>
                  </>
                ) : (
                  <>
                    <Icon name="check_circle" size={16} />
                    <span>Confirm & Activate</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <div className="p-10 text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto border border-emerald-200 dark:border-emerald-800">
              <Icon name="check_circle" size={32} />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Subscription Activated!</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectedVehicle?.replace(/_/g, ' ').toUpperCase()} {selectedPlan?.toUpperCase()} plan assigned to {selectedDriver?.name}.
            </p>
          </div>
        )}
      </div>
    </div>
  ) : null
}

