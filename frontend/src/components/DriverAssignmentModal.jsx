import { useState, useEffect, useCallback } from 'react';
import Icon from './Icon';
import StatusBadge from './StatusBadge';
import parcelService from '../lib/parcelService';

export default function DriverAssignmentModal({
  parcel,
  isOpen,
  onClose,
  onSuccess,
  isReassign = false,
}) {
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedDriverId, setSelectedDriverId] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');

  // Fetch eligible drivers whenever modal opens
  const fetchEligibleDrivers = useCallback(async () => {
    if (!parcel?.id) return;
    try {
      setLoading(true);
      setError(null);
      setSelectedDriverId(null);
      const res = await parcelService.getEligibleDrivers(parcel.id);
      if (res.success) {
        setDrivers(res.data || []);
      } else {
        setError('Failed to fetch eligible drivers for this delivery.');
      }
    } catch (err) {
      console.error('Failed to load eligible drivers:', err);
      setError(err.response?.data?.message || 'Unable to query fleet availability.');
    } finally {
      setLoading(false);
    }
  }, [parcel?.id]);

  useEffect(() => {
    if (isOpen) {
      fetchEligibleDrivers();
      setRemarks('');
      setReason('');
    }
  }, [isOpen, fetchEligibleDrivers]);

  if (!isOpen || !parcel) return null;

  const handleAssign = async () => {
    if (!selectedDriverId) return;

    try {
      setSubmitting(true);
      let res;
      if (isReassign) {
        res = await parcelService.reassignDriver(parcel.id, selectedDriverId, reason.trim() || 'Admin manual reassignment');
      } else {
        res = await parcelService.assignDriver(parcel.id, selectedDriverId, remarks.trim() || undefined);
      }

      if (res.success) {
        onSuccess?.(res.data);
        onClose();
      } else {
        alert(res.message || 'Driver assignment failed.');
      }
    } catch (err) {
      console.error('Assignment error:', err);
      alert(err.response?.data?.message || 'Assignment failed. Check driver eligibility.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredDrivers = drivers.filter((d) => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    return (
      (d.name && d.name.toLowerCase().includes(q)) ||
      (d.phone && d.phone.includes(q)) ||
      (d.vehicleType && d.vehicleType.toLowerCase().includes(q))
    );
  });

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="app-card max-w-xl w-full flex flex-col max-h-[90vh] shadow-2xl animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="p-5 border-b border-outline-variant/60 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
              <Icon name="person_add" size={22} />
            </div>
            <div>
              <h3 className="font-bold text-base text-on-surface">
                {isReassign ? 'Reassign Delivery Driver' : 'Dispatch & Assign Driver'}
              </h3>
              <p className="text-xs text-secondary">
                Parcel <strong className="font-mono-data text-on-surface">{parcel.tracking_number || parcel.trackingNumber || `#${parcel.id}`}</strong> · Required Vehicle: <strong>{parcel.vehicle_type || parcel.vehicleType || 'Any'}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={submitting}
            className="text-secondary hover:text-on-surface p-1 rounded-lg"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        {/* Pickup Reference */}
        <div className="px-5 py-2.5 bg-surface-container-low/50 border-b border-outline-variant/40 flex items-center justify-between text-xs text-secondary">
          <div className="truncate max-w-sm">
            <span className="font-bold text-emerald-600 dark:text-emerald-400 mr-1">Pickup:</span>
            <span>{parcel.pickup_address || parcel.pickupAddress}</span>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 shrink-0">
            {drivers.length} candidate{drivers.length !== 1 ? 's' : ''} evaluated
          </span>
        </div>

        {/* Search Toolbar */}
        <div className="p-3 border-b border-outline-variant/40">
          <div className="relative">
            <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Search candidate drivers by name, phone, vehicle..."
              className="app-input w-full pl-9 pr-3 py-1.5 text-xs bg-surface-container-low border border-outline-variant/60 rounded-xl outline-none"
            />
          </div>
        </div>

        {/* Drivers List */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-2">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-secondary text-xs">
              <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              <span>Checking fleet availability & proximity...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-center text-xs text-red-600 dark:text-red-400 space-y-2">
              <p>{error}</p>
              <button
                type="button"
                onClick={fetchEligibleDrivers}
                className="px-3 py-1 bg-red-600 text-white rounded-lg font-bold"
              >
                Retry
              </button>
            </div>
          ) : filteredDrivers.length === 0 ? (
            <div className="py-10 text-center text-secondary text-xs space-y-2">
              <Icon name="no_accounts" size={32} className="mx-auto text-slate-400" />
              <p className="font-bold text-on-surface">No eligible drivers available</p>
              <p className="max-w-xs mx-auto text-slate-500">
                All matching drivers are either offline, unverified, outside operational range, or engaged in active deliveries.
              </p>
            </div>
          ) : (
            filteredDrivers.map((driver) => {
              const isSelected = selectedDriverId === driver.id;

              return (
                <div
                  key={driver.id}
                  onClick={() => setSelectedDriverId(driver.id)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-primary/10 border-primary ring-1 ring-primary'
                      : 'bg-surface-container-low/40 border-outline-variant/60 hover:bg-surface-container-low'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-surface-container flex items-center justify-center font-bold text-on-surface shrink-0">
                      {driver.name ? driver.name[0].toUpperCase() : 'D'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-on-surface truncate">{driver.name}</span>
                        <span className="text-[11px] font-mono-data text-secondary">({driver.phone})</span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-secondary">
                        <span className="font-semibold text-slate-600 dark:text-slate-400">{driver.vehicleType}</span>
                        <span>·</span>
                        <span className="text-amber-500 font-bold">★ {Number(driver.rating || 5.0).toFixed(1)}</span>
                        <span>·</span>
                        {driver.distanceKm !== null ? (
                          <span className="font-semibold text-on-surface">
                            {driver.distanceKm} km from pickup
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Distance unavailable</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* GPS Freshness & Selection Radio */}
                  <div className="flex items-center gap-3 shrink-0">
                    {driver.isLocationFresh ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Live GPS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20" title="Driver reported coordinates are older than 120s or unavailable">
                        GPS Stale
                      </span>
                    )}

                    <div className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                      isSelected ? 'border-primary bg-primary text-white' : 'border-outline-variant bg-surface'
                    }`}>
                      {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Inputs & Actions Footer */}
        <div className="p-4 border-t border-outline-variant/60 bg-surface-container-low/30 space-y-3">
          {isReassign ? (
            <div>
              <label className="text-xs font-bold text-secondary block mb-1">
                Reassignment Reason <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason for changing driver partner (required for audit)..."
                className="app-input w-full p-2 text-xs bg-surface-container-low border border-outline-variant/70 rounded-xl outline-none"
              />
            </div>
          ) : (
            <div>
              <label className="text-xs font-bold text-secondary block mb-1">
                Dispatch Remarks (Optional)
              </label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Internal dispatch notes..."
                className="app-input w-full p-2 text-xs bg-surface-container-low border border-outline-variant/70 rounded-xl outline-none"
              />
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <div className="text-[11px] text-secondary">
              {selectedDriverId ? (
                <span>Driver partner selected</span>
              ) : (
                <span>Please select an eligible driver from the list</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="app-button app-button-secondary px-3.5 py-1.5 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAssign}
                disabled={!selectedDriverId || submitting || (isReassign && !reason.trim())}
                className="brand-gradient text-white px-4 py-1.5 text-xs font-semibold rounded-xl disabled:opacity-50 shadow-soft"
              >
                {submitting ? 'Assigning...' : isReassign ? 'Confirm Reassignment' : 'Assign Driver'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
