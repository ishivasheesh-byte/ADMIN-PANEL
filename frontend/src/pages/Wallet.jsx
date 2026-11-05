import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'
import PageHeader from '../components/PageHeader'
import { formatDateTime } from '../lib/formatDate'
import { formatCurrency as formatCurrencyWithDecimals } from '../lib/formatCurrency'
import StatCard from '../components/StatCard'
import SearchToolbar from '../components/SearchToolbar'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'

export default function Wallet() {
  const { socket } = useSocket()
  const [transactions, setTransactions] = useState([])
  const [stats, setStats] = useState(null)
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [toast, setToast] = useState(null)

  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('')
  const [drivers, setDrivers] = useState([])
  const [driverSearch, setDriverSearch] = useState('')
  const [selectedDriver, setSelectedDriver] = useState(null)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('bank_transfer')
  const [description, setDescription] = useState('')
  const [processing, setProcessing] = useState(false)

  const [autoRechargeSettings, setAutoRechargeSettings] = useState([])
  const [autoRechargeLoading, setAutoRechargeLoading] = useState(true)
  const [showAutoRechargeModal, setShowAutoRechargeModal] = useState(false)
  const [arDriverSearch, setArDriverSearch] = useState('')
  const [arDrivers, setArDrivers] = useState([])
  const [arSelectedDriver, setArSelectedDriver] = useState(null)
  const [arThreshold, setArThreshold] = useState('100')
  const [arAmount, setArAmount] = useState('500')
  const [arSaving, setArSaving] = useState(false)
  const toastTimer = useRef(null)

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
    }
  }, [])

  const showToast = useCallback((msg, type = 'success') => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ msg, type })
    toastTimer.current = setTimeout(() => setToast(null), 3000)
  }, [])

  const fetchData = async (page = 1) => {
    setLoading(true)
    try {
      const params = { page, limit: 15 }
      if (filter !== 'all') params.type = filter
      const [statsRes, txRes] = await Promise.all([
        api.get('/driver-wallet/stats'),
        api.get('/driver-wallet', { params }),
      ])
      if (statsRes.data?.success) setStats(statsRes.data.data)
      if (txRes.data?.success) {
        setTransactions(txRes.data.data || [])
        if (txRes.data.pagination) setPagination(txRes.data.pagination)
      }
    } catch (err) {
      console.error('Failed to fetch wallet data:', err)
    } finally {
      setLoading(false)
    }
  }

  const fetchAutoRecharge = async () => {
    setAutoRechargeLoading(true)
    try {
      const res = await api.get('/driver-wallet/auto-recharge/settings')
      if (res.data?.success) setAutoRechargeSettings(res.data.data)
    } catch {} finally {
      setAutoRechargeLoading(false)
    }
  }

  useEffect(() => {
    fetchData(1)
    fetchAutoRecharge()
  }, [filter])

  useEffect(() => {
    if (!socket) return
    const refresh = (event) => {
      if (!['driver_wallets', 'drivers'].includes(event.table)) return
      fetchData(pagination.page)
      fetchAutoRecharge()
    }
    socket.on('db:change', refresh)
    return () => socket.off('db:change', refresh)
  }, [socket, pagination.page])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowModal(false)
    }
    if (showModal) {
      window.addEventListener('keydown', onKeyDown)
      return () => window.removeEventListener('keydown', onKeyDown)
    }
  }, [showModal])

  const filteredTransactions = useMemo(() => {
    if (!searchQuery) return transactions
    const q = searchQuery.toLowerCase()
    return transactions.filter(
      (t) => t.driver?.name?.toLowerCase().includes(q) || t.description?.toLowerCase().includes(q)
    )
  }, [transactions, searchQuery])

  const fmt = (n) => formatCurrencyWithDecimals(n, { maximumFractionDigits: 3 })

  const handleExport = async () => {
    try {
      const params = new URLSearchParams()
      if (filter !== 'all') params.append('type', filter)
      const res = await api.get(`/driver-wallet/export?${params.toString()}`, { responseType: 'blob' })
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      const link = document.createElement('a')
      link.href = window.URL.createObjectURL(blob)
      link.setAttribute('download', `wallet_transactions_${new Date().toISOString().slice(0, 10)}.xlsx`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(link.href)
      showToast('Export downloaded successfully')
    } catch {
      showToast('Failed to export transactions', 'error')
    }
  }

  const openModal = async (type) => {
    setModalType(type)
    setSelectedDriver(null)
    setAmount('')
    setMethod('bank_transfer')
    setDescription('')
    setDriverSearch('')
    setShowModal(true)
    try {
      const { data } = await api.get('/drivers', { params: { limit: 100 } })
      if (data.success) setDrivers(data.data)
    } catch {
      showToast('Failed to load drivers', 'error')
    }
  }

  const handleProcessTransaction = async () => {
    if (!selectedDriver || !amount) {
      showToast('Select a driver partner and specify amount', 'error')
      return
    }
    const parsedAmount = parseFloat(amount)
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      showToast('Enter a valid amount', 'error')
      return
    }
    setProcessing(true)
    try {
      const endpoint =
        modalType === 'topup' || modalType === 'bonus'
          ? '/driver-wallet/topup'
          : modalType === 'penalty'
          ? '/driver-wallet/penalty'
          : '/driver-wallet/withdraw'

      await api.post(endpoint, {
        driverId: selectedDriver.id,
        amount: parsedAmount,
        method,
        description: description || `Admin ${modalType}`,
      })
      setShowModal(false)
      showToast(`${modalType.toUpperCase()} processed successfully`)
      fetchData(pagination.page)
    } catch (err) {
      showToast(err.response?.data?.message || 'Transaction failed', 'error')
    } finally {
      setProcessing(false)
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
        title="Driver Wallet Management"
        description="Monitor driver partner balances, process disbursements, incentives, penalties, and automated mandates."
        icon="account_balance_wallet"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Icon name="download" size={17} />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => openModal('topup')}
              className="app-button app-button-primary px-3.5 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-soft"
            >
              <Icon name="add" size={17} />
              <span>Credit Wallet</span>
            </button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          label="Total Fleet Balance"
          value={fmt(stats?.totalBalance || 0)}
          sub="Combined current balances"
          icon="account_balance_wallet"
          iconBg="bg-purple-500/10 text-purple-600 dark:text-purple-400"
          info="Cumulative balance stored in all active driver wallets across the platform."
        />
        <StatCard
          label="Total Earnings Paid"
          value={fmt(stats?.totalEarnings || 0)}
          sub="Net earnings disbursed"
          icon="trending_up"
          iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          info="Total amount credited to drivers from trip completions."
        />
        <StatCard
          label="Pending Withdrawals"
          value={fmt(stats?.pendingWithdrawals || 0)}
          sub="Cashouts waiting processing"
          icon="currency_exchange"
          iconBg="bg-amber-500/10 text-amber-600 dark:text-amber-400"
          info="Total value of withdrawal requests awaiting admin or automated bank transfer."
        />
        <StatCard
          label="Low Balance Drivers"
          value={stats?.lowBalanceCount || 0}
          sub="Drivers below minimum threshold"
          icon="warning"
          iconBg="bg-red-500/10 text-red-600 dark:text-red-400"
          info="Drivers with balances below required security deposit (e.g. < ₹100)."
        />
      </div>

      {/* Quick Actions Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Add Incentive / Bonus', type: 'bonus', icon: 'card_giftcard', tone: 'text-emerald-600' },
          { label: 'Apply Penalty', type: 'penalty', icon: 'gavel', tone: 'text-red-600' },
          { label: 'Record Cash Payout', type: 'withdrawal', icon: 'payments', tone: 'text-blue-600' },
          { label: 'Credit Top-up', type: 'topup', icon: 'add_circle', tone: 'text-purple-600' },
        ].map((btn) => (
          <button
            key={btn.type}
            type="button"
            onClick={() => openModal(btn.type)}
            className="app-card p-3 sm:p-4 flex items-center gap-3 hover:border-primary transition-all text-left group"
          >
            <div className={`w-9 h-9 rounded-xl bg-surface-container flex items-center justify-center shrink-0 ${btn.tone}`}>
              <Icon name={btn.icon} size={20} />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-bold text-on-surface truncate group-hover:text-primary transition-colors">
                {btn.label}
              </span>
              <span className="text-[10px] text-secondary">Execute manual action</span>
            </div>
          </button>
        ))}
      </div>

      {/* Search & Filter Toolbar */}
      <SearchToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        placeholder="Filter by driver name, transaction note..."
        filters={
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="app-input px-3 py-1.5 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-secondary focus:border-primary outline-none"
          >
            <option value="all">All Transaction Types</option>
            <option value="earning">Ride Earnings</option>
            <option value="topup">Top-ups</option>
            <option value="withdrawal">Withdrawals</option>
            <option value="bonus">Incentives / Bonuses</option>
            <option value="penalty">Penalties</option>
            <option value="subscription">Subscriptions</option>
          </select>
        }
      />

      {/* Transactions Table */}
      <div className="app-card overflow-hidden">
        <div className="app-table-wrap border-0 rounded-none">
          {loading ? (
            <TableSkeleton rows={8} cols={6} />
          ) : filteredTransactions.length === 0 ? (
            <EmptyState
              icon="account_balance_wallet"
              title="No wallet transactions found"
              description="No wallet records match your current filter or query."
              actionText={filter !== 'all' || searchQuery ? 'Clear Filters' : null}
              onAction={() => {
                setFilter('all')
                setSearchQuery('')
              }}
            />
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant/60 text-xs uppercase font-semibold text-secondary tracking-wider">
                  <th className="px-5 py-3.5">Driver</th>
                  <th className="px-5 py-3.5">Type</th>
                  <th className="px-5 py-3.5">Amount</th>
                  <th className="px-5 py-3.5">Balance After</th>
                  <th className="px-5 py-3.5">Description</th>
                  <th className="px-5 py-3.5 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/50 text-[13.5px]">
                {filteredTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-surface-container-low/70 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-semibold text-on-surface">{tx.driver?.name || `Driver #${tx.driverId}`}</p>
                      <p className="table-id text-secondary mt-0.5">{tx.driver?.phone || '—'}</p>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="capitalize font-semibold text-on-surface">
                        {(tx.type || 'Transaction').replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span
                        className={`font-semibold tabular-nums ${
                          tx.type === 'earning' || tx.type === 'topup' || tx.type === 'bonus'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {tx.type === 'earning' || tx.type === 'topup' || tx.type === 'bonus' ? '+' : '-'}
                        {fmt(tx.amount)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap font-mono font-semibold text-on-surface">
                      {fmt(tx.balanceAfter)}
                    </td>
                    <td className="px-5 py-3.5 text-secondary max-w-[240px] truncate">
                      {tx.description || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap text-secondary text-[11px]">
                      {tx.createdAt ? formatDateTime(new Date(tx.createdAt)) : '—'}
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
              <strong className="text-on-surface">{pagination.total?.toLocaleString('en-IN')}</strong> entries
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous page"
                disabled={pagination.page <= 1}
                onClick={() => fetchData(pagination.page - 1)}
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
                onClick={() => fetchData(pagination.page + 1)}
                className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <Icon name="chevron_right" size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Transaction Action Modal */}
      {showModal && (
        <div className="app-modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="app-modal max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div>
                <h3 className="text-base font-bold text-on-surface capitalize">
                  {modalType === 'topup'
                    ? 'Credit Wallet Top-up'
                    : modalType === 'bonus'
                    ? 'Add Incentive / Bonus'
                    : modalType === 'penalty'
                    ? 'Apply Account Penalty'
                    : 'Process Driver Withdrawal'}
                </h3>
                <p className="text-xs text-secondary">Submit direct wallet adjustment</p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-secondary mb-1">Select Driver Partner *</label>
                <input
                  type="text"
                  placeholder="Search driver by name or phone..."
                  value={driverSearch}
                  onChange={(e) => setDriverSearch(e.target.value)}
                  className="app-input w-full px-3 py-2 rounded-xl text-xs mb-2"
                />
                <div className="max-h-36 overflow-y-auto space-y-1 custom-scrollbar border border-outline-variant/60 rounded-xl p-1.5 bg-surface-container-low">
                  {drivers
                    .filter((d) =>
                      !driverSearch ||
                      d.name?.toLowerCase().includes(driverSearch.toLowerCase()) ||
                      d.phone?.includes(driverSearch)
                    )
                    .slice(0, 8)
                    .map((d) => (
                      <div
                        key={d.id}
                        onClick={() => setSelectedDriver(d)}
                        className={`p-2 rounded-lg cursor-pointer flex justify-between items-center transition-colors ${
                          selectedDriver?.id === d.id
                            ? 'bg-primary text-white font-bold'
                            : 'hover:bg-surface text-on-surface'
                        }`}
                      >
                        <div>
                          <p className="font-semibold text-xs">{d.name}</p>
                          <p className="text-[10px] opacity-75">{d.phone}</p>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-secondary mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g. 500"
                  className="app-input w-full px-3 py-2 rounded-xl text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-secondary mb-1">Reason / Note *</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Performance bonus, cancellation fee"
                  className="app-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processing || !selectedDriver || !amount}
                onClick={handleProcessTransaction}
                className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl shadow-soft disabled:opacity-40"
              >
                {processing ? 'Submitting...' : 'Confirm Transaction'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
