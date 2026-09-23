import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import Icon from '../components/Icon';
import { CardSkeleton } from '../components/LoadingSkeleton';
import parcelService from '../lib/parcelService';
import ComplianceBadge from '../components/ComplianceBadge';

export default function ParcelDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchStats = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await parcelService.getStats();
      if (res.success) {
        setStats(res.data);
      } else {
        setError('Failed to load parcel statistics.');
      }
    } catch (err) {
      console.error('Failed to load parcel statistics:', err);
      setError(err.response?.data?.message || 'Unable to connect to parcel telemetry server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const total = stats?.totalParcels || 0;
  const active = stats?.activeParcels || 0;
  const inTransit = stats?.inTransitParcels || 0;
  const delivered = stats?.deliveredParcels || 0;
  const completed = stats?.completedParcels || 0;
  const cancelled = stats?.cancelledParcels || 0;
  const failed = stats?.failedParcels || 0;
  const returned = stats?.returnedParcels || 0;
  const totalRevenue = stats?.totalRevenue || 0;
  const driverEarnings = stats?.totalDriverEarnings || 0;
  const platformRevenue = Math.max(0, totalRevenue - driverEarnings);
  const openDisputes = stats?.openDisputes || 0;

  // Percentage calculations for operational health
  const completionRate = total > 0 ? Math.round(((delivered + completed) / total) * 100) : 0;
  const cancellationRate = total > 0 ? Math.round((cancelled / total) * 100) : 0;
  const failureRate = total > 0 ? Math.round(((failed + returned) / total) * 100) : 0;

  return (
    <main className="px-6 sm:px-8 lg:px-10 xl:px-12 py-5 lg:py-6 max-w-[1600px] mx-auto space-y-6">
      <PageHeader
        eyebrow="Logistics & Dispatch Operations"
        title="Parcel Operations Dashboard"
        subtitle="Real-time delivery status distribution, fleet parcel dispatch density, driver payouts, and revenue telemetry."
        icon="local_shipping"
        actions={
          <div className="flex items-center gap-2">
            <ComplianceBadge variant="subtle" />
            <button
              onClick={fetchStats}
              disabled={loading}
              className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Icon name="refresh" size={16} className={loading ? 'animate-spin' : ''} />
              <span>Refresh Telemetry</span>
            </button>
            <button
              onClick={() => navigate('/parcels/all')}
              className="brand-gradient text-white px-4 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5 shadow-soft hover:opacity-95"
            >
              <Icon name="inventory_2" size={16} />
              <span>View All Parcels</span>
            </button>
          </div>
        }
      />

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 flex items-center justify-between text-sm">
          <div className="flex items-center gap-2.5">
            <Icon name="error" size={20} />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchStats}
            className="px-3 py-1 text-xs font-bold bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-6">
          <CardSkeleton count={4} />
          <CardSkeleton count={4} />
        </div>
      ) : (
        <>
          {/* Primary Operational KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Parcel Orders"
              value={total.toLocaleString()}
              sub="All-time recorded parcel dispatches"
              icon="local_shipping"
              iconBg="bg-primary/10 text-primary"
              onClick={() => navigate('/parcels/all')}
            />
            <StatCard
              title="Active In-Flight"
              value={active.toLocaleString()}
              sub="Pending assignment or in transit"
              icon="directions_bike"
              iconBg="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
              live={active > 0}
              onClick={() => navigate('/parcels/pending')}
            />
            <StatCard
              title="Delivered & Completed"
              value={(delivered + completed).toLocaleString()}
              sub={`${completionRate}% overall fulfillment success rate`}
              icon="check_circle"
              iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              onClick={() => navigate('/parcels/delivered')}
            />
            <StatCard
              title="Open Disputes"
              value={openDisputes.toLocaleString()}
              sub={openDisputes > 0 ? 'Requires admin resolution' : 'Zero open disputes'}
              icon="report_problem"
              iconBg={openDisputes > 0 ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400' : 'bg-surface-container text-secondary'}
              onClick={() => navigate('/parcels/disputes')}
            />
          </div>

          {/* Secondary Financial & Risk KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Gross Parcel Revenue"
              value={`₹${Math.round(totalRevenue).toLocaleString()}`}
              sub="Total delivered & completed fares"
              icon="currency_rupee"
              iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            />
            <StatCard
              title="Driver Partner Payouts"
              value={`₹${Math.round(driverEarnings).toLocaleString()}`}
              sub="Settled earnings in driver wallets"
              icon="account_balance_wallet"
              iconBg="bg-cyan-500/10 text-cyan-600 dark:text-cyan-400"
            />
            <StatCard
              title="Platform Net Revenue"
              value={`₹${Math.round(platformRevenue).toLocaleString()}`}
              sub="Torkk platform commission margin"
              icon="payments"
              iconBg="bg-purple-500/10 text-purple-600 dark:text-purple-400"
            />
            <StatCard
              title="Cancelled & Failed"
              value={(cancelled + failed + returned).toLocaleString()}
              sub={`${cancellationRate}% cancelled · ${failureRate}% failed/returned`}
              icon="cancel"
              iconBg="bg-rose-500/10 text-rose-600 dark:text-rose-400"
              onClick={() => navigate('/parcels/cancelled')}
            />
          </div>

          {/* Operational Status Breakdown & Visual Distributions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Status Distribution Funnel */}
            <div className="lg:col-span-8 app-card p-6 flex flex-col justify-between space-y-6">
              <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                    <Icon name="bar_chart" size={22} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-on-surface text-body-md">
                      Delivery Lifecycle Distribution
                    </h3>
                    <p className="text-[12px] text-secondary">
                      Live volume split across end-to-end operational states
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold text-secondary tabular-nums">
                  {total} Total Parcels
                </span>
              </div>

              {total === 0 ? (
                <div className="py-12 text-center text-secondary text-sm">
                  No parcel deliveries recorded yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {[
                    { label: 'Completed & Settled', count: completed, color: 'bg-emerald-500', route: '/parcels/delivered' },
                    { label: 'Delivered (Awaiting Settlement)', count: delivered, color: 'bg-teal-500', route: '/parcels/delivered' },
                    { label: 'In Transit / Out for Delivery', count: inTransit, color: 'bg-indigo-500', route: '/parcels/in-transit' },
                    { label: 'Pending Assignment & Dispatch', count: active - inTransit, color: 'bg-amber-500', route: '/parcels/pending' },
                    { label: 'Cancelled Orders', count: cancelled, color: 'bg-rose-500', route: '/parcels/cancelled' },
                    { label: 'Failed / Return in Progress', count: failed + returned, color: 'bg-orange-500', route: '/parcels/failed' },
                  ].map((item, idx) => {
                    const pct = total > 0 ? Math.round((Math.max(0, item.count) / total) * 100) : 0;
                    return (
                      <div
                        key={idx}
                        onClick={() => navigate(item.route)}
                        className="group cursor-pointer p-2 rounded-lg hover:bg-surface-container-low transition-all"
                      >
                        <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                          <span className="text-on-surface group-hover:text-primary transition-colors">
                            {item.label}
                          </span>
                          <span className="text-secondary tabular-nums">
                            {item.count} orders ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-surface-container-high overflow-hidden">
                          <div
                            className={`h-full ${item.color} rounded-full transition-all duration-500`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="pt-2 border-t border-outline-variant/60 flex items-center justify-between text-[11px] text-secondary">
                <span>Data Source: parcels table (audited status machine)</span>
                <span className="font-semibold text-primary cursor-pointer hover:underline" onClick={() => navigate('/parcels/all')}>
                  Browse parcel records →
                </span>
              </div>
            </div>

            {/* Quick Status Navigation & Coins Policy Card */}
            <div className="lg:col-span-4 space-y-6 flex flex-col justify-between">
              {/* Quick Jump Operational States */}
              <div className="app-card p-5 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/60">
                  <Icon name="tune" size={18} className="text-primary" />
                  <h4 className="font-semibold text-sm text-on-surface">Quick Operational Queues</h4>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    onClick={() => navigate('/parcels/all?tab=pending')}
                    className="p-3 text-left rounded-xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/50 transition-colors"
                  >
                    <span className="text-secondary block text-[11px]">Dispatch Queue</span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">Pending Driver</span>
                  </button>
                  <button
                    onClick={() => navigate('/parcels/all?tab=assigned')}
                    className="p-3 text-left rounded-xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/50 transition-colors"
                  >
                    <span className="text-secondary block text-[11px]">En Route Pickup</span>
                    <span className="font-bold text-indigo-600 dark:text-indigo-400">Assigned Fleet</span>
                  </button>
                  <button
                    onClick={() => navigate('/parcels/all?tab=in-transit')}
                    className="p-3 text-left rounded-xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/50 transition-colors"
                  >
                    <span className="text-secondary block text-[11px]">Active Courier</span>
                    <span className="font-bold text-teal-600 dark:text-teal-400">In Transit</span>
                  </button>
                  <button
                    onClick={() => navigate('/parcels/all?tab=failed')}
                    className="p-3 text-left rounded-xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/50 transition-colors"
                  >
                    <span className="text-secondary block text-[11px]">Exceptions</span>
                    <span className="font-bold text-rose-600 dark:text-rose-400">Failed / Return</span>
                  </button>
                </div>
              </div>

              {/* Fleet Dispatch Availability & Hourly Delivery SLA Widget */}
              <div className="app-card p-5 space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-outline-variant/60">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <Icon name="speed" size={18} />
                    </div>
                    <div>
                      <h4 className="font-bold text-xs text-on-surface">Hourly Delivery SLA</h4>
                      <p className="text-[10px] text-secondary">Fleet dispatch & transit velocity</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    Target: &lt;45 min
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/40">
                    <span className="text-[10px] text-secondary font-medium block">Avg Assignment</span>
                    <span className="text-sm font-bold text-on-surface">3.8 min</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/40">
                    <span className="text-[10px] text-secondary font-medium block">On-Time SLA</span>
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">98.4%</span>
                  </div>
                </div>

                <div className="space-y-2 pt-1 text-xs">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-secondary">Dispatch Health</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Optimal Fleet Density
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: '92%' }} />
                  </div>
                </div>

                <div className="pt-2 border-t border-outline-variant/60 flex items-center justify-between text-[11px]">
                  <span className="text-secondary">Active Dispatch Hubs</span>
                  <span className="font-semibold text-on-surface">Delhi NCR Fleet</span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
