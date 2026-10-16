import { useState, useEffect, useCallback } from 'react';
import PageHeader from '../components/PageHeader';
import SearchToolbar from '../components/SearchToolbar';
import StatusBadge from '../components/StatusBadge';
import Icon from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/LoadingSkeleton';
import parcelService from '../lib/parcelService';
import { useToast } from '../contexts/ToastContext';

const VEHICLE_OPTIONS = [
  { id: 'bike', label: 'Bike', icon: 'two_wheeler' },
  { id: 'auto', label: 'Auto', icon: 'electric_rickshaw' },
  { id: 'cab', label: 'Cab', icon: 'local_taxi' },
  { id: 'cab_ev', label: 'Cab EV', icon: 'electric_car' },
  { id: 'truck', label: 'Mini Truck', icon: 'local_shipping' },
];

export default function ParcelCategories() {
  const { addToast } = useToast();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  // Edit Category Modal State
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [editForm, setEditForm] = useState({
    maxWeightKg: '',
    allowedVehicleTypes: [],
    requiresPickupOtp: false,
    requiresDeliveryOtp: false,
    requiresProofOfDelivery: false,
    isActive: true,
  });
  const [editSaving, setEditSaving] = useState(false);

  // Archive Confirmation Modal State
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [archivingCategory, setArchivingCategory] = useState(null);
  const [archiveSaving, setArchiveSaving] = useState(false);

  const fetchCategories = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await parcelService.getCategories();
      if (res.success && Array.isArray(res.data)) {
        setCategories(res.data);
      } else {
        setError('Unexpected response shape when retrieving parcel categories.');
      }
    } catch (err) {
      console.error('Failed to load parcel categories:', err);
      setError(err.response?.data?.message || 'Failed to communicate with parcel category API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (editModalOpen) setEditModalOpen(false);
        if (archiveModalOpen) setArchiveModalOpen(false);
      }
    };
    if (editModalOpen || archiveModalOpen) {
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }
  }, [editModalOpen, archiveModalOpen]);

  // Open Edit Modal
  const handleOpenEdit = (cat) => {
    const rawVehicles = Array.isArray(cat.allowed_vehicle_types || cat.allowedVehicleTypes)
      ? (cat.allowed_vehicle_types || cat.allowedVehicleTypes)
      : [];

    setEditingCategory(cat);
    setEditForm({
      maxWeightKg: cat.max_weight_kg ?? cat.maxWeightKg ?? '',
      allowedVehicleTypes: rawVehicles,
      requiresPickupOtp: Boolean(cat.requires_pickup_otp ?? cat.requiresPickupOtp),
      requiresDeliveryOtp: Boolean(cat.requires_delivery_otp ?? cat.requiresDeliveryOtp),
      requiresProofOfDelivery: Boolean(cat.requires_proof_of_delivery ?? cat.requiresProofOfDelivery),
      isActive: Boolean(cat.is_active ?? cat.isActive ?? true),
    });
    setEditModalOpen(true);
  };

  // Toggle vehicle selection in edit form
  const handleToggleVehicle = (vehicleId) => {
    setEditForm((prev) => {
      const exists = prev.allowedVehicleTypes.includes(vehicleId);
      const updated = exists
        ? prev.allowedVehicleTypes.filter((v) => v !== vehicleId)
        : [...prev.allowedVehicleTypes, vehicleId];
      return { ...prev, allowedVehicleTypes: updated };
    });
  };

  // Save Category Edits
  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingCategory) return;

    setEditSaving(true);
    try {
      const payload = {
        maxWeightKg: editForm.maxWeightKg ? parseFloat(editForm.maxWeightKg) : null,
        allowedVehicleTypes: editForm.allowedVehicleTypes,
        requiresPickupOtp: editForm.requiresPickupOtp,
        requiresDeliveryOtp: editForm.requiresDeliveryOtp,
        requiresProofOfDelivery: editForm.requiresProofOfDelivery,
        isActive: editForm.isActive,
      };

      const res = await parcelService.updateCategory(editingCategory.id, payload);
      if (res.success) {
        addToast({
          type: 'driver_approved',
          title: 'Category Updated',
          message: `Configuration for "${editingCategory.name}" saved successfully.`,
        });
        setEditModalOpen(false);
        setEditingCategory(null);
        await fetchCategories();
      } else {
        addToast({
          type: 'server_error',
          title: 'Update Failed',
          message: res.message || 'Failed to update category.',
        });
      }
    } catch (err) {
      console.error('Failed to update category:', err);
      addToast({
        type: 'server_error',
        title: 'Save Failed',
        message: err.response?.data?.message || 'Server error while saving category.',
      });
    } finally {
      setEditSaving(false);
    }
  };

  // Quick Toggle Active State directly from card
  const handleToggleActive = async (cat) => {
    const currentActive = Boolean(cat.is_active ?? cat.isActive ?? true);
    const newActive = !currentActive;

    setUpdatingId(cat.id);
    try {
      const res = await parcelService.updateCategory(cat.id, { isActive: newActive });
      if (res.success) {
        addToast({
          type: newActive ? 'driver_approved' : 'system_alert',
          title: newActive ? 'Category Activated' : 'Category Deactivated',
          message: `"${cat.name}" is now ${newActive ? 'active for bookings' : 'deactivated'}.`,
        });
        // Optimistic local state update
        setCategories((prev) =>
          prev.map((c) => (c.id === cat.id ? { ...c, is_active: newActive, isActive: newActive } : c))
        );
      } else {
        addToast({
          type: 'server_error',
          title: 'Toggle Failed',
          message: res.message || 'Could not update category status.',
        });
      }
    } catch (err) {
      console.error('Failed to toggle category active status:', err);
      addToast({
        type: 'server_error',
        title: 'Update Failed',
        message: err.response?.data?.message || 'Error updating status.',
      });
    } finally {
      setUpdatingId(null);
    }
  };

  // Open Archive Modal
  const handleOpenArchive = (cat) => {
    setArchivingCategory(cat);
    setArchiveModalOpen(true);
  };

  // Execute Archive (Deactivate)
  const handleConfirmArchive = async () => {
    if (!archivingCategory) return;
    setArchiveSaving(true);
    try {
      const res = await parcelService.updateCategory(archivingCategory.id, { isActive: false });
      if (res.success) {
        addToast({
          type: 'system_alert',
          title: 'Category Archived',
          message: `"${archivingCategory.name}" has been archived and deactivated.`,
        });
        setArchiveModalOpen(false);
        setArchivingCategory(null);
        await fetchCategories();
      }
    } catch (err) {
      addToast({
        type: 'server_error',
        title: 'Archive Failed',
        message: err.response?.data?.message || 'Failed to archive category.',
      });
    } finally {
      setArchiveSaving(false);
    }
  };

  const filteredCategories = categories.filter((cat) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const name = (cat.name || '').toLowerCase();
    const code = (cat.code || '').toLowerCase();
    const desc = (cat.description || '').toLowerCase();
    return name.includes(q) || code.includes(q) || desc.includes(q);
  });

  return (
    <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Header */}
      <PageHeader
        title="Parcel Categories"
        description="Authoritative logistics categories, package dimensions, weight constraints, and mandatory verification policies."
        icon="category"
        badge={
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
            {categories.length} {categories.length === 1 ? 'Category' : 'Categories'} Configured
          </span>
        }
        actions={
          <button
            type="button"
            onClick={fetchCategories}
            className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5 shadow-soft"
          >
            <Icon name="refresh" size={16} />
            <span>Refresh</span>
          </button>
        }
      />

      {/* Search Toolbar */}
      <SearchToolbar
        placeholder="Search category name, code, or description…"
        searchQuery={search}
        onSearchChange={setSearch}
        className="!mb-0"
      >
        {!loading && !error && (
          <span className="ml-auto text-xs font-medium text-secondary tabular-nums">
            Showing {filteredCategories.length} {filteredCategories.length === 1 ? 'category' : 'categories'}
          </span>
        )}
      </SearchToolbar>

      {/* Content State */}
      {loading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : error ? (
        <div className="app-card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/40 flex items-center justify-center mx-auto">
            <Icon name="error_outline" size={24} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-on-surface">Unable to load parcel categories</h3>
            <p className="text-xs text-secondary mt-1">{error}</p>
          </div>
          <button
            onClick={fetchCategories}
            className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl shadow-soft"
          >
            Retry Connection
          </button>
        </div>
      ) : filteredCategories.length === 0 ? (
        <div className="app-card p-8">
          <EmptyState
            icon="category"
            title="No categories match your search"
            description="Try adjusting your search criteria to find available package categories."
            actionText={search ? 'Clear Search' : null}
            onAction={() => setSearch('')}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5 xl:gap-6">
          {filteredCategories.map((cat) => {
            const vehicles = Array.isArray(cat.allowed_vehicle_types || cat.allowedVehicleTypes)
              ? (cat.allowed_vehicle_types || cat.allowedVehicleTypes)
              : [];
            const maxWeight = cat.max_weight_kg ?? cat.maxWeightKg;
            const maxDim = cat.max_dimensions || cat.maxDimensions;
            const requiresPod = Boolean(cat.requires_proof_of_delivery ?? cat.requiresProofOfDelivery);
            const requiresPickupOtp = Boolean(cat.requires_pickup_otp ?? cat.requiresPickupOtp);
            const requiresDeliveryOtp = Boolean(cat.requires_delivery_otp ?? cat.requiresDeliveryOtp);
            const isActive = Boolean(cat.is_active ?? cat.isActive ?? true);
            const isUpdating = updatingId === cat.id;

            const dimLabel = maxDim
              ? (typeof maxDim === 'object' ? `${maxDim.l || 0}×${maxDim.w || 0}×${maxDim.h || 0} cm` : String(maxDim))
              : 'Standard';

            return (
              <div
                key={cat.id}
                className="app-card rounded-2xl overflow-hidden border border-outline-variant/60 bg-surface flex flex-col justify-between hover:shadow-card-hover transition-all duration-200"
              >
                {/* Clean, Non-Overflowing Header */}
                <div className="p-4 pb-3 flex min-h-[88px] items-start justify-between gap-3 border-b border-outline-variant/40 bg-surface-container-low/30">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0 border border-primary/20 shadow-xs">
                      <Icon name={cat.icon || 'inventory_2'} size={22} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-bold text-on-surface line-clamp-2 leading-snug tracking-tight">{cat.name}</h4>
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-surface-container-high font-semibold text-secondary inline-block mt-0.5">
                        {cat.code}
                      </span>
                    </div>
                  </div>

                  {/* Clean Badge Container with zero bleed */}
                  <div className="shrink-0 flex items-center gap-1.5 pt-0.5">
                    <StatusBadge status={isActive ? 'active' : 'inactive'} />
                  </div>
                </div>

                {/* Card Body with Clear Visual Hierarchy */}
                <div className="p-4 space-y-3 flex-1">
                  {/* Category Description */}
                  <p className="text-xs text-secondary leading-relaxed line-clamp-2 min-h-[32px]">
                    {cat.description || 'Standard logistics category with baseline SLA and packaging constraints.'}
                  </p>

                  {/* Standardized Key-Value Metadata Grid */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-surface-container-low/60 border border-outline-variant/40">
                      <span className="text-[10px] font-bold text-secondary uppercase tracking-wider block">Max Weight</span>
                      <span className="font-black text-sm text-on-surface font-mono-data mt-0.5 block">
                        {maxWeight != null ? `${maxWeight} kg` : '—'}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-surface-container-low/60 border border-outline-variant/40">
                      <span className="text-[10px] font-bold text-secondary uppercase tracking-wider block">Max Dimensions</span>
                      <span className="font-semibold text-xs text-on-surface font-mono-data mt-0.5 block truncate" title={dimLabel}>
                        {dimLabel}
                      </span>
                    </div>
                  </div>

                  {/* Verification Protocols with Distinct Dividers */}
                  <div className="space-y-1.5 p-2.5 rounded-xl bg-surface-container-low/40 border border-outline-variant/40 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-secondary flex items-center gap-1.5 text-[11px]">
                        <Icon name="pin" size={14} className="text-primary" />
                        <span>Pickup Verification</span>
                      </span>
                      <span className={`font-bold text-[10px] px-2 py-0.5 rounded-md border ${
                        requiresPickupOtp
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                          : 'bg-surface-container text-secondary border-outline-variant/50'
                      }`}>
                        {requiresPickupOtp ? 'OTP Required' : 'Optional'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-outline-variant/30">
                      <span className="text-secondary flex items-center gap-1.5 text-[11px]">
                        <Icon name="verified" size={14} className="text-teal-600 dark:text-teal-400" />
                        <span>Delivery Verification</span>
                      </span>
                      <span className={`font-bold text-[10px] px-2 py-0.5 rounded-md border ${
                        requiresDeliveryOtp
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                          : 'bg-surface-container text-secondary border-outline-variant/50'
                      }`}>
                        {requiresDeliveryOtp ? 'OTP Required' : 'Optional'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-outline-variant/30">
                      <span className="text-secondary flex items-center gap-1.5 text-[11px]">
                        <Icon name="draw" size={14} className="text-indigo-600 dark:text-indigo-400" />
                        <span>Proof of Delivery</span>
                      </span>
                      <span className={`font-bold text-[10px] px-2 py-0.5 rounded-md border ${
                        requiresPod
                          ? 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20'
                          : 'bg-surface-container text-secondary border-outline-variant/50'
                      }`}>
                        {requiresPod ? 'POD Required' : 'Optional'}
                      </span>
                    </div>
                  </div>

                  {/* Eligible Vehicle Fleet with Ample Bottom Margin & Padding */}
                  <div className="space-y-1 pt-0">
                    <span className="text-[10px] font-bold text-secondary uppercase tracking-wider block">
                      Eligible Fleet
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {vehicles.length > 0 ? (
                        vehicles.map((v) => (
                          <span
                            key={v}
                            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-surface-container-high text-on-surface border border-outline-variant/60 shadow-2xs capitalize flex items-center gap-1"
                          >
                            <span>{v.replace(/_/g, ' ')}</span>
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-secondary italic">All fleet vehicles authorized</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Actionable Admin Control Footer */}
                <div className="p-3 px-4 bg-surface-container-low/50 border-t border-outline-variant/50 flex items-center justify-between gap-2 mt-auto">
                  {/* Quick Active/Inactive Toggle */}
                  <button
                    type="button"
                    onClick={() => handleToggleActive(cat)}
                    disabled={isUpdating}
                    className={`text-[11px] font-bold px-2.5 py-1.5 rounded-xl border transition-all flex items-center gap-1.5 ${
                      isActive
                        ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/20'
                        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                    }`}
                  >
                    {isUpdating ? (
                      <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Icon name={isActive ? 'pause_circle' : 'play_circle'} size={15} />
                    )}
                    <span>{isActive ? 'Deactivate' : 'Activate'}</span>
                  </button>

                  {/* Action Controls */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(cat)}
                      className="app-button app-button-secondary px-3 py-1.5 text-[11px] font-bold rounded-xl flex items-center gap-1.5 shadow-soft hover:border-primary"
                    >
                      <Icon name="edit" size={14} className="text-primary" />
                      <span>Edit Category</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenArchive(cat)}
                      className="p-1.5 rounded-xl text-secondary hover:text-rose-600 hover:bg-rose-500/10 transition-colors border border-transparent hover:border-rose-500/20"
                      title={isActive ? 'Archive Category' : 'Already Inactive'}
                    >
                      <Icon name="archive" size={16} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Category Modal */}
      {editModalOpen && editingCategory && (
        <div className="app-modal-backdrop" onClick={() => setEditModalOpen(false)}>
          <div className="app-modal max-w-lg p-6 space-y-5" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3.5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
                  <Icon name={editingCategory.icon || 'category'} size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-on-surface">Edit Category</h3>
                  <p className="text-xs text-secondary mt-0.5">
                    Configure specifications and verification policies for <strong>{editingCategory.name}</strong> ({editingCategory.code})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              {/* Max Weight */}
              <div>
                <label className="block font-semibold text-secondary mb-1">
                  Maximum Weight Capacity (kg)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="500"
                  required
                  value={editForm.maxWeightKg}
                  onChange={(e) => setEditForm({ ...editForm, maxWeightKg: e.target.value })}
                  placeholder="e.g. 15.0"
                  className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-semibold focus:border-primary outline-none"
                />
              </div>

              {/* Eligible Vehicle Fleet */}
              <div>
                <label className="block font-semibold text-secondary mb-1.5">
                  Eligible Fleet Types
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {VEHICLE_OPTIONS.map((v) => {
                    const selected = editForm.allowedVehicleTypes.includes(v.id);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleToggleVehicle(v.id)}
                        className={`px-3 py-2 rounded-xl border text-left flex items-center gap-2 transition-all font-semibold ${
                          selected
                            ? 'bg-primary/10 border-primary text-primary shadow-xs'
                            : 'bg-surface-container-low border-outline-variant/60 text-secondary hover:text-on-surface'
                        }`}
                      >
                        <Icon name={v.icon} size={16} />
                        <span>{v.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Verification & Status Toggles */}
              <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/60 space-y-3">
                <span className="text-[11px] font-bold text-secondary uppercase tracking-wider block">
                  Security & Workflow Invariants
                </span>

                <label className="flex items-center justify-between cursor-pointer">
                  <div className="space-y-0.5 pr-2">
                    <span className="font-bold text-on-surface block">Mandatory Pickup OTP</span>
                    <span className="text-[11px] text-secondary block">
                      Driver must input sender's one-time code to confirm package custody.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={editForm.requiresPickupOtp}
                    onChange={(e) => setEditForm({ ...editForm, requiresPickupOtp: e.target.checked })}
                    className="w-4 h-4 text-primary rounded accent-primary shrink-0"
                  />
                </label>

                <div className="border-t border-outline-variant/40 pt-2.5">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div className="space-y-0.5 pr-2">
                      <span className="font-bold text-on-surface block">Mandatory Delivery OTP</span>
                      <span className="text-[11px] text-secondary block">
                        Recipient must supply verified code before package is released.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={editForm.requiresDeliveryOtp}
                      onChange={(e) => setEditForm({ ...editForm, requiresDeliveryOtp: e.target.checked })}
                      className="w-4 h-4 text-primary rounded accent-primary shrink-0"
                    />
                  </label>
                </div>

                <div className="border-t border-outline-variant/40 pt-2.5">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div className="space-y-0.5 pr-2">
                      <span className="font-bold text-on-surface block">Proof of Delivery (POD) Required</span>
                      <span className="text-[11px] text-secondary block">
                        Driver must record digital signature or recipient photo upon handover.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={editForm.requiresProofOfDelivery}
                      onChange={(e) => setEditForm({ ...editForm, requiresProofOfDelivery: e.target.checked })}
                      className="w-4 h-4 text-primary rounded accent-primary shrink-0"
                    />
                  </label>
                </div>

                <div className="border-t border-outline-variant/40 pt-2.5">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div className="space-y-0.5 pr-2">
                      <span className="font-bold text-on-surface block">Category Active</span>
                      <span className="text-[11px] text-secondary block">
                        Make this category available for customer package bookings.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={editForm.isActive}
                      onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })}
                      className="w-4 h-4 text-primary rounded accent-primary shrink-0"
                    />
                  </label>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex justify-end gap-2.5 pt-3 border-t border-outline-variant/60">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="app-button app-button-primary px-5 py-2 text-xs font-bold rounded-xl shadow-soft flex items-center gap-1.5"
                >
                  {editSaving && (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  )}
                  <span>{editSaving ? 'Saving Changes...' : 'Save Configuration'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Archive Confirmation Modal */}
      {archiveModalOpen && archivingCategory && (
        <div className="app-modal-backdrop" onClick={() => setArchiveModalOpen(false)}>
          <div className="app-modal max-w-sm p-6 space-y-4 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center mx-auto border border-amber-500/20">
              <Icon name="archive" size={24} />
            </div>
            <div>
              <h3 className="text-base font-bold text-on-surface">Archive Category?</h3>
              <p className="text-xs text-secondary mt-1 leading-relaxed">
                Archiving <strong>"{archivingCategory.name}"</strong> will deactivate it from active customer booking manifests. Existing historical parcels will remain intact.
              </p>
            </div>
            <div className="flex justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setArchiveModalOpen(false)}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={archiveSaving}
                onClick={handleConfirmArchive}
                className="app-button app-button-danger px-4 py-2 text-xs font-bold rounded-xl shadow-soft flex items-center gap-1.5"
              >
                {archiveSaving && (
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                )}
                <span>Confirm Archive</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
