import { useState, useEffect, useCallback, useMemo } from 'react';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';
import Icon from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/LoadingSkeleton';
import parcelService from '../lib/parcelService';
import ComplianceBadge from '../components/ComplianceBadge';

export default function ParcelPricing() {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [regionFilter, setRegionFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Edit Modal State
  const [editingRule, setEditingRule] = useState(null);
  const [editForm, setEditForm] = useState({
    baseFare: '',
    baseDistanceKm: '',
    perKmRate: '',
    baseWeightKg: '',
    perKgRate: '',
    platformFee: '',
    waitingChargePerMin: '',
    peakMultiplier: '',
    cancellationFee: '',
    returnFeePercent: '',
    isActive: true,
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const fetchPricingRules = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await parcelService.getPricingRules();
      if (res.success && Array.isArray(res.data)) {
        setRules(res.data);
      } else {
        setError('Unexpected response shape when retrieving parcel pricing rules.');
      }
    } catch (err) {
      console.error('Failed to load pricing rules:', err);
      setError(err.response?.data?.message || 'Failed to communicate with parcel pricing API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPricingRules();
  }, [fetchPricingRules]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setEditingRule(null);
    };
    if (editingRule) {
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }
  }, [editingRule]);

  const filteredRules = useMemo(() => {
    return rules.filter((rule) => {
      const vType = (rule.vehicle_type || rule.vehicleType || 'Standard').toLowerCase();
      const category = (rule.categoryName || rule.category_name || rule.categoryCode || rule.category_code || 'Uncategorized').toLowerCase();
      const region = (rule.pricing_region || rule.pricingRegion || 'Delhi NCR').toLowerCase();
      if (vehicleFilter !== 'all' && vType !== vehicleFilter.toLowerCase()) {
        return false;
      }
      if (categoryFilter !== 'all' && category !== categoryFilter.toLowerCase()) return false;
      if (regionFilter !== 'all' && region !== regionFilter.toLowerCase()) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const catCode = (rule.categoryCode || rule.category_code || '').toLowerCase();
      return category.includes(q) || catCode.includes(q) || region.includes(q) || vType.includes(q);
    });
  }, [rules, search, vehicleFilter, categoryFilter, regionFilter]);

  const categoryOptions = useMemo(() => [...new Set(rules.map((rule) =>
    rule.categoryName || rule.category_name || rule.categoryCode || rule.category_code || 'Uncategorized'
  ))].sort((a, b) => String(a).localeCompare(String(b))), [rules]);
  const vehicleOptions = useMemo(() => [...new Set(rules.map((rule) => rule.vehicle_type || rule.vehicleType || 'Standard'))]
    .sort((a, b) => String(a).localeCompare(String(b))), [rules]);
  const regionOptions = useMemo(() => [...new Set(rules.map((rule) => rule.pricing_region || rule.pricingRegion || 'Delhi NCR'))]
    .sort((a, b) => String(a).localeCompare(String(b))), [rules]);
  const activeCount = rules.filter((rule) => rule.is_active ?? rule.isActive ?? true).length;
  const inactiveCount = rules.length - activeCount;
  const pageCount = Math.max(1, Math.ceil(filteredRules.length / pageSize));
  const paginatedRules = filteredRules.slice((page - 1) * pageSize, page * pageSize);
  const firstVisible = filteredRules.length ? (page - 1) * pageSize + 1 : 0;
  const lastVisible = Math.min(page * pageSize, filteredRules.length);

  useEffect(() => {
    setPage(1);
  }, [search, vehicleFilter, categoryFilter, regionFilter]);

  const handleOpenEdit = (rule) => {
    setEditingRule(rule);
    setSaveError(null);
    setEditForm({
      baseFare: rule.base_fare ?? rule.baseFare ?? '',
      baseDistanceKm: rule.base_distance_km ?? rule.baseDistanceKm ?? '',
      perKmRate: rule.per_km_rate ?? rule.perKmRate ?? '',
      baseWeightKg: rule.base_weight_kg ?? rule.baseWeightKg ?? '',
      perKgRate: rule.per_kg_rate ?? rule.perKgRate ?? '',
      platformFee: rule.platform_fee ?? rule.platformFee ?? '',
      waitingChargePerMin: rule.waiting_charge_per_min ?? rule.waitingChargePerMin ?? '',
      peakMultiplier: rule.peak_multiplier ?? rule.peakMultiplier ?? '1.0',
      cancellationFee: rule.cancellation_fee ?? rule.cancellationFee ?? '',
      returnFeePercent: rule.return_fee_percent ?? rule.returnFeePercent ?? '',
      isActive: rule.is_active ?? rule.isActive ?? true,
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingRule) return;

    setSaving(true);
    setSaveError(null);
    try {
      const payload = {
        baseFare: parseFloat(editForm.baseFare) || 0,
        baseDistanceKm: parseFloat(editForm.baseDistanceKm) || 0,
        perKmRate: parseFloat(editForm.perKmRate) || 0,
        baseWeightKg: parseFloat(editForm.baseWeightKg) || 0,
        perKgRate: parseFloat(editForm.perKgRate) || 0,
        platformFee: parseFloat(editForm.platformFee) || 0,
        waitingChargePerMin: parseFloat(editForm.waitingChargePerMin) || 0,
        peakMultiplier: parseFloat(editForm.peakMultiplier) || 1.0,
        cancellationFee: parseFloat(editForm.cancellationFee) || 0,
        returnFeePercent: parseFloat(editForm.returnFeePercent) || 0,
        isActive: editForm.isActive,
      };

      const res = await parcelService.updatePricingRule(editingRule.id, payload);
      if (res.success) {
        setEditingRule(null);
        await fetchPricingRules();
      } else {
        setSaveError(res.message || 'Failed to update pricing rule');
      }
    } catch (err) {
      console.error('Failed to update pricing rule:', err);
      setSaveError(err.response?.data?.message || 'Error saving pricing rule.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="app-page max-w-[1800px] mx-auto space-y-5 px-4 sm:px-6 lg:px-8 py-5 lg:py-6 pb-8">
      <PageHeader
        title="Parcel Pricing Rules"
        description="Regional distance, base fare tariffs, slab-based weight tariffs, surge multipliers, and driver revenue margins."
        icon="price_change"
        badge={
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
            {activeCount} Active Rules
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <ComplianceBadge variant="subtle" />
            <button
              type="button"
              onClick={fetchPricingRules}
              className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Icon name="refresh" size={16} />
              <span>Refresh</span>
            </button>
          </div>
        }
      />

      {/* Loyalty Discount & Tariff Policy Notice */}
      <div className="app-card px-4 py-3.5 text-xs text-secondary flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5">
          <Icon name="verified" size={18} className="text-primary shrink-0 mt-0.5 sm:mt-0" />
          <span>
            <b>Loyalty Redemption Policy:</b> Torkk Coins applied to parcel shipments function strictly as <b>fare waivers and delivery discounts</b> on customer invoices. Coins are non-monetary and are never credited as withdrawable cash or wallet balances.
          </span>
        </div>
        <span className="px-2.5 py-0.5 rounded-md text-[10px] uppercase font-bold tracking-wider bg-surface border border-outline-variant/60 text-slate-500 shrink-0">
          Fare Waiver Only
        </span>
      </div>

      {/* Summary cards */}
      <section aria-label="Pricing rule summary" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          { label: 'Active Rules', value: activeCount, caption: 'Currently in effect', icon: 'check_circle', tone: 'emerald' },
          { label: 'Inactive Rules', value: inactiveCount, caption: 'Disabled rules', icon: 'cancel', tone: 'rose' },
          { label: 'Categories', value: categoryOptions.length, caption: 'Configured parcel categories', icon: 'category', tone: 'indigo' },
          { label: 'Vehicle Types', value: vehicleOptions.length, caption: vehicleOptions.slice(0, 3).join(' · ') || 'No vehicle types', icon: 'local_shipping', tone: 'blue' },
        ].map((item) => (
          <div key={item.label} className="app-card flex items-center gap-3.5 p-4">
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              item.tone === 'emerald' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' :
              item.tone === 'rose' ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400' :
              item.tone === 'blue' ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400' : 'bg-primary/10 text-primary'
            }`}>
              <Icon name={item.icon} size={21} />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-bold leading-none text-on-surface tabular-nums">{item.value}</p>
              <p className="mt-1 text-sm font-semibold text-on-surface">{item.label}</p>
              <p className="mt-0.5 truncate text-[11px] text-secondary">{item.caption}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Search and filters */}
      <section aria-label="Search and filter pricing rules" className="app-card grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.5fr)_repeat(3,minmax(150px,1fr))]">
        <div className="relative min-w-0">
          <Icon name="search" size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
          <input
            type="text"
            placeholder="Search category, vehicle, or region..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="app-input w-full pl-10 pr-10 py-2.5 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-on-surface placeholder:text-secondary focus:border-primary outline-none"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface"
            >
              <Icon name="close" size={16} />
            </button>
          )}
        </div>

        <label className="text-[11px] font-semibold text-secondary">
          Category
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="app-input mt-1 block w-full px-3 py-2.5 text-xs text-on-surface">
            <option value="all">All categories</option>
            {categoryOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        <label className="text-[11px] font-semibold text-secondary">
          Vehicle type
          <select value={vehicleFilter} onChange={(e) => setVehicleFilter(e.target.value)} className="app-input mt-1 block w-full px-3 py-2.5 text-xs text-on-surface">
            <option value="all">All vehicles</option>
            {vehicleOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        <label className="text-[11px] font-semibold text-secondary">
          Region
          <select value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)} className="app-input mt-1 block w-full px-3 py-2.5 text-xs text-on-surface">
            <option value="all">All regions</option>
            {regionOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
      </section>

      {/* Rules Content */}
      {loading ? (
        <TableSkeleton rows={8} cols={7} />
      ) : error ? (
        <div className="app-card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/40 flex items-center justify-center mx-auto">
            <Icon name="error_outline" size={24} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-on-surface">Unable to load pricing rules</h3>
            <p className="text-xs text-secondary mt-1">{error}</p>
          </div>
          <button
            onClick={fetchPricingRules}
            className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl"
          >
            Retry Connection
          </button>
        </div>
      ) : filteredRules.length === 0 ? (
        <div className="app-card p-8">
          <EmptyState
            icon="price_change"
            title="No pricing rules match your search"
            description="Adjust your search keywords or vehicle filter to display matching rules."
            actionText={search || vehicleFilter !== 'all' || categoryFilter !== 'all' || regionFilter !== 'all' ? 'Clear Filters' : null}
            onAction={() => {
              setSearch('');
              setVehicleFilter('all');
              setCategoryFilter('all');
              setRegionFilter('all');
            }}
          />
        </div>
      ) : (
        <div className="app-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1320px] text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/70 bg-surface-container-low/60 text-secondary font-bold uppercase tracking-wider text-[11px]">
                  <th className="px-5 py-3.5">Category & Vehicle</th>
                  <th className="px-5 py-3.5">Base Fare</th>
                  <th className="px-5 py-3.5">Included Distance</th>
                  <th className="px-5 py-3.5">Per-KM Rate</th>
                  <th className="px-5 py-3.5">Weight Tariff</th>
                  <th className="px-5 py-3.5">Platform Fee</th>
                  <th className="px-5 py-3.5">Surcharge Details</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/50">
                {paginatedRules.map((rule) => {
                  const baseFare = rule.base_fare ?? rule.baseFare ?? 0;
                  const baseDist = rule.base_distance_km ?? rule.baseDistanceKm ?? 0;
                  const perKm = rule.per_km_rate ?? rule.perKmRate ?? 0;
                  const baseWeight = rule.base_weight_kg ?? rule.baseWeightKg ?? 0;
                  const perKg = rule.per_kg_rate ?? rule.perKgRate ?? 0;
                  const platformFee = rule.platform_fee ?? rule.platformFee ?? 0;
                  const waitingPerMin = rule.waiting_charge_per_min ?? rule.waitingChargePerMin ?? 0;
                  const peakMult = rule.peak_multiplier ?? rule.peakMultiplier ?? 1.0;
                  const cancelFee = rule.cancellation_fee ?? rule.cancellationFee ?? 0;
                  const returnFeePercent = rule.return_fee_percent ?? rule.returnFeePercent ?? 0;
                  const isActive = rule.is_active ?? rule.isActive ?? true;

                  return (
                    <tr key={rule.id} className="hover:bg-surface-container-low/50 transition-colors">
                      <td className="px-5 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-surface-container flex items-center justify-center font-bold text-xs text-primary shrink-0">
                            <Icon name="local_shipping" size={16} />
                          </div>
                          <div>
                            <p className="font-bold text-on-surface text-sm">{rule.categoryName || `Category #${rule.category_id}`}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-primary/10 text-primary">
                                {rule.vehicle_type || rule.vehicleType || 'Standard'}
                              </span>
                              <span className="text-[10px] text-secondary font-mono">
                                {rule.pricing_region || rule.pricingRegion || 'Delhi NCR'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="font-bold text-on-surface font-mono-data text-sm">₹{Number(baseFare).toFixed(2)}</span>
                        <span className="text-[11px] text-secondary block mt-0.5 font-normal">Base charge</span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="font-bold text-on-surface font-mono-data text-sm">{Number(baseDist).toFixed(2)} km</span>
                        <span className="text-[11px] text-secondary block mt-0.5 font-normal">Included in base fare</span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="font-bold text-on-surface font-mono-data text-sm">₹{Number(perKm).toFixed(2)}</span>
                        <span className="text-[11px] text-secondary block mt-0.5 font-normal">per additional km</span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="font-bold text-on-surface font-mono-data text-sm">₹{Number(perKg).toFixed(2)} / kg</span>
                        <span className="text-[11px] text-secondary block mt-0.5 font-normal">Over {baseWeight} kg baseline</span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap font-mono-data">
                        <span className="font-bold text-on-surface">₹{Number(platformFee).toFixed(2)}</span>
                        <span className="text-[10px] text-secondary block mt-0.5">Per booking</span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex max-w-[260px] flex-wrap gap-1.5">
                          <span className="rounded-md border border-outline-variant/70 bg-surface-container-low px-2 py-1 text-[10px] text-secondary">Wait ₹{Number(waitingPerMin).toFixed(2)}/min</span>
                          <span className="rounded-md border border-outline-variant/70 bg-surface-container-low px-2 py-1 text-[10px] text-secondary">Peak {Number(peakMult).toFixed(2)}×</span>
                          <span className="rounded-md border border-outline-variant/70 bg-surface-container-low px-2 py-1 text-[10px] text-secondary">Return {Number(returnFeePercent)}%</span>
                          {cancelFee > 0 && <span className="rounded-md border border-outline-variant/70 bg-surface-container-low px-2 py-1 text-[10px] text-secondary">Cancel ₹{Number(cancelFee).toFixed(2)}</span>}
                        </div>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <StatusBadge status={isActive ? 'active' : 'inactive'} />
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(rule)}
                          className="app-button app-button-secondary px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 ml-auto hover:border-primary transition-colors"
                        >
                          <Icon name="edit" size={14} />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-3 border-t border-outline-variant/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-secondary">Showing {firstVisible}–{lastVisible} of {filteredRules.length} pricing rules</p>
            <nav aria-label="Pricing rules pages" className="flex items-center justify-end gap-1.5">
              <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} aria-label="Previous page" className="app-button app-button-secondary flex h-8 w-8 items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40">
                <Icon name="chevron_left" size={18} />
              </button>
              {Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => (
                <button key={pageNumber} type="button" onClick={() => setPage(pageNumber)} aria-current={page === pageNumber ? 'page' : undefined} className={`h-8 min-w-8 rounded-lg px-2 text-xs font-semibold ${page === pageNumber ? 'bg-primary text-white' : 'app-button app-button-secondary'}`}>
                  {pageNumber}
                </button>
              ))}
              <button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount} aria-label="Next page" className="app-button app-button-secondary flex h-8 w-8 items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40">
                <Icon name="chevron_right" size={18} />
              </button>
            </nav>
          </div>
        </div>
      )}

      {/* Edit Rate Modal */}
      {editingRule && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setEditingRule(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-outline-variant bg-surface p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <Icon name="tune" size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-on-surface">Edit Rate Rule</h3>
                  <p className="text-[11px] text-secondary">
                    {editingRule.categoryName || `Category #${editingRule.category_id}`} · {editingRule.vehicle_type || editingRule.vehicleType}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingRule(null)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {saveError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs">
                {saveError}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-secondary mb-1">Base Fare (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={editForm.baseFare}
                    onChange={(e) => setEditForm({ ...editForm, baseFare: e.target.value })}
                    className="app-input w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-semibold focus:border-primary outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-secondary mb-1">Base Distance (km)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    required
                    value={editForm.baseDistanceKm}
                    onChange={(e) => setEditForm({ ...editForm, baseDistanceKm: e.target.value })}
                    className="app-input w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-semibold focus:border-primary outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-secondary mb-1">Per-KM Rate (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={editForm.perKmRate}
                    onChange={(e) => setEditForm({ ...editForm, perKmRate: e.target.value })}
                    className="app-input w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-semibold focus:border-primary outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-secondary mb-1">Base Weight (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    required
                    value={editForm.baseWeightKg}
                    onChange={(e) => setEditForm({ ...editForm, baseWeightKg: e.target.value })}
                    className="app-input w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-semibold focus:border-primary outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-secondary mb-1">Per-KG Rate (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={editForm.perKgRate}
                    onChange={(e) => setEditForm({ ...editForm, perKgRate: e.target.value })}
                    className="app-input w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-semibold focus:border-primary outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-secondary mb-1">Platform Fee (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={editForm.platformFee}
                    onChange={(e) => setEditForm({ ...editForm, platformFee: e.target.value })}
                    className="app-input w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-semibold focus:border-primary outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-secondary mb-1">Waiting Fee (₹/min)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={editForm.waitingChargePerMin}
                    onChange={(e) => setEditForm({ ...editForm, waitingChargePerMin: e.target.value })}
                    className="app-input w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface focus:border-primary outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-secondary mb-1">Peak Multiplier (×)</label>
                  <input
                    type="number"
                    step="0.05"
                    min="1.0"
                    value={editForm.peakMultiplier}
                    onChange={(e) => setEditForm({ ...editForm, peakMultiplier: e.target.value })}
                    className="app-input w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface focus:border-primary outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-surface-container-low border border-outline-variant/50">
                <div>
                  <span className="font-semibold text-on-surface block">Rule Status</span>
                  <span className="text-[11px] text-secondary">Enable or disable this tariff rule</span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editForm.isActive}
                    onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-surface-container-highest peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/60">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditingRule(null)}
                  className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="app-button app-button-primary px-5 py-2 text-xs font-bold rounded-xl shadow-soft flex items-center gap-1.5"
                >
                  {saving ? (
                    <>
                      <Icon name="refresh" size={16} className="animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Icon name="check" size={16} />
                      <span>Save Rate Rule</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
