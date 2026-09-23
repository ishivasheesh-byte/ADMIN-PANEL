import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import SearchToolbar from '../components/SearchToolbar';
import StatusBadge from '../components/StatusBadge';
import Icon from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/LoadingSkeleton';
import parcelService from '../lib/parcelService';
import { formatDateTime } from '../lib/formatDate';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import DriverAssignmentModal from '../components/DriverAssignmentModal';

const STATUS_GROUPS = {
  all: { label: 'All Parcels', status: '' },
  pending: { label: 'Pending Dispatch', status: 'BOOKED,SEARCHING_DRIVER' },
  assigned: { label: 'Driver Assigned', status: 'DRIVER_ASSIGNED,DRIVER_ARRIVING,PICKUP_VERIFICATION' },
  'in-transit': { label: 'In Transit', status: 'PICKED_UP,IN_TRANSIT,ARRIVED_AT_DESTINATION,DELIVERY_VERIFICATION' },
  delivered: { label: 'Delivered', status: 'DELIVERED,COMPLETED' },
  cancelled: { label: 'Cancelled', status: 'CUSTOMER_CANCELLED,DRIVER_CANCELLED,ADMIN_CANCELLED' },
  failed: { label: 'Failed / Return', status: 'DELIVERY_FAILED,RETURN_REQUIRED,RETURN_IN_PROGRESS,RETURNED' },
};

