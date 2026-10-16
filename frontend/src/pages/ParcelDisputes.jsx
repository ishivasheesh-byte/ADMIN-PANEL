import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';
import Icon from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/LoadingSkeleton';
import parcelService from '../lib/parcelService';
import { formatDateTime } from '../lib/formatDate';
import ComplianceBadge from '../components/ComplianceBadge';
import { useToast } from '../contexts/ToastContext';

const PRIORITY_BADGES = {
  critical: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-900',
  high: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300 border-orange-300 dark:border-orange-900',
  medium: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-900',
  low: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700',
};

export default function ParcelDisputes() {
  const navigate = useNavigate();
  const { addToast } = useToast() || {};
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });

  // Resolution Drawer State
  const [selectedDispute, setSelectedDispute] = useState(null);
  const [resolutionAction, setResolutionAction] = useState('approve'); // 'approve' | 'credit_wallet' | 'reject'
  const [refundAmount, setRefundAmount] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState(null);

  const fetchDisputes = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {
        page,
        limit: 20,
      };
      if (search.trim()) params.search = search.trim();
      if (statusFilter) params.status = statusFilter;
      if (priorityFilter) params.priority = priorityFilter;

      const res = await parcelService.listDisputes(params);
      if (res.success && Array.isArray(res.data)) {
        setDisputes(res.data);
        if (res.pagination) setPagination(res.pagination);
      } else {
        setError('Unexpected response shape when loading parcel disputes.');
      }
    } catch (err) {
      console.error('Failed to load parcel disputes:', err);
      setError(err.response?.data?.message || 'Failed to communicate with disputes API.');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, priorityFilter]);

  useEffect(() => {
    fetchDisputes();
  }, [fetchDisputes]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedDispute(null);
    };
    if (selectedDispute) {
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }
  }, [selectedDispute]);

  const handleOpenReview = (dispute, e) => {
    e?.stopPropagation();
    setSelectedDispute(dispute);
    setResolveError(null);
    setResolutionAction('approve');
    setRefundAmount(String(dispute.claimedAmount ?? dispute.claimed_amount ?? ''));
    setResolutionNotes(dispute.resolutionNotes ?? dispute.resolution_notes ?? '');
  };

  const handleExecuteResolution = async (e) => {
    e.preventDefault();
    if (!selectedDispute) return;

    setResolving(true);
    setResolveError(null);

    try {
      let payload = {};
      if (resolutionAction === 'approve') {
        payload = {
          status: 'RESOLVED',
          refundAmount: parseFloat(refundAmount) || 0,
          resolutionNotes: resolutionNotes.trim() || 'Claim approved by admin with direct refund.',
        };
      } else if (resolutionAction === 'credit_wallet') {
        payload = {
          status: 'RESOLVED',
          refundAmount: parseFloat(refundAmount) || 0,
          resolutionNotes: resolutionNotes.trim() || 'Claim approved with credit to customer wallet.',
        };
      } else if (resolutionAction === 'grant_coins') {
        payload = {
          status: 'RESOLVED',
          refundAmount: 0,
          compensationType: 'LOYALTY_COINS_PERK',
          coinsGranted: parseInt(refundAmount, 10) || 0,
          resolutionNotes: `[Loyalty Coins Perk (Non-Monetary)] ${resolutionNotes.trim() || 'Claim resolved via non-monetary loyalty coins compensation.'}`,
        };
      } else if (resolutionAction === 'reject') {
        if (!resolutionNotes.trim()) {
          setResolveError('Rejection reason is required.');
          setResolving(false);
          return;
        }
        payload = {
          status: 'REJECTED',
          refundAmount: 0,
          resolutionNotes: resolutionNotes.trim(),
        };
      }

      const res = await parcelService.updateDispute(selectedDispute.id, payload);
      if (res.success) {
        setSelectedDispute(null);
        if (addToast) {
          if (resolutionAction === 'grant_coins') {
            addToast({
              type: 'complaint_resolved',
              title: 'Loyalty Coins Perk Granted',
              message: `Awarded ${payload.coinsGranted} non-monetary Torkk Coins to ${selectedDispute.complainantName || 'user'} for dispute ${selectedDispute.disputeNumber || ''}`,
            });
          } else if (resolutionAction === 'approve') {
            addToast({
              type: 'complaint_resolved',
              title: 'Cash Refund Processed',
              message: `Approved refund of ₹${payload.refundAmount} for dispute ${selectedDispute.disputeNumber || ''}`,
            });
          } else if (resolutionAction === 'credit_wallet') {
            addToast({
              type: 'complaint_resolved',
              title: 'Wallet Credit Applied',
              message: `Credited ₹${payload.refundAmount} to wallet for dispute ${selectedDispute.disputeNumber || ''}`,
            });
          } else {
            addToast({
              type: 'complaint_resolved',
              title: 'Dispute Rejected',
              message: `Dispute ${selectedDispute.disputeNumber || ''} marked as rejected.`,
            });
          }
        }
        await fetchDisputes();
      } else {
        setResolveError(res.message || 'Failed to update dispute status.');
      }
    } catch (err) {
      console.error('Resolution error:', err);
      setResolveError(err.response?.data?.message || 'Error executing claim adjudication.');
    } finally {
      setResolving(false);
    }
  };

  const totalPages = pagination.totalPages || 1;
  const showStart = pagination.total > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0;
  const showEnd = Math.min(pagination.page * pagination.limit, pagination.total);

  return (
    <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      <PageHeader
        title="Parcel Claims & Disputes"
        description="Formal customer and courier dispute escalation queue, damage claims, and refund adjudications."
        icon="report_problem"
        badge={
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
            {pagination.total} {pagination.total === 1 ? 'Dispute' : 'Disputes'} Recorded
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <ComplianceBadge variant="subtle" />
            <button
              type="button"
              onClick={fetchDisputes}
              className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Icon name="refresh" size={16} />
              <span>Refresh</span>
            </button>
          </div>
        }
      />

      {/* Search & Filters Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Icon name="search" size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
          <input
            type="text"
            placeholder="Search by Dispute ID, Parcel #, or Phone..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="app-input w-full pl-10 pr-4 py-2 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-on-surface placeholder:text-secondary focus:border-primary outline-none"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface"
            >
              <Icon name="close" size={16} />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="app-input px-3 py-2 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-on-surface font-semibold focus:border-primary outline-none"
          >
            <option value="">All Statuses</option>
            <option value="OPEN">OPEN</option>
            <option value="UNDER_REVIEW">UNDER REVIEW</option>
            <option value="RESOLVED">RESOLVED</option>
            <option value="REJECTED">REJECTED</option>
            <option value="ESCALATED">ESCALATED</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
            className="app-input px-3 py-2 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-on-surface font-semibold focus:border-primary outline-none"
          >
            <option value="">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>

      {/* Content Table */}
      {loading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : error ? (
        <div className="app-card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/40 flex items-center justify-center mx-auto">
            <Icon name="error_outline" size={24} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-on-surface">Unable to load parcel disputes</h3>
            <p className="text-xs text-secondary mt-1">{error}</p>
          </div>
          <button
            onClick={fetchDisputes}
            className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl"
          >
            Retry Connection
          </button>
        </div>
      ) : disputes.length === 0 ? (
        <div className="app-card p-8">
          <EmptyState
            icon="report_problem"
            title="No disputes found"
            description="There are currently no active disputes matching your filter criteria."
            actionText={search || statusFilter || priorityFilter ? 'Clear Filters' : null}
            onAction={() => {
              setSearch('');
              setStatusFilter('');
              setPriorityFilter('');
              setPage(1);
            }}
          />
        </div>
      ) : (
        <div className="app-card w-full min-w-0 overflow-hidden">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/70 bg-surface-container-low/60 text-secondary font-bold uppercase tracking-wider text-[11px]">
                  <th className="px-5 py-3.5">Dispute # & Created</th>
                  <th className="px-5 py-3.5">Parcel Manifest</th>
                  <th className="px-5 py-3.5">Complainant</th>
                  <th className="px-5 py-3.5">Category & Description</th>
                  <th className="px-5 py-3.5">Claimed / Refund</th>
                  <th className="px-5 py-3.5">Priority</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/50">
                {disputes.map((d) => {
                  const createdDate = d.createdAt || d.created_at ? new Date(d.createdAt || d.created_at) : null;
                  const formattedCreated = createdDate ? formatDateTime(createdDate) : '—';
                  const priorityClass = PRIORITY_BADGES[d.priority?.toLowerCase()] || PRIORITY_BADGES.medium;
                  const claimed = Number(d.claimedAmount ?? d.claimed_amount ?? 0);
                  const refund = Number(d.refundAmount ?? d.refund_amount ?? 0);

                  return (
                    <tr
                      key={d.id}
                      className="hover:bg-surface-container-low/50 transition-colors"
                    >
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="font-mono-data font-bold text-on-surface text-sm block">
                          {d.disputeNumber || d.dispute_number || `#DSP-${d.id}`}
                        </span>
                        <span className="text-[11px] text-secondary block mt-0.5">{formattedCreated}</span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <span
                          onClick={() => d.parcelId && navigate(`/parcels/${d.parcelId}`)}
                          className="text-primary font-mono-data font-bold hover:underline cursor-pointer block"
                        >
                          {d.trackingNumber || d.tracking_number || (d.parcelId ? `Parcel #${d.parcelId}` : '—')}
                        </span>
                        <span className="text-[10px] text-secondary">Click to view parcel</span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <div className="font-bold text-on-surface">
                          {d.complainantName || d.complainant_name || 'Complainant'}
                        </div>
                        <div className="text-[11px] text-secondary flex items-center gap-1.5 mt-0.5">
                          <span className="capitalize px-1.5 py-0.2 rounded bg-surface-container text-[10px] font-semibold">
                            {d.complainantType || d.complainant_type || 'User'}
                          </span>
                          <span className="font-mono">{d.complainantPhone || d.complainant_phone || '—'}</span>
                        </div>
                      </td>

                      <td className="px-5 py-4 max-w-xs">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-surface-container text-on-surface border border-outline-variant/60 capitalize">
                          {(d.category || 'Dispute').replace(/_/g, ' ')}
                        </span>
                        <p className="text-secondary truncate mt-1 text-xs">
                          {d.description || 'No description recorded'}
                        </p>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap font-mono-data">
                        <div>Claimed: <strong className="text-on-surface">₹{claimed.toFixed(2)}</strong></div>
                        {refund > 0 ? (
                          <div className="text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">
                            Refund: ₹{refund.toFixed(2)}
                          </div>
                        ) : (d.resolutionNotes || d.resolution_notes || '').includes('Loyalty Coins Perk') ? (
                          <div className="text-purple-600 dark:text-purple-400 font-semibold mt-0.5 flex items-center gap-1 text-[11px]">
                            <span>🪙 Coins Perk</span>
                          </div>
                        ) : null}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider border ${priorityClass}`}>
                          {d.priority || 'medium'}
                        </span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <StatusBadge status={d.status || 'OPEN'} />
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={(e) => handleOpenReview(d, e)}
                          className="app-button app-button-secondary px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 ml-auto hover:border-primary transition-colors"
                        >
                          <Icon name="gavel" size={14} />
                          <span>Review Claim</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination.total > 0 && (
            <div className="px-5 py-3.5 border-t border-outline-variant/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-secondary">
              <span>
                Showing <strong className="text-on-surface">{showStart}</strong> to{' '}
                <strong className="text-on-surface">{showEnd}</strong> of{' '}
                <strong className="text-on-surface">{pagination.total}</strong> disputes
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container disabled:opacity-30 disabled:pointer-events-none transition-colors"
                >
                  <Icon name="chevron_left" size={16} />
                </button>
                <span className="px-3 py-1 font-semibold text-on-surface">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  aria-label="Next page"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container disabled:opacity-30 disabled:pointer-events-none transition-colors"
                >
                  <Icon name="chevron_right" size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Resolution Drawer / Modal */}
      {selectedDispute && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setSelectedDispute(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-outline-variant bg-surface p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                  <Icon name="gavel" size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-on-surface">Adjudicate Dispute Claim</h3>
                  <p className="text-[11px] text-secondary">
                    {selectedDispute.disputeNumber || `#DSP-${selectedDispute.id}`} · Complainant: {selectedDispute.complainantName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDispute(null)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {resolveError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs">
                {resolveError}
              </div>
            )}

            {/* Claim Summary Box */}
            <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/50 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-secondary font-medium">Issue Description:</span>
                <span className="font-bold text-on-surface capitalize">
                  {(selectedDispute.category || 'Dispute').replace(/_/g, ' ')}
                </span>
              </div>
              <p className="text-on-surface leading-relaxed italic">
                "{selectedDispute.description || 'No description provided by complainant.'}"
              </p>
              <div className="pt-2 border-t border-outline-variant/40 flex items-center justify-between text-[11px]">
                <span className="text-secondary">Original Claim Amount:</span>
                <span className="font-bold text-on-surface font-mono-data text-sm">
                  ₹{Number(selectedDispute.claimedAmount ?? selectedDispute.claimed_amount ?? 0).toFixed(2)}
                </span>
              </div>
            </div>

            {/* Adjudication Action Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setResolutionAction('approve')}
                className={`p-2.5 rounded-xl text-center border transition-all ${
                  resolutionAction === 'approve'
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold shadow-soft'
                    : 'border-outline-variant bg-surface-container-low text-secondary hover:text-on-surface'
                }`}
              >
                <Icon name="check_circle" size={18} className="mx-auto mb-1 text-emerald-600" />
                <span className="text-xs block">Cash Refund (₹)</span>
              </button>

              <button
                type="button"
                onClick={() => setResolutionAction('credit_wallet')}
                className={`p-2.5 rounded-xl text-center border transition-all ${
                  resolutionAction === 'credit_wallet'
                    ? 'border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-bold shadow-soft'
                    : 'border-outline-variant bg-surface-container-low text-secondary hover:text-on-surface'
                }`}
              >
                <Icon name="account_balance_wallet" size={18} className="mx-auto mb-1 text-indigo-600" />
                <span className="text-xs block">Wallet (₹)</span>
              </button>

              <button
                type="button"
                onClick={() => setResolutionAction('grant_coins')}
                className={`p-2.5 rounded-xl text-center border transition-all ${
                  resolutionAction === 'grant_coins'
                    ? 'border-purple-500 bg-purple-500/10 text-purple-700 dark:text-purple-300 font-bold shadow-soft'
                    : 'border-outline-variant bg-surface-container-low text-secondary hover:text-on-surface'
                }`}
                title="Issues non-monetary loyalty coins for future discounts"
              >
                <Icon name="toll" size={18} className="mx-auto mb-1 text-purple-600 dark:text-purple-400" />
                <span className="text-xs block">Coins Perk (🪙)</span>
              </button>

              <button
                type="button"
                onClick={() => setResolutionAction('reject')}
                className={`p-2.5 rounded-xl text-center border transition-all ${
                  resolutionAction === 'reject'
                    ? 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold shadow-soft'
                    : 'border-outline-variant bg-surface-container-low text-secondary hover:text-on-surface'
                }`}
              >
                <Icon name="cancel" size={18} className="mx-auto mb-1 text-rose-600" />
                <span className="text-xs block">Reject Claim</span>
              </button>
            </div>

            <form onSubmit={handleExecuteResolution} className="space-y-4 text-xs">
              {resolutionAction !== 'reject' && (
                <div>
                  <label className="block font-semibold text-secondary mb-1">
                    {resolutionAction === 'grant_coins'
                      ? 'Loyalty Coins Goodwill (🪙 Coins - Non-Monetary)'
                      : 'Refund / Settlement Amount (₹)'}
                  </label>
                  <input
                    type="number"
                    step={resolutionAction === 'grant_coins' ? '1' : '0.01'}
                    min="1"
                    required
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    placeholder={resolutionAction === 'grant_coins' ? 'e.g. 150' : '0.00'}
                    className="app-input w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-semibold focus:border-primary outline-none"
                  />
                  {resolutionAction === 'grant_coins' && (
                    <p className="text-[10px] text-slate-500 mt-1">
                      Torkk Coins are non-monetary loyalty units valid for ride discounts and delivery fee waivers. Never convertible to cash.
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block font-semibold text-secondary mb-1">
                  Resolution Notes & Audit Remarks {resolutionAction === 'reject' && <span className="text-rose-500">*</span>}
                </label>
                <textarea
                  rows={3}
                  required={resolutionAction === 'reject'}
                  placeholder={
                    resolutionAction === 'reject'
                      ? 'Specify reasons for rejecting this dispute claim (e.g. proof invalid, damage prior to pickup)...'
                      : 'Add internal resolution notes or settlement ledger reference...'
                  }
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  className="app-input w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface focus:border-primary outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/60">
                <button
                  type="button"
                  disabled={resolving}
                  onClick={() => setSelectedDispute(null)}
                  className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resolving}
                  className={`app-button px-5 py-2 text-xs font-bold rounded-xl text-white shadow-soft flex items-center gap-1.5 transition-all ${
                    resolutionAction === 'reject'
                      ? 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800'
                      : 'app-button-primary'
                  }`}
                >
                  {resolving ? (
                    <>
                      <Icon name="refresh" size={16} className="animate-spin" />
                      <span>Processing...</span>
                    </>
                  ) : (
                    <>
                      <Icon name="gavel" size={16} />
                      <span>
                        {resolutionAction === 'approve'
                          ? 'Approve & Refund'
                          : resolutionAction === 'credit_wallet'
                          ? 'Confirm Wallet Credit'
                          : resolutionAction === 'grant_coins'
                          ? 'Grant Coins Goodwill'
                          : 'Reject Dispute'}
                      </span>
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
