import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';
import Icon from '../components/Icon';
import { PageSkeleton } from '../components/LoadingSkeleton';
import parcelService from '../lib/parcelService';
import { formatDateTime } from '../lib/formatDate';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import DriverAssignmentModal from '../components/DriverAssignmentModal';

export default function ParcelDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasPermission, admin } = useAuth();
  const { socket, driverLocations } = useSocket();

  const [parcel, setParcel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Modals / Action Prompts
  const [actionModal, setActionModal] = useState(null); // 'cancel' | 'fail' | 'return' | 'status' | 'settle'
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [isReassign, setIsReassign] = useState(false);
  const [reasonInput, setReasonInput] = useState('');
  const [targetStatus, setTargetStatus] = useState('');
  const [remarksInput, setRemarksInput] = useState('');
  const [showPricingSnapshot, setShowPricingSnapshot] = useState(false);

  // Load parcel details
  const fetchParcelDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await parcelService.getParcel(id);
      if (res.success && res.data) {
        setParcel(res.data);
      } else {
        setError(`Parcel #${id} could not be retrieved.`);
      }
    } catch (err) {
      console.error('Failed to load parcel details:', err);
      setError(err.response?.data?.message || 'Failed to load parcel details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchParcelDetails();
  }, [fetchParcelDetails]);

  // Real-time updates via Socket.IO
  useEffect(() => {
    if (!socket || !id) return;

    const handleUpdate = (data) => {
      const updatedId = data?.parcelId || data?.id;
      if (String(updatedId) === String(id)) {
        fetchParcelDetails();
      }
    };

    socket.on('parcel:update', handleUpdate);
    socket.on('parcel:driver_assigned', handleUpdate);
    socket.on('parcel:driver_accepted', handleUpdate);
    socket.on('parcel:otp_verified', handleUpdate);
    socket.on('parcel:settled', handleUpdate);

    return () => {
      socket.off('parcel:update', handleUpdate);
      socket.off('parcel:driver_assigned', handleUpdate);
      socket.off('parcel:driver_accepted', handleUpdate);
      socket.off('parcel:otp_verified', handleUpdate);
      socket.off('parcel:settled', handleUpdate);
    };
  }, [socket, id, fetchParcelDetails]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (actionModal) setActionModal(null);
        if (showAssignModal) setShowAssignModal(false);
      }
    };
    if (actionModal || showAssignModal) {
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }
  }, [actionModal, showAssignModal]);

  // Handle Lifecycle Action
  const handleExecuteAction = async () => {
    try {
      setActionLoading(true);
      if (actionModal === 'cancel') {
        if (!reasonInput.trim()) {
          alert('Cancellation reason is required.');
          setActionLoading(false);
          return;
        }
        await parcelService.cancelParcel(id, reasonInput.trim());
      } else if (actionModal === 'fail') {
        if (!reasonInput.trim()) {
          alert('Failure reason is required.');
          setActionLoading(false);
          return;
        }
        await parcelService.markFailed(id, reasonInput.trim());
      } else if (actionModal === 'return') {
        await parcelService.initiateReturn(id, reasonInput.trim() || 'Admin initiated return');
      } else if (actionModal === 'settle') {
        await parcelService.settleParcel(id);
      } else if (actionModal === 'status') {
        if (!targetStatus) {
          alert('Please select a target status.');
          setActionLoading(false);
          return;
        }
        await parcelService.changeStatus(id, {
          toStatus: targetStatus,
          remarks: remarksInput.trim() || 'Admin manual transition',
        });
      }

      setActionModal(null);
      setReasonInput('');
      setRemarksInput('');
      setTargetStatus('');
      await fetchParcelDetails();
    } catch (err) {
      console.error('Action failed:', err);
      alert(err.response?.data?.message || 'Operation failed. Check backend state constraints.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return <PageSkeleton />;
  }

  if (error || !parcel) {
    return (
      <main className="px-6 sm:px-8 lg:px-10 xl:px-12 py-5 lg:py-6 max-w-[1600px] mx-auto space-y-6">
        <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/30 text-center space-y-3">
          <Icon name="error" size={36} className="text-red-600 dark:text-red-400 mx-auto" />
          <h2 className="text-lg font-bold text-on-surface">Unable to load parcel details</h2>
          <p className="text-sm text-secondary max-w-md mx-auto">{error}</p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              onClick={() => navigate('/parcels/all')}
              className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
            >
              Back to Parcels
            </button>
            <button
              onClick={fetchParcelDetails}
              className="brand-gradient text-white px-4 py-2 text-xs font-semibold rounded-xl"
            >
              Retry
            </button>
          </div>
        </div>
      </main>
    );
  }

  const status = parcel.status || 'BOOKED';
  const settlementStatus = parcel.settlement_status || parcel.settlementStatus || 'unsettled';
  const canCancel = hasPermission('parcels.cancel') && !['DELIVERED', 'COMPLETED', 'CUSTOMER_CANCELLED', 'DRIVER_CANCELLED', 'ADMIN_CANCELLED', 'RETURNED'].includes(status);
  const canSettle = hasPermission('parcels.update') && (status === 'DELIVERED' || status === 'COMPLETED') && settlementStatus !== 'settled';
  const canUpdate = hasPermission('parcels.update');
  const canAssign = hasPermission('parcels.assign') && ['BOOKED', 'SEARCHING_DRIVER'].includes(status);
  const canReassign = hasPermission('parcels.assign') && ['DRIVER_ASSIGNED', 'DRIVER_ARRIVING'].includes(status);

  const createdDate = parcel.created_at ? new Date(parcel.created_at) : null;
  const formattedCreated = createdDate ? formatDateTime(createdDate, '12h-nosec', 'dd MMMM yyyy') : '—';

  return (
    <main className="px-6 sm:px-8 lg:px-10 xl:px-12 py-5 lg:py-6 max-w-[1600px] mx-auto space-y-6">
      {/* Header & Primary Actions */}
      <PageHeader
        eyebrow="Logistics Manifest & Ledger"
        title={`Parcel ${parcel.tracking_number || (parcel.id ? `#${parcel.id}` : 'N/A')}`}
        subtitle={`Booked on ${formattedCreated}${parcel.pricing_region || parcel.pricingRegion ? ` · Region: ${parcel.pricing_region || parcel.pricingRegion}` : ''}`}
        icon="inventory_2"
        badge={<StatusBadge status={status} pulse={['SEARCHING_DRIVER', 'IN_TRANSIT'].includes(status)} />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => navigate('/parcels/all')}
              className="app-button app-button-secondary px-3 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Icon name="arrow_back" size={16} />
              <span>Back</span>
            </button>

            {canAssign && (
              <button
                onClick={() => {
                  setIsReassign(false);
                  setShowAssignModal(true);
                }}
                className="brand-gradient text-white px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5 shadow-soft hover:opacity-95"
              >
                <Icon name="person_add" size={16} />
                <span>Assign Driver</span>
              </button>
            )}

            {canReassign && (
              <button
                onClick={() => {
                  setIsReassign(true);
                  setShowAssignModal(true);
                }}
                className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400"
              >
                <Icon name="swap_horiz" size={16} />
                <span>Reassign Driver</span>
              </button>
            )}

            {parcel.driver_id && (
              <button
                onClick={() => navigate('/parcels/live')}
                className="app-button app-button-secondary px-3 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400"
              >
                <Icon name="share_location" size={16} />
                <span>Live Map Radar</span>
              </button>
            )}

            {canSettle && (
              <button
                onClick={() => setActionModal('settle')}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5 shadow-soft"
              >
                <Icon name="account_balance_wallet" size={16} />
                <span>Execute Settlement</span>
              </button>
            )}

            {canCancel && (
              <button
                onClick={() => {
                  setReasonInput('');
                  setActionModal('cancel');
                }}
                className="app-button bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/50 hover:bg-rose-100 px-3 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
              >
                <Icon name="cancel" size={16} />
                <span>Cancel Parcel</span>
              </button>
            )}

            {canUpdate && (
              <button
                onClick={() => {
                  setTargetStatus('');
                  setRemarksInput('');
                  setActionModal('status');
                }}
                className="app-button app-button-secondary px-3 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
              >
                <Icon name="sync_alt" size={16} />
                <span>Change Status</span>
              </button>
            )}
          </div>
        }
      />

      {/* Top 3-Column Operational Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Sender Information */}
        <div className="app-card p-5 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/60 text-xs font-bold text-secondary uppercase tracking-wider">
            <Icon name="person" size={16} className="text-primary" />
            <span>Sender Details</span>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="text-sm font-bold text-on-surface">{parcel.sender_name}</div>
            <div className="flex items-center gap-2 text-secondary">
              <Icon name="call" size={14} />
              <span className="font-mono-data font-semibold">{parcel.sender_phone}</span>
            </div>
            {parcel.sender_email && (
              <div className="flex items-center gap-2 text-secondary">
                <Icon name="mail" size={14} />
                <span>{parcel.sender_email}</span>
              </div>
            )}
            <div className="text-[11px] text-slate-500 pt-1">
              Customer ID: {parcel.sender_id ? `#${parcel.sender_id}` : 'Guest User'}
            </div>
          </div>
        </div>

        {/* Receiver Information */}
        <div className="app-card p-5 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/60 text-xs font-bold text-secondary uppercase tracking-wider">
            <Icon name="person_pin" size={16} className="text-teal-600 dark:text-teal-400" />
            <span>Receiver Details</span>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="text-sm font-bold text-on-surface">{parcel.receiver_name}</div>
            <div className="flex items-center gap-2 text-secondary">
              <Icon name="call" size={14} />
              <span className="font-mono-data font-semibold">{parcel.receiver_phone}</span>
            </div>
            {parcel.receiver_alternate_phone && (
              <div className="flex items-center gap-2 text-secondary">
                <Icon name="phone_iphone" size={14} />
                <span className="font-mono-data">Alt: {parcel.receiver_alternate_phone}</span>
              </div>
            )}
            <div className="text-[11px] text-slate-500 pt-1">
              Recipient Contact Verified
            </div>
          </div>
        </div>

        {/* Assigned Fleet Driver */}
        <div className="app-card p-5 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-outline-variant/60 text-xs font-bold text-secondary uppercase tracking-wider">
            <div className="flex items-center gap-2">
              <Icon name="badge" size={16} className="text-indigo-600 dark:text-indigo-400" />
              <span>Assigned Driver</span>
            </div>
            {parcel.driver_id && (
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">Assigned</span>
            )}
          </div>
          {parcel.driver_id ? (
            <div className="space-y-2 text-xs">
              <div className="text-sm font-bold text-on-surface">{parcel.driverName}</div>
              <div className="flex items-center gap-2 text-secondary">
                <Icon name="call" size={14} />
                <span className="font-mono-data font-semibold">{parcel.driverPhone}</span>
              </div>
              <div className="flex items-center gap-2 text-secondary">
                <Icon name="two_wheeler" size={14} />
                <span>Vehicle: {parcel.vehicle_type || parcel.driverVehicleType || 'Bike'}</span>
                {parcel.driverRating && (
                  <span className="text-amber-500 font-bold flex items-center gap-0.5">
                    ★ {Number(parcel.driverRating).toFixed(1)}
                  </span>
                )}
              </div>
              <div className="pt-2 flex items-center justify-between border-t border-outline-variant/40">
                <span className="text-[11px] text-slate-500">ID: #{parcel.driver_id}</span>
                {canReassign && (
                  <button
                    onClick={() => {
                      setIsReassign(true);
                      setShowAssignModal(true);
                    }}
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Reassign Driver →
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="py-3 text-center space-y-2.5">
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                No Driver Assigned
              </span>
              <p className="text-[11px] text-secondary">
                Order is awaiting fleet dispatch assignment.
              </p>
              {canAssign && (
                <button
                  onClick={() => {
                    setIsReassign(false);
                    setShowAssignModal(true);
                  }}
                  className="brand-gradient text-white px-3 py-1.5 text-xs font-semibold rounded-xl shadow-soft"
                >
                  Assign Fleet Driver
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Route & Package Specifications Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Pickup & Destination Waypoints */}
        <div className="lg:col-span-7 app-card p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-outline-variant/60">
            <h3 className="font-bold text-sm text-on-surface flex items-center gap-2">
              <Icon name="route" size={18} className="text-primary" />
              <span>Route & Waypoints</span>
            </h3>
            <span className="text-xs font-semibold text-secondary tabular-nums">
              Estimated Distance: <strong>{parcel.distance_km || 0} km</strong>
            </span>
          </div>

          <div className="space-y-4">
            {/* Pickup Waypoint */}
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low/40 border border-outline-variant/50">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shrink-0">
                P
              </div>
              <div className="min-w-0 flex-1 text-xs space-y-1">
                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
                  Pickup Location
                </span>
                <p className="font-semibold text-on-surface leading-snug">
                  {parcel.pickup_address}
                </p>
                <div className="text-[11px] text-secondary font-mono-data">
                  Coords: {parcel?.pickup_lat != null && parcel?.pickup_lng != null && String(parcel.pickup_lat).trim() !== '' && String(parcel.pickup_lng).trim() !== '' ? `${parcel.pickup_lat}, ${parcel.pickup_lng}` : 'Coordinates Unavailable'}
                </div>
                {parcel.pickup_instructions && (
                  <div className="p-2 rounded-lg bg-surface-container text-secondary text-[11px] mt-1">
                    <strong>Instructions:</strong> {parcel.pickup_instructions}
                  </div>
                )}
                {parcel.pickup_verified_at && (
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold pt-1">
                    ✓ Pickup Verified at: {formatDateTime(new Date(parcel.pickup_verified_at), '12h', 'dd-MMM-yyyy')}
                  </div>
                )}
              </div>
            </div>

            {/* Drop Waypoint */}
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low/40 border border-outline-variant/50">
              <div className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold shrink-0">
                D
              </div>
              <div className="min-w-0 flex-1 text-xs space-y-1">
                <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider block">
                  Destination Location
                </span>
                <p className="font-semibold text-on-surface leading-snug">
                  {parcel.drop_address || 'Address Unavailable'}
                </p>
                <div className="text-[11px] text-secondary font-mono-data">
                  Coords: {parcel?.drop_lat != null && parcel?.drop_lng != null && String(parcel.drop_lat).trim() !== '' && String(parcel.drop_lng).trim() !== '' ? `${parcel.drop_lat}, ${parcel.drop_lng}` : 'Coordinates Unavailable'}
                </div>
                {parcel.delivery_instructions && (
                  <div className="p-2 rounded-lg bg-surface-container text-secondary text-[11px] mt-1">
                    <strong>Instructions:</strong> {parcel.delivery_instructions}
                  </div>
                )}
                {parcel.delivered_at && (
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold pt-1">
                    ✓ Delivered at: {formatDateTime(new Date(parcel.delivered_at), '12h', 'dd-MMM-yyyy')}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Package Specifications & Handling */}
        <div className="lg:col-span-5 app-card p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-outline-variant/60">
            <h3 className="font-bold text-sm text-on-surface flex items-center gap-2">
              <Icon name="package_2" size={18} className="text-primary" />
              <span>Package Specifications</span>
            </h3>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary">
              {parcel.categoryName || 'Standard Parcel'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-surface-container-low/50 border border-outline-variant/40">
              <span className="text-secondary block text-[11px]">Weight</span>
              <span className="text-base font-bold text-on-surface tabular-nums">
                {parcel?.weight_kg != null ? `${parcel.weight_kg} kg` : (parcel?.weight != null ? `${parcel.weight} kg` : '—')}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface-container-low/50 border border-outline-variant/40">
              <span className="text-secondary block text-[11px]">Number of Packages</span>
              <span className="text-base font-bold text-on-surface tabular-nums">
                {parcel?.number_of_packages != null ? `${parcel.number_of_packages} pkg` : '1 pkg'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface-container-low/50 border border-outline-variant/40">
              <span className="text-secondary block text-[11px]">Dimensions (L × W × H)</span>
              <span className="text-xs font-bold text-on-surface font-mono-data">
                {parcel?.length_cm != null && parcel?.width_cm != null && parcel?.height_cm != null
                  ? `${parcel.length_cm} × ${parcel.width_cm} × ${parcel.height_cm} cm`
                  : (parcel?.dimensions?.l != null && parcel?.dimensions?.w != null && parcel?.dimensions?.h != null
                      ? `${parcel.dimensions.l} × ${parcel.dimensions.w} × ${parcel.dimensions.h} cm`
                      : '—')}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface-container-low/50 border border-outline-variant/40">
              <span className="text-secondary block text-[11px]">Declared Value</span>
              <span className="text-xs font-bold text-on-surface tabular-nums">
                ₹{Number(parcel?.declared_value || 0).toLocaleString()}
              </span>
            </div>
          </div>

          {/* Description & Flags */}
          {parcel.package_description && (
            <div className="text-xs text-secondary">
              <strong className="text-on-surface">Description:</strong> {parcel.package_description}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {parcel.is_fragile && (
              <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                ⚠ Fragile Handling Required
              </span>
            )}
            {parcel.requires_cold_storage && (
              <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30">
                ❄ Cold Storage Required
              </span>
            )}
            {parcel.special_handling_instructions && (
              <span className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-surface-container text-secondary">
                Note: {parcel.special_handling_instructions}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Financial Ledger & Immutable Snapshot */}
      <div className="app-card p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-outline-variant/60">
          <div className="flex items-center gap-2">
            <Icon name="account_balance" size={18} className="text-primary" />
            <h3 className="font-bold text-sm text-on-surface">Financial Ledger & Settlement</h3>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs uppercase font-bold text-secondary">
              Payment Status:{' '}
              <strong className={parcel.payment_status === 'paid' ? 'text-emerald-600' : 'text-amber-600'}>
                {parcel.payment_status || 'pending'}
              </strong>
            </span>
            <span className="text-xs uppercase font-bold text-secondary">
              Settlement Status:{' '}
              <strong className={settlementStatus === 'settled' ? 'text-emerald-600' : 'text-amber-600'}>
                {settlementStatus}
              </strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-surface-container-low/60 border border-outline-variant/40">
            <span className="text-secondary text-[11px] block">Base Fare</span>
            <span className="font-bold text-on-surface tabular-nums">₹{Number(parcel.base_fare || 0).toFixed(2)}</span>
          </div>
          <div className="p-3 rounded-xl bg-surface-container-low/60 border border-outline-variant/40">
            <span className="text-secondary text-[11px] block">Distance Charge</span>
            <span className="font-bold text-on-surface tabular-nums">₹{Number(parcel.distance_fare || 0).toFixed(2)}</span>
          </div>
          <div className="p-3 rounded-xl bg-surface-container-low/60 border border-outline-variant/40">
            <span className="text-secondary text-[11px] block">Weight Charge</span>
            <span className="font-bold text-on-surface tabular-nums">₹{Number(parcel.weight_fare || 0).toFixed(2)}</span>
          </div>
          <div className="p-3 rounded-xl bg-surface-container-low/60 border border-outline-variant/40">
            <span className="text-secondary text-[11px] block">Platform Fee</span>
            <span className="font-bold text-on-surface tabular-nums">₹{Number(parcel.platform_fee || 0).toFixed(2)}</span>
          </div>
          <div className="p-3 rounded-xl bg-surface-container-low/60 border border-outline-variant/40">
            <span className="text-secondary text-[11px] block">Driver Earnings</span>
            <span className="font-bold text-cyan-600 dark:text-cyan-400 tabular-nums">₹{Number(parcel.driver_earnings || 0).toFixed(2)}</span>
          </div>
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
            <span className="text-emerald-700 dark:text-emerald-300 text-[11px] font-bold block">Total Fare</span>
            <span className="font-black text-base text-emerald-600 dark:text-emerald-400 tabular-nums">₹{Number(parcel.total_fare || 0).toFixed(2)}</span>
          </div>
        </div>

        {/* Expandable Pricing Snapshot Inspector */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowPricingSnapshot((p) => !p)}
            className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
          >
            <Icon name={showPricingSnapshot ? 'expand_less' : 'expand_more'} size={16} />
            <span>{showPricingSnapshot ? 'Hide Immutable Pricing Snapshot' : 'View Immutable Pricing Snapshot'}</span>
          </button>
          {showPricingSnapshot && (
            <pre className="mt-2 p-3 bg-surface-container-high rounded-xl text-[11px] font-mono-data overflow-x-auto text-on-surface border border-outline-variant/60">
              {JSON.stringify(parcel.pricing_snapshot || parcel.pricingSnapshot || {}, null, 2)}
            </pre>
          )}
        </div>
      </div>

      {/* Visual Immutable Timeline */}
      <div className="app-card p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-outline-variant/60">
          <div className="flex items-center gap-2">
            <Icon name="history" size={18} className="text-primary" />
            <h3 className="font-bold text-sm text-on-surface">Immutable Status Audit Trail</h3>
          </div>
          <span className="text-xs text-secondary">
            {parcel.statusHistory?.length || 0} Transition Events Recorded
          </span>
        </div>

        {(!parcel.statusHistory || parcel.statusHistory.length === 0) ? (
          <div className="py-6 text-center text-xs text-secondary">
            No status history transitions recorded.
          </div>
        ) : (
          <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-outline-variant">
            {parcel.statusHistory.map((item, idx) => {
              const eventTime = item.created_at ? new Date(item.created_at) : null;
              const formattedTime = eventTime ? formatDateTime(eventTime, '12h', 'dd-MMM-yyyy') : '—';
              const actorBadgeColor =
                item.actor_type === 'admin'
                  ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                  : item.actor_type === 'driver'
                  ? 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300'
                  : 'bg-surface-container text-secondary';

              return (
                <div key={item.id || idx} className="relative">
                  <div className="absolute -left-[27px] top-1 w-3 h-3 rounded-full bg-primary ring-4 ring-surface" />
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-2 flex-wrap">
                      <StatusBadge status={item.to_status} />
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${actorBadgeColor}`}>
                        {item.actor_type || 'system'}
                      </span>
                      <span className="text-secondary font-mono-data text-[11px]">{formattedTime}</span>
                    </div>
                    {item.remarks && (
                      <p className="text-secondary text-xs pl-0.5">{item.remarks}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Action Dialog / Modal */}
      {actionModal && (
        <div 
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
          onClick={() => setActionModal(null)}
        >
          <div 
            className="app-card p-6 max-w-md w-full space-y-4 shadow-2xl animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <h3 className="font-bold text-base text-on-surface capitalize">
                {actionModal === 'cancel'
                  ? 'Confirm Parcel Cancellation'
                  : actionModal === 'settle'
                  ? 'Execute Financial Settlement'
                  : 'Change Parcel Operational Status'}
              </h3>
              <button
                onClick={() => setActionModal(null)}
                className="text-secondary hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {actionModal === 'cancel' && (
              <div className="space-y-3">
                <p className="text-xs text-secondary leading-relaxed">
                  Cancelling this parcel will trigger cancellation fee policies according to the parcel state machine. A valid reason must be provided.
                </p>
                <textarea
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder="Enter detailed cancellation reason..."
                  rows={3}
                  className="app-input w-full p-2.5 text-xs bg-surface-container-low border border-outline-variant/70 rounded-xl outline-none"
                />
              </div>
            )}

            {actionModal === 'settle' && (
              <div className="space-y-3 text-xs text-secondary leading-relaxed">
                <p>
                  This action will idempotently settle the delivery fare:
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>Transfer driver earnings (₹{Number(parcel.driver_earnings || 0).toFixed(2)}) to Driver Wallet.</li>
                  <li>Record platform revenue (₹{Number(parcel.platform_revenue || 0).toFixed(2)}) in ledger.</li>
                  <li>Update settlement status to <strong className="text-emerald-600">settled</strong>.</li>
                </ul>
              </div>
            )}

            {actionModal === 'status' && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-secondary font-bold block mb-1">Target Status</label>
                  <select
                    value={targetStatus}
                    onChange={(e) => setTargetStatus(e.target.value)}
                    className="app-input w-full p-2 text-xs bg-surface-container-low border border-outline-variant/70 rounded-xl text-on-surface outline-none"
                  >
                    <option value="">Select Target Status...</option>
                    <option value="SEARCHING_DRIVER">SEARCHING_DRIVER</option>
                    <option value="DRIVER_ARRIVING">DRIVER_ARRIVING</option>
                    <option value="PICKUP_VERIFICATION">PICKUP_VERIFICATION</option>
                    <option value="IN_TRANSIT">IN_TRANSIT</option>
                    <option value="ARRIVED_AT_DESTINATION">ARRIVED_AT_DESTINATION</option>
                    <option value="DELIVERY_VERIFICATION">DELIVERY_VERIFICATION</option>
                    <option value="DELIVERY_FAILED">DELIVERY_FAILED</option>
                    <option value="RETURN_REQUIRED">RETURN_REQUIRED</option>
                    <option value="RETURN_IN_PROGRESS">RETURN_IN_PROGRESS</option>
                    <option value="RETURNED">RETURNED</option>
                  </select>
                </div>
                <div>
                  <label className="text-secondary font-bold block mb-1">Admin Remarks</label>
                  <input
                    type="text"
                    value={remarksInput}
                    onChange={(e) => setRemarksInput(e.target.value)}
                    placeholder="Reason for status transition..."
                    className="app-input w-full p-2 text-xs bg-surface-container-low border border-outline-variant/70 rounded-xl outline-none"
                  />
                </div>
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                disabled={actionLoading}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteAction}
                disabled={actionLoading}
                className={`app-button px-4 py-2 text-xs font-semibold rounded-xl text-white shadow-soft transition-all ${
                  actionModal === 'cancel'
                    ? 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800'
                    : 'app-button-primary'
                }`}
              >
                {actionLoading ? 'Executing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Driver Assignment Modal */}
      <DriverAssignmentModal
        parcel={parcel}
        isOpen={showAssignModal}
        onClose={() => setShowAssignModal(false)}
        onSuccess={() => fetchParcelDetails()}
        isReassign={isReassign}
      />
    </main>
  );
}
