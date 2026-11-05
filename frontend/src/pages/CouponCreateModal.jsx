import Icon from '../components/Icon'

export default function CouponCreateModal({ createOpen, setCreateOpen, createForm, setCreateForm, emptyForm, createLoading, createError, handleCreate }) {
  return (
    <>
      {/* Create Coupon Modal */}
      {createOpen && (
        <div className="app-modal-backdrop" onClick={() => setCreateOpen(false)}>
          <div className="app-modal max-w-xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-6 border-b border-outline-variant/60 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                  <Icon name="add" className="text-[20px]" />
                </div>
                <div>
                  <h3 className="font-bold text-on-surface text-body-lg">Create New Coupon</h3>
                  <p className="text-[12px] text-secondary">Configure promotion codes and discount restrictions</p>
                </div>
              </div>
              <button
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container transition-colors"
              >
                <Icon name="close" className="text-[20px]" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              {createError && (
                <div className="p-3 rounded-xl bg-error/10 border border-error/20 text-error text-body-xs font-medium">
                  {createError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                    Coupon Code *
                  </label>
                  <input
                    value={createForm.code}
                    onChange={(e) => setCreateForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                    placeholder="e.g. FESTIVE50"
                    className="app-input w-full font-mono-data font-bold uppercase"
                  />
                </div>
                <div>
                  <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                    Discount Type *
                  </label>
                  <select
                    value={createForm.discountType}
                    onChange={(e) => setCreateForm((f) => ({ ...f, discountType: e.target.value }))}
                    className="app-select w-full"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed Amount (₹)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Campaign Description *
                </label>
                <input
                  value={createForm.description}
                  onChange={(e) => setCreateForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="e.g. Flat 50% discount for weekend riders"
                  className="app-input w-full"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                    Value *
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={createForm.discountValue}
                    onChange={(e) => setCreateForm((f) => ({ ...f, discountValue: e.target.value }))}
                    placeholder={createForm.discountType === 'percentage' ? '50' : '100'}
                    className="app-input w-full text-right font-mono-data"
                  />
                </div>
                <div>
                  <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                    Max Off (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={createForm.maxDiscount}
                    onChange={(e) => setCreateForm((f) => ({ ...f, maxDiscount: e.target.value }))}
                    placeholder="200"
                    className="app-input w-full text-right font-mono-data"
                  />
                </div>
                <div>
                  <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                    Min Fare (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={createForm.minFare}
                    onChange={(e) => setCreateForm((f) => ({ ...f, minFare: e.target.value }))}
                    placeholder="150"
                    className="app-input w-full text-right font-mono-data"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                    Max Usage Limit *
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={createForm.maxUsage}
                    onChange={(e) => setCreateForm((f) => ({ ...f, maxUsage: e.target.value }))}
                    placeholder="1000"
                    className="app-input w-full font-mono-data"
                  />
                </div>
                <div>
                  <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                    Applicable City
                  </label>
                  <input
                    value={createForm.applicableCity}
                    onChange={(e) => setCreateForm((f) => ({ ...f, applicableCity: e.target.value }))}
                    placeholder="All Cities (Leave blank)"
                    className="app-input w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                    Valid From *
                  </label>
                  <input
                    type="datetime-local"
                    value={createForm.validFrom}
                    onChange={(e) => setCreateForm((f) => ({ ...f, validFrom: e.target.value }))}
                    className="app-input w-full text-body-xs"
                  />
                </div>
                <div>
                  <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                    Valid Until *
                  </label>
                  <input
                    type="datetime-local"
                    value={createForm.validUntil}
                    onChange={(e) => setCreateForm((f) => ({ ...f, validUntil: e.target.value }))}
                    className="app-input w-full text-body-xs"
                  />
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-outline-variant/60 flex items-center justify-end gap-3 shrink-0">
              <button onClick={() => setCreateOpen(false)} className="app-btn-secondary">
                Cancel
              </button>
              <button
                onClick={handleCreate}
                disabled={
                  createLoading ||
                  !createForm.code ||
                  !createForm.description ||
                  !createForm.discountValue ||
                  !createForm.maxUsage ||
                  !createForm.validFrom ||
                  !createForm.validUntil
                }
                className="app-btn-primary"
              >
                {createLoading ? 'Creating...' : 'Create Coupon'}
              </button>
            </div>
          </div>
        </div>
      )}


    </>
  )
}