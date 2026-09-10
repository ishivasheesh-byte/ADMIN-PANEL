import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'

const methodIcons = { upi: 'account_balance', card: 'credit_card', wallet: 'account_balance_wallet', cash: 'payments', bank_transfer: 'account_balance', platform: 'settings', razorpay: 'payments' }
const methodLabels = { upi: 'UPI', card: 'Credit Card', wallet: 'Wallet', cash: 'Cash', bank_transfer: 'Bank Transfer', platform: 'Platform', razorpay: 'Razorpay' }
const statusStyle = { completed: 'bg-green-100 text-green-700', pending: 'bg-amber-100 text-amber-700', failed: 'bg-red-100 text-red-700', refunded: 'bg-red-100 text-red-700' }
const statusLabels = { completed: 'Paid', pending: 'Pending', failed: 'Failed', refunded: 'Refunded' }
const typeIcons = { ride_payment: 'hail', subscription: 'card_membership', top_up: 'add_circle', wallet_topup: 'account_balance_wallet', withdrawal: 'arrow_upward', earning: 'trending_up', bonus: 'card_giftcard', penalty: 'gavel', refund: 'replay', cashback: 'savings', driver_payout: 'send' }
const typeLabels = { ride_payment: 'Ride Payment', subscription: 'Subscription', top_up: 'Top Up', wallet_topup: 'Wallet Top-up', withdrawal: 'Withdrawal', earning: 'Driver Earning', bonus: 'Bonus', penalty: 'Penalty', refund: 'Refund', cashback: 'Cashback', driver_payout: 'Driver Payout' }
const typeStyle = { ride_payment: 'bg-blue-100 text-blue-700', subscription: 'bg-purple-100 text-purple-700', top_up: 'bg-green-100 text-green-700', wallet_topup: 'bg-cyan-100 text-cyan-700', withdrawal: 'bg-amber-100 text-amber-700', earning: 'bg-emerald-100 text-emerald-700', bonus: 'bg-pink-100 text-pink-700', penalty: 'bg-red-100 text-red-700', refund: 'bg-orange-100 text-orange-700', cashback: 'bg-teal-100 text-teal-700', driver_payout: 'bg-indigo-100 text-indigo-700' }

