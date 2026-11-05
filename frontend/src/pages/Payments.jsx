import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'
import PageHeader from '../components/PageHeader'
import { formatDateTime } from '../lib/formatDate'
import { formatCurrency as formatCurrencyWithDecimals } from '../lib/formatCurrency'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import SearchToolbar from '../components/SearchToolbar'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'

const methodIcons = {
  upi: 'account_balance',
  card: 'credit_card',
  wallet: 'account_balance_wallet',
  cash: 'payments',
  bank_transfer: 'account_balance',
  platform: 'settings',
  razorpay: 'payments',
}

const methodLabels = {
  upi: 'UPI',
  card: 'Card',
  wallet: 'Wallet',
  cash: 'Cash',
  bank_transfer: 'Bank Transfer',
  platform: 'Platform',
  razorpay: 'Razorpay',
}

export default function Payments() {
  const { socket } = useSocket()
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('')
  const [payments, setPayments] = useState([])
  const [stats, setStats] = useState(null)
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [loading, setLoading] = useState(true)

  // Initiate Payout modal
  const [showPayoutModal, setShowPayoutModal] = useState(false)
  const [payoutDrivers, setPayoutDrivers] = useState([])
  const [payoutDriverSearch, setPayoutDriverSearch] = useState('')
  const [selectedPayoutDriver, setSelectedPayoutDriver] = useState(null)
  const [payoutAmount, setPayoutAmount] = useState('')
  const [payoutMethod, setPayoutMethod] = useState('bank_transfer')
  const [payoutDescription, setPayoutDescription] = useState('')
  const [payoutLoading, setPayoutLoading] = useState(false)
  const [payoutStep, setPayoutStep] = useState(1)
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)
  const abortRef = useRef(null)
  const payoutCloseTimer = useRef(null)
  const [selectedDriverBank, setSelectedDriverBank] = useState(null)
  const [bankLoading, setBankLoading] = useState(false)

  useEffect(() => {
    if (selectedPayoutDriver?.driver?.id) {
      setBankLoading(true)
      api.get(`/drivers/${selectedPayoutDriver.driver.id}`)
        .then((res) => {
          setSelectedDriverBank(res.data?.data?.bankAccount || null)
        })
        .catch(() => setSelectedDriverBank(null))
        .finally(() => setBankLoading(false))
    } else {
      setSelectedDriverBank(null)
    }
  }, [selectedPayoutDriver])

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
      if (payoutCloseTimer.current) clearTimeout(payoutCloseTimer.current)
    }
  }, [])

  const showToast = useCallback((msg, type = 'success') => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ msg, type })
    toastTimer.current = setTimeout(() => setToast(null), 3000)
  }, [])

  const fetchPayments = useCallback(
    async (page = 1) => {
      if (abortRef.current) abortRef.current.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setLoading(true)
      try {
        const params = { page, limit: 15 }
        if (statusFilter !== 'all') params.status = statusFilter === 'paid' ? 'completed' : statusFilter
        if (typeFilter) params.type = typeFilter
        const { data } = await api.get('/payments', { params, signal: controller.signal })
        if (data.success) {
          setPayments(data.data)
          setPagination(data.pagination)
        }
      } catch (err) {
        if (err.name !== 'CanceledError' && err.name !== 'AbortError') console.error('Failed to fetch payments:', err)
      } finally {
        setLoading(false)
      }
    },
    [statusFilter, typeFilter]
  )

  const fetchStats = useCallback(async () => {
    try {
      const { data } = await api.get('/payments/stats')
      if (data.success) setStats(data.data)
    } catch (err) {
      console.error('Failed to fetch stats:', err)
    }
  }, [])

  useEffect(() => {
    fetchStats()
  }, [fetchStats])

  useEffect(() => {
    fetchPayments(1)
  }, [fetchPayments])

  useEffect(() => {
    if (!socket) return
    const refresh = (event) => {
      if (!['rides', 'customer_wallets'].includes(event.table)) return
      fetchStats()
      fetchPayments(pagination.page)
    }
    socket.on('db:change', refresh)
    return () => socket.off('db:change', refresh)
  }, [socket, fetchStats, fetchPayments, pagination.page])

  const fmt = (n) => formatCurrencyWithDecimals(n, { maximumFractionDigits: 3 })

  const handleExport = async () => {
    try {
      const params = new URLSearchParams()
      if (typeFilter) params.append('type', typeFilter)
      if (statusFilter !== 'all') params.append('status', statusFilter === 'paid' ? 'completed' : statusFilter)
      const url = `/payments/export?${params.toString()}`
      const res = await api.get(url, { responseType: 'blob' })
      const blob = new Blob([res.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const blobUrl = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = blobUrl
      link.setAttribute('download', `payments_${new Date().toISOString().slice(0, 10)}.xlsx`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 100)
      showToast('Export downloaded successfully')
    } catch {
      showToast('Failed to export payments', 'error')
    }
  }

  const openPayoutModal = async () => {
    setPayoutStep(1)
    setSelectedPayoutDriver(null)
    setPayoutAmount('')
    setPayoutMethod('bank_transfer')
    setPayoutDescription('')
    setPayoutDriverSearch('')
    setShowPayoutModal(true)
    try {
      const { data } = await api.get('/driver-wallet', { params: { limit: 100 } })
      if (data.success) {
        const wallets = {}
        ;(data.data || []).forEach((tx) => {
          if (!wallets[tx.driverId]) {
            wallets[tx.driverId] = { driver: tx.driver, balance: tx.balanceAfter, lastTx: tx }
          }
        })
        setPayoutDrivers(Object.values(wallets))
      }
    } catch {}
  }

  const filteredPayoutDrivers = useMemo(() => {
    if (!payoutDriverSearch) return payoutDrivers
    const q = payoutDriverSearch.toLowerCase()
    return payoutDrivers.filter((d) => d.driver?.name?.toLowerCase().includes(q) || d.driver?.phone?.includes(q))
  }, [payoutDrivers, payoutDriverSearch])

  const handleProcessPayout = async () => {
    if (!selectedPayoutDriver || !payoutAmount) {
      showToast('Select a driver partner and specify payout amount', 'error')
      return
    }
    const amount = parseFloat(payoutAmount)
    if (isNaN(amount) || amount <= 0) {
      showToast('Enter a valid payout amount', 'error')
      return
    }
    setPayoutLoading(true)
    try {
      await api.post('/driver-wallet/withdraw', {
        driverId: selectedPayoutDriver.driver.id,
        amount,
        method: payoutMethod,
        description: payoutDescription || 'Admin driver payout',
      })
      setPayoutStep(3)
      showToast('Payout processed successfully')
      fetchStats()
      fetchPayments(pagination.page)
      payoutCloseTimer.current = setTimeout(() => {
        setShowPayoutModal(false)
        setPayoutStep(1)
      }, 2000)
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to process payout', 'error')
    } finally {
      setPayoutLoading(false)
    }
  }

  const totalPages = pagination.totalPages || 1
  const showStart = pagination.total > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0
  const showEnd = Math.min(pagination.page * pagination.limit, pagination.total)

  return (
    <main className="app-page px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {toast && (
        <div
          className={`fixed top-6 right-6 left-6 sm:left-auto max-w-[calc(100vw-3rem)] z-[60] px-5 py-3 rounded-xl shadow-lg text-xs font-bold ${
            toast.type === 'error' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Page Header */}
      <PageHeader
        title="Payments & Financials"
        description="Comprehensive ledger of ride transactions, driver payouts, subscriptions, and financial health."
        icon="payments"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Icon name="download" size={17} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={openPayoutModal}
              className="app-button app-button-primary px-3.5 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-soft"
            >
              <Icon name="send" size={17} />
              <span>Initiate Payout</span>
            </button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          label="Today's Total Volume"
          value={fmt(stats?.todayRevenue || 0)}
          sub="Gross transaction volume today"
          icon="payments"
          iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          info="Total gross turnover processed today across trips, subscriptions, and wallet recharges."
        />
        <StatCard
          label="Completed Transactions"
          value={(stats?.completedTransactions || 0).toLocaleString('en-IN')}
          sub="Successful payments today"
          icon="check_circle"
          iconBg="bg-blue-500/10 text-blue-600 dark:text-blue-400"
          info="Number of successfully finalized financial transactions today."
        />
        <StatCard
          label="Pending Withdrawals"
          value={fmt(stats?.pendingPayouts || 0)}
          sub="Requested driver cashouts"
          icon="account_balance"
          iconBg="bg-amber-500/10 text-amber-600 dark:text-amber-400"
          info="Total amount of driver wallet withdrawals waiting for bank transfer approval."
        />
        <StatCard
          label="Refunds Processed"
          value={fmt(stats?.refundsAmount || 0)}
          sub={`${stats?.refundsCount || 0} disputes resolved today`}
          icon="replay"
          iconBg="bg-purple-500/10 text-purple-600 dark:text-purple-400"
          info="Total refunded payments issued back to customers today due to cancellations or disputes."
        />
      </div>

      {/* Filter Toolbar */}
      <SearchToolbar
        placeholder=""
        filters={
          <>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="app-input px-3 py-1.5 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-secondary focus:border-primary outline-none"
            >
              <option value="all">All Payment Statuses</option>
              <option value="completed">Completed / Paid</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="app-input px-3 py-1.5 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-secondary focus:border-primary outline-none"
            >
              <option value="">All Transaction Types</option>
              <option value="ride_payment">Ride Payment</option>
              <option value="subscription">Subscription</option>
              <option value="wallet_topup">Wallet Top-up</option>
              <option value="withdrawal">Withdrawal</option>
              <option value="earning">Driver Earning</option>
            </select>
          </>
        }
      />

      {/* Payments Table */}
      <div className="app-card overflow-hidden">
        <div className="app-table-wrap border-0 rounded-none">
          {loading ? (
            <TableSkeleton rows={10} cols={7} />
          ) : payments.length === 0 ? (
            <EmptyState
              icon="payments"
              title="No payment records found"
              description="No financial transactions match the selected filter criteria."
              actionText={statusFilter !== 'all' || typeFilter ? 'Clear Filters' : null}
              onAction={() => {
                setStatusFilter('all')
                setTypeFilter('')
                fetchPayments(1)
              }}
            />
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant/60 text-xs uppercase font-semibold text-secondary tracking-wider">
                  <th className="px-5 py-3.5">Tx ID</th>
                  <th className="px-5 py-3.5">Type</th>
                  <th className="px-5 py-3.5">Amount</th>
                  <th className="px-5 py-3.5">Parties</th>
                  <th className="px-5 py-3.5">Method</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/50 text-[13.5px]">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-surface-container-low/70 transition-colors">
                    <td className="px-5 py-3.5 table-id text-on-surface whitespace-nowrap">
                      #{String(p.id).slice(-6)}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="capitalize font-semibold text-on-surface">
                        {(p.type || 'Ride Payment').replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-bold text-on-surface whitespace-nowrap tabular-nums">
                      {fmt(p.amount)}
                    </td>
                    <td className="px-5 py-3.5 text-secondary whitespace-nowrap">
                      <span>{p.customer?.name || p.driver?.name || 'Platform'}</span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-secondary">
                      <span className="inline-flex items-center gap-1.5 uppercase font-medium text-[11px]">
                        <Icon name={methodIcons[p.method] || 'payment'} size={15} />
                        {methodLabels[p.method] || p.method || 'Online'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap text-secondary text-[11px]">
                      {p.createdAt ? formatDateTime(new Date(p.createdAt)) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {!loading && pagination.total > 0 && (
          <div className="px-5 py-3.5 border-t border-outline-variant/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-secondary">
            <span>
              Showing <strong className="text-on-surface">{showStart}</strong> to{' '}
              <strong className="text-on-surface">{showEnd}</strong> of{' '}
              <strong className="text-on-surface">{pagination.total?.toLocaleString('en-IN')}</strong> transactions
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous page"
                disabled={pagination.page <= 1}
                onClick={() => fetchPayments(pagination.page - 1)}
                className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <Icon name="chevron_left" size={16} />
              </button>
              <span className="px-3 py-1 font-semibold text-on-surface">
                Page {pagination.page} of {totalPages}
              </span>
              <button
                type="button"
                aria-label="Next page"
                disabled={pagination.page >= totalPages}
                onClick={() => fetchPayments(pagination.page + 1)}
                className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <Icon name="chevron_right" size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Initiate Payout Modal */}
      {showPayoutModal && (
        <div className="app-modal-backdrop">
          <div className="app-modal max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div>
                <h3 className="text-base font-bold text-on-surface">Initiate Driver Payout</h3>
                <p className="text-xs text-secondary">Disburse funds directly to driver wallet</p>
              </div>
              <button
                type="button"
                onClick={() => setShowPayoutModal(false)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {payoutStep === 3 ? (
              <div className="py-8 text-center space-y-2">
                <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
                  <Icon name="check" size={24} />
                </div>
                <h4 className="text-base font-bold text-on-surface">Payout Successfully Processed</h4>
                <p className="text-xs text-secondary">
                  ₹{payoutAmount} transferred to {selectedPayoutDriver?.driver?.name}
                </p>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-secondary mb-1">Select Driver Partner *</label>
                  <input
                    type="text"
                    placeholder="Search by driver name or phone..."
                    value={payoutDriverSearch}
                    onChange={(e) => setPayoutDriverSearch(e.target.value)}
                    className="app-input w-full px-3 py-2 rounded-xl text-xs mb-2"
                  />
                  <div className="max-h-36 overflow-y-auto space-y-1 custom-scrollbar border border-outline-variant/60 rounded-xl p-1.5 bg-surface-container-low">
                    {filteredPayoutDrivers.slice(0, 8).map((d) => (
                      <div
                        key={d.driver?.id}
                        onClick={() => setSelectedPayoutDriver(d)}
                        className={`p-2 rounded-lg cursor-pointer flex justify-between items-center transition-colors ${
                          selectedPayoutDriver?.driver?.id === d.driver?.id
                            ? 'bg-primary text-white font-bold'
                            : 'hover:bg-surface text-on-surface'
                        }`}
                      >
                        <div>
                          <p className="font-semibold text-xs">{d.driver?.name}</p>
                          <p className="text-[10px] opacity-75">{d.driver?.phone}</p>
                        </div>
                        <span className="text-xs font-mono">Bal: {fmt(d.balance)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-secondary mb-1">Payout Amount (₹) *</label>
                  <input
                    type="number"
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value)}
                    placeholder="e.g. 1500"
                    className="app-input w-full px-3 py-2 rounded-xl text-xs font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-secondary mb-1">Transfer Method</label>
                  <select
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value)}
                    className="app-input w-full px-3 py-2 rounded-xl text-xs"
                  >
                    <option value="bank_transfer">Direct Bank Transfer (IMPS/NEFT)</option>
                    <option value="upi">UPI Transfer</option>
                    <option value="cash">Direct Cash Disbursal</option>
                  </select>
                </div>


                {payoutMethod === 'bank_transfer' && (
                  <div className="rounded-xl border border-outline-variant/70 bg-surface-container-low p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[11px] text-secondary flex items-center gap-1.5">
                        <Icon name="account_balance" size={14} className="text-primary" />
                        Driver Registered Bank Account
                      </span>
                      {selectedDriverBank?.verificationStatus && (
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          selectedDriverBank.verificationStatus === 'verified'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        }`}>
                          {selectedDriverBank.verificationStatus}
                        </span>
                      )}
                    </div>
                    {bankLoading ? (
                      <p className="text-[11px] text-secondary animate-pulse">Fetching bank records...</p>
                    ) : selectedDriverBank ? (
                      <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                        <div>
                          <span className="text-secondary text-[10px] block">Bank Name</span>
                          <span className="font-semibold text-on-surface">{selectedDriverBank.bankName || '—'}</span>
                        </div>
                        <div>
                          <span className="text-secondary text-[10px] block">A/C Number</span>
                          <span className="font-mono font-bold text-on-surface">{selectedDriverBank.accountNumberMasked || '—'}</span>
                        </div>
                        <div>
                          <span className="text-secondary text-[10px] block">IFSC Code</span>
                          <span className="font-mono font-bold text-primary">{selectedDriverBank.ifscCode || '—'}</span>
                        </div>
                        <div>
                          <span className="text-secondary text-[10px] block">Account Holder</span>
                          <span className="font-semibold text-on-surface truncate block">{selectedDriverBank.accountHolderName || selectedPayoutDriver?.driver?.name}</span>
                        </div>
                      </div>
                    ) : selectedPayoutDriver ? (
                      <div className="flex items-start gap-2 pt-1 text-amber-600 dark:text-amber-400 text-[11px]">
                        <Icon name="warning" size={14} className="shrink-0 mt-0.5" />
                        <p>No verified bank account on file for this driver. Disbursal requires registered bank details in Driver Profile.</p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-secondary italic">Select a driver above to view payout account details.</p>
                    )}
                  </div>
                )}

                {payoutMethod === 'upi' && selectedPayoutDriver && (
                  <div className="rounded-xl border border-outline-variant/70 bg-surface-container-low p-2.5 flex items-center gap-2 text-[11px]">
                    <Icon name="qr_code_2" size={16} className="text-primary shrink-0" />
                    <span className="text-secondary">UPI Disbursal to linked phone: <strong className="text-on-surface font-mono">{selectedPayoutDriver?.driver?.phone || '—'}</strong></span>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-secondary mb-1">Note / Reference</label>
                  <input
                    type="text"
                    value={payoutDescription}
                    onChange={(e) => setPayoutDescription(e.target.value)}
                    placeholder="e.g. Weekly earnings payout"
                    className="app-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/60">
                  <button
                    type="button"
                    onClick={() => setShowPayoutModal(false)}
                    className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={payoutLoading || !selectedPayoutDriver || !payoutAmount}
                    onClick={handleProcessPayout}
                    className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl shadow-soft disabled:opacity-40"
                  >
                    {payoutLoading ? 'Processing...' : 'Disburse Payout'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