export default function AllParcels({ defaultTab = null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { hasPermission } = useAuth();
  const { socket } = useSocket();

  // Determine active tab from route path or query param if not explicitly provided
  const activeTabKey = useMemo(() => {
    if (defaultTab && defaultTab !== 'all') return defaultTab;
    const searchParams = new URLSearchParams(location.search);
    const queryTab = searchParams.get('tab') || searchParams.get('status');
    if (queryTab && STATUS_GROUPS[queryTab]) return queryTab;
    if (defaultTab) return defaultTab;
    const path = location.pathname.replace('/parcels/', '').replace('/parcels', '');
    if (STATUS_GROUPS[path]) return path;
    return 'all';
  }, [location.pathname, location.search, defaultTab]);

  // Query States
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [category, setCategory] = useState('');
  const [settlementStatus, setSettlementStatus] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  // Data States
  const [parcels, setParcels] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [assignParcel, setAssignParcel] = useState(null);
  const [showAssignModal, setShowAssignModal] = useState(false);

  // Real-time updates via Socket.IO
  useEffect(() => {
    if (!socket) return;

    const handleUpdate = (data) => {
      const id = data?.parcelId || data?.id;
      if (!id) return;
      setParcels((prev) =>
        prev.map((p) => {
          if (p.id === id) {
            return {
              ...p,
              status: data.toStatus || data.status || p.status,
              driverName: data.driverName || p.driverName,
              driverPhone: data.driverPhone || p.driverPhone,
              driverId: data.driverId || p.driverId,
            };
          }
          return p;
        })
      );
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
  }, [socket]);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  // Fetch categories on mount
  useEffect(() => {
    async function loadCategories() {
      try {
        const res = await parcelService.getCategories();
        if (res.success) setCategories(res.data || []);
      } catch (err) {
        console.error('Failed to load categories:', err);
      }
    }
    loadCategories();
  }, []);

  // Fetch parcels from server
  const fetchParcels = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const statusFilter = STATUS_GROUPS[activeTabKey]?.status || '';

      const queryParams = {
        page,
        limit,
        search: debouncedSearch.trim() || undefined,
        status: statusFilter || undefined,
        categoryId: category ? parseInt(category, 10) : undefined,
        settlementStatus: settlementStatus || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        sortBy,
        sortOrder,
      };

      const res = await parcelService.listParcels(queryParams);
      if (res.success) {
        setParcels(res.data || []);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      } else {
        setError('Failed to retrieve parcel delivery records.');
      }
    } catch (err) {
      console.error('Failed to fetch parcels:', err);
      setError(err.response?.data?.message || 'Error communicating with parcel backend.');
    } finally {
      setLoading(false);
    }
  }, [activeTabKey, page, limit, debouncedSearch, category, settlementStatus, dateFrom, dateTo, sortBy, sortOrder]);

  useEffect(() => {
    fetchParcels();
  }, [fetchParcels]);

  // Tab switcher
  const handleTabChange = (tabKey) => {
    if (tabKey === 'all') {
      navigate('/parcels/all');
    } else {
      navigate(`/parcels/${tabKey}`);
    }
    setPage(1);
  };

  // Reset filters
  const handleClearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setCategory('');
    setSettlementStatus('');
    setDateFrom('');
    setDateTo('');
    setSortBy('created_at');
    setSortOrder('desc');
    setPage(1);
  };

  const hasActiveFilters = Boolean(search || category || settlementStatus || dateFrom || dateTo);

  return (
    <main className="px-6 sm:px-8 lg:px-10 xl:px-12 py-5 lg:py-6 max-w-[1600px] mx-auto space-y-6">
      <PageHeader
        eyebrow="Fleet Dispatch & Tracking"
        title="Parcel Orders & Operations"
        subtitle="Manage end-to-end parcel deliveries, track courier status transitions, review financials, and dispatch fleet drivers."
        icon="inventory_2"
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={fetchParcels}
              disabled={loading}
              className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Icon name="refresh" size={16} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
            <button
              onClick={() => navigate('/parcels')}
              className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Icon name="dashboard" size={16} />
              <span>Dashboard</span>
            </button>
          </div>
        }
      />

      {/* Operational State Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-outline-variant/60 custom-scrollbar text-xs font-medium">
        {Object.entries(STATUS_GROUPS).map(([key, item]) => {
          const isActive = activeTabKey === key;
          return (
            <button
              key={key}
              onClick={() => handleTabChange(key)}
              className={`px-3.5 py-2 rounded-xl whitespace-nowrap transition-all duration-150 flex items-center gap-1.5 font-semibold ${
                isActive
                  ? 'bg-primary text-white shadow-soft'
                  : 'text-secondary hover:text-on-surface hover:bg-surface-container'
              }`}
            >
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Search & Filter Toolbar */}
      <SearchToolbar
        searchQuery={search}
        onSearchChange={setSearch}
        placeholder="Search tracking ID, sender, receiver, address..."
        filters={
          <>
            {/* Category Filter */}
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="app-input text-xs py-2 px-3 bg-surface-container-low border border-outline-variant/70 rounded-xl text-on-surface outline-none cursor-pointer"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            {/* Settlement Status Filter */}
            <select
              value={settlementStatus}
              onChange={(e) => {
                setSettlementStatus(e.target.value);
                setPage(1);
              }}
              className="app-input text-xs py-2 px-3 bg-surface-container-low border border-outline-variant/70 rounded-xl text-on-surface outline-none cursor-pointer"
            >
              <option value="">All Settlements</option>
              <option value="unsettled">Unsettled</option>
              <option value="settled">Settled</option>
              <option value="failed">Failed</option>
            </select>

            {/* Sort Field */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="app-input text-xs py-2 px-3 bg-surface-container-low border border-outline-variant/70 rounded-xl text-on-surface outline-none cursor-pointer"
            >
              <option value="created_at">Date Created</option>
              <option value="total_fare">Total Fare</option>
              <option value="distance_km">Distance</option>
              <option value="weight_kg">Weight</option>
              <option value="status">Status</option>
            </select>

            {/* Sort Order Toggle */}
            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
              className="app-button app-button-secondary p-2 rounded-xl text-secondary hover:text-on-surface"
              title={sortOrder === 'asc' ? 'Sort Ascending' : 'Sort Descending'}
            >
              <Icon name={sortOrder === 'asc' ? 'arrow_upward' : 'arrow_downward'} size={16} />
            </button>

            {/* Clear Filters Button */}
            {hasActiveFilters && (
              <button
                onClick={handleClearFilters}
                className="text-xs text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 font-semibold px-2"
              >
                <Icon name="clear_all" size={16} />
                <span>Clear Filters</span>
              </button>
            )}
          </>
        }
      />

      {/* Error Banner */}
      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 flex items-center justify-between text-sm">
          <div className="flex items-center gap-2.5">
            <Icon name="error" size={20} />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchParcels}
            className="px-3 py-1 text-xs font-bold bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Parcels Table */}
      <div className="app-card overflow-hidden">
        {loading ? (
          <TableSkeleton rows={8} cols={7} />
        ) : parcels.length === 0 ? (
          <EmptyState
            icon="inventory_2"
            title="No parcels found"
            description={
              hasActiveFilters
                ? 'No parcel orders match your active search or filter criteria.'
                : 'There are currently no parcels in this operational queue.'
            }
            actionText={hasActiveFilters ? 'Clear All Filters' : 'Refresh Queue'}
            onAction={hasActiveFilters ? handleClearFilters : fetchParcels}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline-variant/60 bg-surface-container-low/40 text-[11px] font-bold text-secondary uppercase tracking-wider">
                  <th className="py-3 px-4">Tracking ID</th>
                  <th className="py-3 px-4">Status & Settlement</th>
                  <th className="py-3 px-4">Sender & Receiver</th>
                  <th className="py-3 px-4">Pickup & Drop Route</th>
                  <th className="py-3 px-4">Specifications</th>
                  <th className="py-3 px-4">Fare & Earnings</th>
                  <th className="py-3 px-4">Assigned Driver</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {parcels.map((parcel) => {
                  const createdDate = parcel.createdAt ? new Date(parcel.createdAt) : null;
                  const formattedDate = createdDate ? formatDateTime(createdDate, '12h-nosec', 'dd-MMM-yyyy') : '—';

                  return (
                    <tr
                      key={parcel.id}
                      onClick={() => navigate(`/parcels/${parcel.id}`)}
                      className="hover:bg-surface-container-low/60 cursor-pointer transition-colors"
                    >
                      {/* Tracking ID & Date */}
                      <td className="py-3.5 px-4">
                        <div className="font-mono-data font-bold text-primary hover:underline">
                          {parcel.trackingNumber || `#${parcel.id}`}
                        </div>
                        <div className="text-[11px] text-secondary mt-0.5">{formattedDate}</div>
                      </td>

                      {/* Status & Settlement Badges */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1 items-start">
                          <StatusBadge status={parcel.status} />
                          {parcel.settlementStatus && (
                            <span className="text-[10px] uppercase font-bold text-secondary tracking-wider">
                              Settlement: <span className={parcel.settlementStatus === 'settled' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>{parcel.settlementStatus}</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Sender & Receiver */}
                      <td className="py-3.5 px-4">
                        <div className="text-on-surface font-medium">
                          <span className="text-secondary text-[11px] block">From:</span>
                          {parcel.senderName} ({parcel.senderPhone})
                        </div>
                        <div className="text-on-surface mt-1 font-medium">
                          <span className="text-secondary text-[11px] block">To:</span>
                          {parcel.receiverName} ({parcel.receiverPhone})
                        </div>
                      </td>

                      {/* Waypoints */}
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="truncate text-on-surface" title={parcel.pickupAddress}>
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold mr-1">●</span>
                          {parcel.pickupAddress}
                        </div>
                        <div className="truncate text-secondary mt-1" title={parcel.dropAddress}>
                          <span className="text-red-500 font-bold mr-1">■</span>
                          {parcel.dropAddress}
                        </div>
                      </td>

                      {/* Specifications */}
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-on-surface">
                          {parcel.categoryName || 'Standard'}
                        </div>
                        <div className="text-[11px] text-secondary mt-0.5">
                          {parcel.weightKg ? `${parcel.weightKg} kg` : '—'} · {parcel.distanceKm ? `${parcel.distanceKm} km` : '—'}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {parcel.vehicleType || 'Bike'}
                        </div>
                      </td>

                      {/* Fare & Payouts */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-on-surface tabular-nums">
                          ₹{Math.round(Number(parcel.totalFare || 0)).toLocaleString()}
                        </div>
                        <div className="text-[11px] text-secondary tabular-nums mt-0.5">
                          Payout: ₹{Math.round(Number(parcel.driverEarnings || 0)).toLocaleString()}
                        </div>
                        <span className="text-[10px] font-semibold text-slate-500 uppercase">
                          {parcel.paymentMethod || 'cash'}
                        </span>
                      </td>

                      {/* Driver */}
                      <td className="py-3.5 px-4">
                        {parcel.driverName ? (
                          <div>
                            <div className="font-semibold text-on-surface">{parcel.driverName}</div>
                            <div className="text-[11px] text-secondary font-mono-data">{parcel.driverPhone}</div>
                          </div>
                        ) : (
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                            Unassigned
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {hasPermission('parcels.assign') && ['BOOKED', 'SEARCHING_DRIVER'].includes(parcel.status) && (
                            <button
                              onClick={() => {
                                setAssignParcel(parcel);
                                setShowAssignModal(true);
                              }}
                              className="brand-gradient text-white px-2.5 py-1 text-xs font-semibold rounded-lg inline-flex items-center gap-1 shadow-soft hover:opacity-95"
                              title="Assign fleet driver"
                            >
                              <Icon name="person_add" size={14} />
                              <span>Assign</span>
                            </button>
                          )}
                          <button
                            onClick={() => navigate(`/parcels/${parcel.id}`)}
                            className="app-button app-button-secondary px-2.5 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1 hover:text-primary"
                          >
                            <span>Details</span>
                            <Icon name="chevron_right" size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Controls */}
        {!loading && parcels.length > 0 && (
          <div className="p-4 border-t border-outline-variant/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-secondary">
            <div className="flex items-center gap-2">
              <span>
                Showing <strong className="text-on-surface">{(page - 1) * limit + 1}</strong> to{' '}
                <strong className="text-on-surface">
                  {Math.min(page * limit, pagination.total)}
                </strong>{' '}
                of <strong className="text-on-surface">{pagination.total}</strong> parcels
              </span>
              <span className="text-slate-400">|</span>
              <div className="flex items-center gap-1.5">
                <span>Per page:</span>
                <select
                  value={limit}
                  onChange={(e) => {
                    setLimit(Number(e.target.value));
                    setPage(1);
                  }}
                  className="bg-surface-container-low border border-outline-variant/60 rounded-lg px-2 py-1 text-on-surface outline-none"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="app-button app-button-secondary px-3 py-1.5 text-xs rounded-lg disabled:opacity-40"
              >
                Previous
              </button>
              <span className="px-2 font-mono-data font-semibold text-on-surface">
                Page {page} of {pagination.totalPages || 1}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(pagination.totalPages || 1, p + 1))}
                disabled={page >= (pagination.totalPages || 1)}
                className="app-button app-button-secondary px-3 py-1.5 text-xs rounded-lg disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Driver Assignment Modal */}
      <DriverAssignmentModal
        parcel={assignParcel}
        isOpen={showAssignModal}
        onClose={() => {
          setShowAssignModal(false);
          setAssignParcel(null);
        }}
        onSuccess={() => fetchParcels()}
        isReassign={false}
      />
    </main>
  );
}