export default function Payments() {
  const { socket } = useSocket()
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('')
  const [payments, setPayments] = useState([])
  const [stats, setStats] = useState(null)
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [infoCard, setInfoCard] = useState(null)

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

  useEffect(() => { return () => { if (toastTimer.current) clearTimeout(toastTimer.current); if (payoutCloseTimer.current) clearTimeout(payoutCloseTimer.current) } }, [])

  const showToast = useCallback((msg, type = 'success') => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ msg, type })
    toastTimer.current = setTimeout(() => setToast(null), 3000)
  }, [])

  const fetchPayments = useCallback(async (page = 1) => {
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
    } finally { setLoading(false) }
  }, [statusFilter, typeFilter])

  const fetchStats = useCallback(async () => {
    try {
      const { data } = await api.get('/payments/stats')
      if (data.success) setStats(data.data)
    } catch (err) { console.error('Failed to fetch stats:', err) }
  }, [])

  useEffect(() => { fetchStats() }, [fetchStats])
  useEffect(() => { fetchPayments(1) }, [fetchPayments])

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

  const fmt = (n) => `₹${(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0 })}`

  const formatDateTime = (dateStr) => {
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
  }

  // ─── Export CSV ─────────────────────────────────────────────────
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
      link.setAttribute('download', `payments_export_${new Date().toISOString().slice(0, 10)}.xlsx`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 100)
      showToast('Export downloaded successfully')
    } catch (err) {
      showToast('Failed to export payments', 'error')
    }
  }

  // ─── Initiate Payout ───────────────────────────────────────────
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
        ;(data.data || []).forEach(tx => {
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
    return payoutDrivers.filter(d => d.driver?.name?.toLowerCase().includes(q) || d.driver?.phone?.includes(q))
  }, [payoutDrivers, payoutDriverSearch])

  const handleProcessPayout = async () => {
    if (!selectedPayoutDriver || !payoutAmount) {
      showToast('Select a driver and enter amount', 'error')
      return
    }
    const amount = parseFloat(payoutAmount)
    if (isNaN(amount) || amount <= 0) {
      showToast('Enter a valid amount', 'error')
      return
    }
    setPayoutLoading(true)
    try {
      await api.post('/driver-wallet/topup', {
        driverId: selectedPayoutDriver.driver.id,
        amount,
        method: payoutMethod,
        description: payoutDescription || 'Admin payout',
      })
      setPayoutStep(3)
      showToast('Payout processed successfully')
      fetchStats()
      fetchPayments(pagination.page)
      payoutCloseTimer.current = setTimeout(() => { setShowPayoutModal(false); setPayoutStep(1) }, 2000)
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to process payout', 'error')
    } finally {
      setPayoutLoading(false)
    }
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
      {toast && (
        <div className={`fixed top-6 right-6 left-6 sm:left-auto max-w-[calc(100vw-3rem)] z-[60] px-5 py-3 rounded-xl shadow-lg text-[13px] font-bold ${toast.type === 'error' ? 'bg-error text-on-error' : 'bg-green-600 text-white'}`}>
          {toast.msg}
        </div>
      )}

      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-display text-primary">Payments & Financials</h2>
          <p className="text-secondary font-body-lg">Real-time revenue monitoring and payout management.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={handleExport} className="flex items-center gap-2 bg-white border border-outline-variant px-4 py-2 rounded-xl text-on-surface font-semibold hover:shadow-sm transition-all">
            <Icon name="download" className="text-[20px]" /> Export CSV
          </button>
          <button onClick={openPayoutModal} className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2 rounded-xl font-semibold hover:shadow-sm transition-all">
            <Icon name="send" className="text-[20px]" /> Initiate Payout
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {[
          { key: 'todayRevenue', label: "Today's Revenue", value: fmt(stats?.todayRevenue || 0), icon: 'payments', info: 'Total revenue from all completed transactions today — ride payments, subscriptions, wallet top-ups, bonuses, driver earnings, refunds, and cashback. This is the complete financial activity across the platform.' },
          { key: 'completed', label: 'Completed Transactions', value: (stats?.completedTransactions || 0).toLocaleString('en-IN'), icon: 'check_circle', info: 'Total number of successfully completed transactions today across ALL types: ride payments, driver earnings, subscriptions, wallet top-ups, bonuses, withdrawals, penalties, refunds, and cashback.' },
          { key: 'pendingPayouts', label: 'Pending Withdrawals', value: fmt(stats?.pendingPayouts || 0), icon: 'trending_up', border: true, info: 'Total amount of driver withdrawals that are pending processing. These are withdrawal requests made by drivers that haven\'t been approved or disbursed yet.' },
          { key: 'refunds', label: 'Refunds Today', value: fmt(stats?.refundsAmount || 0), icon: 'replay', warning: true, info: `Total refunded amount today. ${stats?.refundsCount || 0} refund(s) processed today. Refunds are triggered when a ride is cancelled after payment or when a dispute is resolved.` },
        ].map((card, i) => (
          <div key={i} className={`glass-card p-6 rounded-xl shadow-sm cursor-pointer hover:shadow-md transition-shadow ${card.border ? 'border-l-4 border-l-primary' : ''} ${card.warning ? 'border-l-4 border-l-error' : ''}`} onClick={() => setInfoCard(infoCard === card.key ? null : card.key)}>
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-primary/10 rounded-lg text-primary">
                <Icon name={card.icon} />
              </div>
              <button onClick={e => { e.stopPropagation(); setInfoCard(infoCard === card.key ? null : card.key) }}
                className="w-5 h-5 rounded-full bg-surface-container flex items-center justify-center text-secondary hover:bg-surface-container-high transition-colors">
                <span className="text-[12px] font-bold">i</span>
              </button>
            </div>
            <h4 className="text-secondary font-label-md mb-1 uppercase tracking-wider">{card.label}</h4>
            <p className="font-display text-headline-lg text-on-background">{card.value}</p>
            {infoCard === card.key && (
              <div className="mt-3 p-3 rounded-lg bg-surface-container-low border border-outline-variant text-xs text-secondary leading-relaxed whitespace-pre-line" onClick={e => e.stopPropagation()}>
                {card.info}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Revenue Breakdown + System Health */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <div className="lg:col-span-2 glass-card p-6 rounded-xl shadow-sm">
          <h3 className="font-headline-md font-bold text-on-background mb-2">Revenue Breakdown</h3>
          <p className="text-body-sm text-secondary mb-4">Payment status breakdown for the current period.</p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <div className="p-4 bg-surface-container-low rounded-xl">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2 h-2 rounded-full bg-green-500" />
                <p className="text-label-md text-secondary uppercase">Completed</p>
              </div>
              <p className="text-headline-md font-bold">{fmt(stats?.completedRevenue || 0)}</p>
            </div>
            <div className="p-4 bg-surface-container-low rounded-xl">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2 h-2 rounded-full bg-amber-500" />
                <p className="text-label-md text-secondary uppercase">Pending</p>
              </div>
              <p className="text-headline-md font-bold">{fmt(stats?.pendingPayouts || 0)}</p>
            </div>
            <div className="p-4 bg-surface-container-low rounded-xl">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2 h-2 rounded-full bg-red-500" />
                <p className="text-label-md text-secondary uppercase">Refunded</p>
              </div>
              <p className="text-headline-md font-bold">{fmt(stats?.refundsAmount || 0)}</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-6 rounded-xl shadow-sm">
          <h3 className="font-headline-md font-bold text-on-background mb-4">System Health</h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-surface-container-low rounded-xl">
              <span className="text-body-sm text-secondary">Payment Gateway</span>
              <span className="flex items-center gap-1.5 text-body-sm text-green-600 font-semibold"><div className="w-2 h-2 bg-green-500 rounded-full" /> Online</span>
            </div>
            <div className="flex items-center justify-between p-3 bg-surface-container-low rounded-xl">
              <span className="text-body-sm text-secondary">Bank API</span>
              <span className="flex items-center gap-1.5 text-body-sm text-green-600 font-semibold"><div className="w-2 h-2 bg-green-500 rounded-full" /> Online</span>
            </div>
            <div className="flex items-center justify-between p-3 bg-surface-container-low rounded-xl">
              <span className="text-body-sm text-secondary">Disputes</span>
              <span className="flex items-center gap-1.5 text-body-sm text-amber-600 font-semibold"><div className="w-2 h-2 bg-amber-500 rounded-full" /> {stats?.pendingCount || 0} pending</span>
            </div>
          </div>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="glass-card rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-outline-variant flex flex-wrap items-center gap-4">
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}
            className="border border-outline-variant rounded-lg px-3 py-2 text-body-sm bg-white focus:ring-2 focus:ring-primary/20 outline-none">
            <option value="">All Types</option>
            <option value="ride_payment">Ride Payments</option>
            <option value="earning">Driver Earnings</option>
            <option value="subscription">Subscriptions</option>
            <option value="wallet_topup">Wallet Top-ups</option>
            <option value="top_up">Driver Top-ups</option>
            <option value="bonus">Bonuses</option>
            <option value="withdrawal">Withdrawals</option>
            <option value="penalty">Penalties</option>
            <option value="refund">Refunds</option>
            <option value="cashback">Cashback</option>
            <option value="driver_payout">Driver Payouts</option>
          </select>
          <div className="flex gap-1 bg-surface-container-low rounded-lg p-1">
            {['All', 'Paid', 'Pending', 'Refunded'].map((f) => (
              <button key={f} onClick={() => setStatusFilter(f.toLowerCase())}
                className={`px-3 py-1 rounded-md text-[12px] font-bold transition-colors ${statusFilter === f.toLowerCase() ? 'bg-primary text-on-primary' : 'text-secondary hover:bg-white'}`}>
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-12 text-center text-secondary">Loading payments...</div>
          ) : payments.length === 0 ? (
            <div className="p-12 text-center text-secondary">
              <Icon name="payments" className="text-[40px] mb-3 opacity-30" />
              <p className="font-bold">No payments found</p>
              <p className="text-body-sm mt-1">Try adjusting your filters or check back later.</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[720px]">
              <thead>
                <tr className="bg-surface-container-low/50 border-b border-outline-variant">
                  {['Transaction ID', 'Type', 'Driver', 'Amount', 'Fee', 'Net Amount', 'Method', 'Status', 'Date'].map((h) => (
                    <th key={h} className="px-6 py-3 text-label-md font-label-md text-secondary uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {payments.map((t) => (
                  <tr key={t.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-6 py-4 font-mono-data text-primary font-bold">
                      {t.ride?.rideNumber ? `#${t.ride.rideNumber}` : `#${t.id?.slice(0, 8)}`}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`${typeStyle[t.type] || 'bg-gray-100 text-gray-600'} px-3 py-1 rounded-full text-[12px] font-bold`}>{typeLabels[t.type] || t.type || 'Payment'}</span>
                    </td>
                    <td className="px-6 py-4 text-body-sm">{t.driver?.name || '—'}</td>
                    <td className="px-6 py-4 font-mono-data font-bold text-on-background">{fmt(t.amount)}</td>
                    <td className="px-6 py-4 font-mono-data text-secondary">{fmt(t.fee || 0)}</td>
                    <td className="px-6 py-4 font-mono-data font-bold">{fmt(t.netAmount || t.amount)}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <Icon name={methodIcons[t.method] || 'payments'} className="text-[18px] text-on-surface-variant" />
                        <span className="text-body-sm">{methodLabels[t.method] || t.method || '—'}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`${statusStyle[t.status] || ''} px-3 py-1 rounded-full text-[12px] font-bold`}>{statusLabels[t.status] || t.status}</span>
                    </td>
                    <td className="px-6 py-4 text-body-sm text-secondary">{formatDateTime(t.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="px-6 py-4 bg-surface-container-low border-t border-outline-variant flex flex-wrap items-center justify-between gap-2">
          <span className="text-label-md font-label-md text-secondary">
            Showing {payments.length > 0 ? `${(pagination.page - 1) * pagination.limit + 1}-${Math.min(pagination.page * pagination.limit, pagination.total)}` : '0'} of {pagination.total.toLocaleString()} transactions
          </span>
          <div className="flex items-center gap-1">
            {pagination.totalPages > 1 && (
              <button onClick={() => fetchPayments(pagination.page - 1)} disabled={pagination.page <= 1}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-secondary hover:bg-surface-container-high disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                <Icon name="chevron_left" className="text-[18px]" />
              </button>
            )}
            {Array.from({ length: Math.min(pagination.totalPages, 7) }, (_, i) => {
              let p
              if (pagination.totalPages <= 7) {
                p = i + 1
              } else if (pagination.page <= 4) {
                p = i + 1
              } else if (pagination.page >= pagination.totalPages - 3) {
                p = pagination.totalPages - 6 + i
              } else {
                p = pagination.page - 3 + i
              }
              return p
            }).map((p) => (
              <button key={p} onClick={() => fetchPayments(p)}
                className={`w-8 h-8 flex items-center justify-center rounded-lg font-label-md ${pagination.page === p ? 'bg-primary text-on-primary font-bold' : 'hover:bg-surface-container-high text-secondary'}`}>
                {p}
              </button>
            ))}
            {pagination.totalPages > 1 && (
              <button onClick={() => fetchPayments(pagination.page + 1)} disabled={pagination.page >= pagination.totalPages}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-secondary hover:bg-surface-container-high disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                <Icon name="chevron_right" className="text-[18px]" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════
          INITIATE PAYOUT MODAL
      ═══════════════════════════════════════════════════════════ */}
      {showPayoutModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50" onClick={() => !payoutLoading && setShowPayoutModal(false)}>
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[480px] max-h-[90dvh] overflow-y-auto m-0 sm:mx-4" onClick={e => e.stopPropagation()}>
            {payoutStep === 1 && (
              <>
                <div className="p-5 border-b border-outline-variant flex items-center justify-between">
                  <h3 className="font-headline-md font-bold text-on-background">Initiate Driver Payout</h3>
                  <button onClick={() => setShowPayoutModal(false)} className="text-secondary hover:text-on-surface transition-colors">
                    <Icon name="close" className="text-[20px]" />
                  </button>
                </div>
                <div className="p-5 space-y-4">
                  <div>
                    <label className="text-label-md text-secondary uppercase tracking-wider block mb-2">Select Driver</label>
                    <input
                      type="text" value={payoutDriverSearch} onChange={(e) => setPayoutDriverSearch(e.target.value)}
                      placeholder="Search by name or phone..."
                      className="w-full border border-outline-variant rounded-lg px-3 py-2 text-body-sm bg-white focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                    <div className="mt-2 max-h-48 overflow-y-auto border border-outline-variant rounded-lg divide-y divide-outline-variant">
                      {filteredPayoutDrivers.length === 0 ? (
                        <p className="p-4 text-body-sm text-secondary text-center">No drivers with wallet data found</p>
                      ) : (
                        filteredPayoutDrivers.map(d => (
                          <button key={d.driver?.id} onClick={() => { setSelectedPayoutDriver(d); setPayoutDriverSearch(d.driver?.name) }}
                            className={`w-full text-left px-4 py-3 flex items-center gap-3 text-body-sm hover:bg-surface-container-low transition-colors ${selectedPayoutDriver?.driver?.id === d.driver?.id ? 'bg-primary/5' : ''}`}>
                            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-[10px] font-bold text-primary">
                              {d.driver?.name?.split(' ').map(n => n[0]).join('').slice(0, 2)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-bold text-on-background truncate">{d.driver?.name || 'Unknown'}</p>
                              <p className="text-body-sm text-secondary">{d.driver?.phone || ''}</p>
                            </div>
                            <span className="font-mono-data font-bold text-on-background">{fmt(d.balance)}</span>
                            {selectedPayoutDriver?.driver?.id === d.driver?.id && <Icon name="check_circle" className="text-primary text-[18px]" />}
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {selectedPayoutDriver && (
                    <>
                      <div>
                        <label className="text-label-md text-secondary uppercase tracking-wider block mb-2">Payout Amount</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary font-bold">₹</span>
                          <input
                            type="number" value={payoutAmount} onChange={(e) => setPayoutAmount(e.target.value)}
                            placeholder="0"
                            min="1"
                            className="w-full border border-outline-variant rounded-lg pl-8 pr-3 py-2 text-body-sm font-mono-data bg-white focus:ring-2 focus:ring-primary/20 outline-none"
                          />
                        </div>
                        <div className="flex justify-between mt-2">
                          <span className="text-body-sm text-secondary">Current balance: {fmt(selectedPayoutDriver.balance)}</span>
                        </div>
                      </div>
                      <div>
                        <label className="text-label-md text-secondary uppercase tracking-wider block mb-2">Payment Method</label>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { value: 'bank_transfer', label: 'Bank Transfer', icon: 'account_balance' },
                            { value: 'upi', label: 'UPI', icon: 'phone_iphone' },
                            { value: 'cash', label: 'Cash', icon: 'payments' },
                            { value: 'wallet', label: 'Wallet', icon: 'account_balance_wallet' },
                          ].map(m => (
                            <button key={m.value} onClick={() => setPayoutMethod(m.value)}
                              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-body-sm font-semibold transition-all ${payoutMethod === m.value ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-on-surface hover:bg-gray-200'}`}>
                              <Icon name={m.icon} className="text-[16px]" /> {m.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <label className="text-label-md text-secondary uppercase tracking-wider block mb-2">Description (optional)</label>
                        <input
                          type="text" value={payoutDescription} onChange={(e) => setPayoutDescription(e.target.value)}
                          placeholder="e.g. Weekly bonus, incentive payout..."
                          className="w-full border border-outline-variant rounded-lg px-3 py-2 text-body-sm bg-white focus:ring-2 focus:ring-primary/20 outline-none"
                        />
                      </div>
                    </>
                  )}

                  <div className="bg-surface-container-low rounded-xl p-3 flex items-start gap-2">
                    <Icon name="info" className="text-primary text-[16px] mt-0.5" />
                    <p className="text-body-sm text-secondary">This will credit the selected amount to the driver's wallet balance and record it as a payout transaction.</p>
                  </div>
                </div>
                <div className="p-5 border-t border-outline-variant flex justify-end gap-3">
                  <button onClick={() => setShowPayoutModal(false)} className="px-4 py-2 rounded-xl text-body-sm font-semibold text-secondary hover:bg-surface-container-low transition-colors">Cancel</button>
                  <button onClick={() => {
                    if (!selectedPayoutDriver || !payoutAmount) { showToast('Select driver and enter amount', 'error'); return }
                    setPayoutStep(2)
                  }} disabled={!selectedPayoutDriver || !payoutAmount}
                    className="px-6 py-2 rounded-xl text-body-sm font-semibold bg-primary text-on-primary hover:shadow-sm disabled:opacity-40 disabled:cursor-not-allowed transition-all">
                    Review Payout
                  </button>
                </div>
              </>
            )}

            {payoutStep === 2 && (
              <>
                <div className="p-5 border-b border-outline-variant flex items-center justify-between">
                  <h3 className="font-headline-md font-bold text-on-background">Confirm Payout</h3>
                  <button onClick={() => setPayoutStep(1)} className="text-secondary hover:text-on-surface transition-colors">
                    <Icon name="arrow_back" className="text-[20px]" />
                  </button>
                </div>
                <div className="p-5 space-y-4">
                  <div className="bg-surface-container-low rounded-xl p-4 space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-body-sm text-secondary">Driver</span>
                      <span className="text-body-sm font-bold text-on-background">{selectedPayoutDriver?.driver?.name}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-body-sm text-secondary">Phone</span>
                      <span className="text-body-sm font-bold text-on-background">{selectedPayoutDriver?.driver?.phone}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-body-sm text-secondary">Current Balance</span>
                      <span className="font-mono-data font-bold text-on-background">{fmt(selectedPayoutDriver?.balance)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-body-sm text-secondary">Method</span>
                      <span className="text-body-sm font-bold text-on-background capitalize">{payoutMethod.replace('_', ' ')}</span>
                    </div>
                    {payoutDescription && (
                      <div className="flex justify-between items-center">
                        <span className="text-body-sm text-secondary">Description</span>
                        <span className="text-body-sm font-bold text-on-background">{payoutDescription}</span>
                      </div>
                    )}
                    <div className="border-t border-outline-variant pt-3 flex justify-between items-center">
                      <span className="text-body-sm font-bold text-on-background">Payout Amount</span>
                      <span className="font-display text-headline-md text-primary">{fmt(parseFloat(payoutAmount))}</span>
                    </div>
                  </div>
                </div>
                <div className="p-5 border-t border-outline-variant flex justify-end gap-3">
                  <button onClick={() => setPayoutStep(1)} className="px-4 py-2 rounded-xl text-body-sm font-semibold text-secondary hover:bg-surface-container-low transition-colors">Back</button>
                  <button onClick={handleProcessPayout} disabled={payoutLoading}
                    className="px-6 py-2 rounded-xl text-body-sm font-semibold bg-primary text-on-primary hover:shadow-sm disabled:opacity-40 transition-all flex items-center gap-2">
                    {payoutLoading ? (
                      <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Processing...</>
                    ) : (
                      <><Icon name="check_circle" className="text-[14px]" /> Confirm Payout</>
                    )}
                  </button>
                </div>
              </>
            )}

            {payoutStep === 3 && (
              <div className="p-12 text-center">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Icon name="check_circle" className="text-primary text-[32px]" />
                </div>
                <p className="font-headline-md font-bold text-on-background">Payout Processed!</p>
                <p className="text-body-sm text-secondary mt-1">{fmt(parseFloat(payoutAmount))} credited to {selectedPayoutDriver?.driver?.name}'s wallet</p>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
