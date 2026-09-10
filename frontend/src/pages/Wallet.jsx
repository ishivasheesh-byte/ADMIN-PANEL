import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../components/Icon'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'

const TX_TYPE_STYLE = {
  earning: 'bg-green-100 text-green-700', topup: 'bg-blue-100 text-blue-700',
  withdrawal: 'bg-amber-100 text-amber-700', subscription: 'bg-purple-100 text-purple-700',
  penalty: 'bg-red-100 text-red-700', bonus: 'bg-emerald-100 text-emerald-700',
  refund: 'bg-cyan-100 text-cyan-700', cashback: 'bg-pink-100 text-pink-700',
}
const TX_TYPE_LABEL = {
  earning: 'Ride Earnings', topup: 'Wallet Top-up', withdrawal: 'Withdrawal',
  subscription: 'Subscription', penalty: 'Penalty', bonus: 'Bonus', refund: 'Refund', cashback: 'Cashback',
}
const STATUS_STYLE = {
  completed: 'bg-green-100 text-green-700', pending: 'bg-amber-100 text-amber-700', failed: 'bg-red-100 text-red-700',
}

export default function Wallet() {
  const { socket } = useSocket()
  const navigate = useNavigate()
  const [transactions, setTransactions] = useState([])
  const [stats, setStats] = useState(null)
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [toast, setToast] = useState(null)

  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('')
  const [modalStep, setModalStep] = useState(1)
  const [drivers, setDrivers] = useState([])
  const [driverSearch, setDriverSearch] = useState('')
  const [selectedDriver, setSelectedDriver] = useState(null)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('bank_transfer')
  const [description, setDescription] = useState('')
  const [processing, setProcessing] = useState(false)

  const [autoRechargeSettings, setAutoRechargeSettings] = useState([])
  const [infoCard, setInfoCard] = useState(null)
  const [autoRechargeLoading, setAutoRechargeLoading] = useState(true)
  const [showAutoRechargeModal, setShowAutoRechargeModal] = useState(false)
  const [arDriverSearch, setArDriverSearch] = useState('')
  const [arDrivers, setArDrivers] = useState([])
  const [arSelectedDriver, setArSelectedDriver] = useState(null)
  const [arThreshold, setArThreshold] = useState('100')
  const [arAmount, setArAmount] = useState('500')
  const [arSaving, setArSaving] = useState(false)
  const toastTimer = useRef(null)

  useEffect(() => { return () => { if (toastTimer.current) clearTimeout(toastTimer.current) } }, [])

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

  const filteredTransactions = useMemo(() => {
    if (!searchQuery) return transactions
    const q = searchQuery.toLowerCase()
    return transactions.filter(t => t.driver?.name?.toLowerCase().includes(q) || t.description?.toLowerCase().includes(q))
  }, [transactions, searchQuery])

  const balanceBreakdown = useMemo(() => {
    if (stats?.breakdown) return stats.breakdown
    return { earnings: 0, bonuses: 0, cashback: 0, penalties: 0, subscriptions: 0, withdrawals: 0, topups: 0 }
  }, [stats])

  const fmt = (n) => `₹${(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0 })}`

  const formatDate = (d) => {
    const dt = new Date(d)
    const now = new Date()
    const diffMs = now - dt
    if (diffMs < 60000) return 'just now'
    if (diffMs < 3600000) return `${Math.floor(diffMs / 60000)}m ago`
    if (diffMs < 86400000) return `${Math.floor(diffMs / 3600000)}h ago`
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }

  const handleExport = async () => {
    try {
      const params = new URLSearchParams()
      if (filter !== 'all') params.append('type', filter)
      const res = await api.get(`/driver-wallet/export?${params.toString()}`, { responseType: 'blob' })
      const blob = new Blob([res.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const link = document.createElement('a')
      link.href = window.URL.createObjectURL(blob)
      link.setAttribute('download', `wallet_transactions_${new Date().toISOString().slice(0, 10)}.xlsx`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(link.href)
      showToast('Export downloaded successfully')
    } catch (err) {
      showToast('Failed to export transactions', 'error')
    }
  }

  const openModal = async (type) => {
    setModalType(type)
    setModalStep(1)
    setSelectedDriver(null)
    setAmount('')
    setMethod('bank_transfer')
    setDescription('')
    setDriverSearch('')
    setShowModal(true)
    try {
      const { data } = await api.get('/drivers', { params: { limit: 100 } })
      if (data.success) setDrivers(data.data)
    } catch { showToast('Failed to load drivers', 'error') }
  }

  const filteredDrivers = useMemo(() => {
    if (!driverSearch) return drivers
    const q = driverSearch.toLowerCase()
    return drivers.filter(d => d.name?.toLowerCase().includes(q) || d.phone?.includes(q))
  }, [drivers, driverSearch])

  const handleProcess = async () => {
    if (!selectedDriver || !amount) { showToast('Select a driver and enter amount', 'error'); return }
    const amt = parseFloat(amount)
    if (isNaN(amt) || amt <= 0) { showToast('Enter a valid amount', 'error'); return }

    setProcessing(true)
    try {
      if (modalType === 'withdraw') {
        await api.post('/driver-wallet/withdraw', { driverId: selectedDriver.id, amount: amt })
      } else {
        const txType = modalType === 'bonus' ? 'bonus' : 'topup'
        await api.post('/driver-wallet/topup', {
          driverId: selectedDriver.id, amount: amt, method,
          description: description || (modalType === 'bonus' ? 'Admin bonus payout' : 'Admin wallet top-up'),
          type: txType,
        })
      }
      setModalStep(3)
      showToast(`${modalType === 'withdraw' ? 'Withdrawal' : modalType === 'bonus' ? 'Bonus' : 'Top-up'} processed successfully`)
      fetchData(pagination.page)
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to process', 'error')
      setModalStep(2)
    } finally {
      setProcessing(false)
    }
  }

  const modalTitles = { topup: 'Add Money to Wallet', withdraw: 'Process Withdrawal', bonus: 'Send Bonus' }
  const isWithdrawal = modalType === 'withdraw'

  const fetchAutoRecharge = async () => {
    setAutoRechargeLoading(true)
    try {
      const { data } = await api.get('/auto-recharge/enabled')
      if (data.success) setAutoRechargeSettings(data.data || [])
    } catch { setAutoRechargeSettings([]) } finally { setAutoRechargeLoading(false) }
  }

  useEffect(() => { fetchData(1) }, [filter])
  useEffect(() => { fetchAutoRecharge() }, [])

  useEffect(() => {
    if (!socket) return
    const refresh = (event) => {
      if (!['driver_wallets', 'rides'].includes(event.table)) return
      fetchData(pagination.page)
    }
    socket.on('db:change', refresh)
    return () => socket.off('db:change', refresh)
  }, [socket, pagination.page, filter])

  const toggleAutoRecharge = async (driverId, currentEnabled) => {
    try {
      await api.put(`/auto-recharge/${driverId}`, { isEnabled: !currentEnabled })
      showToast(`Auto-recharge ${currentEnabled ? 'disabled' : 'enabled'}`)
      fetchAutoRecharge()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update', 'error')
    }
  }

  const openAutoRechargeModal = async () => {
    setArDriverSearch('')
    setArThreshold('100')
    setArAmount('500')
    setArSelectedDriver(null)
    setShowAutoRechargeModal(true)
    try {
      const { data } = await api.get('/drivers', { params: { limit: 100 } })
      if (data.success) setArDrivers(data.data || [])
    } catch { showToast('Failed to load drivers', 'error') }
  }

  const filteredArDrivers = useMemo(() => {
    if (!arDriverSearch) return arDrivers
    const q = arDriverSearch.toLowerCase()
    return arDrivers.filter(d => d.name?.toLowerCase().includes(q) || d.phone?.includes(q))
  }, [arDrivers, arDriverSearch])

  const saveAutoRecharge = async () => {
    if (!arSelectedDriver) { showToast('Select a driver', 'error'); return }
    const thr = parseFloat(arThreshold)
    const amt = parseFloat(arAmount)
    if (isNaN(thr) || thr < 0) { showToast('Enter valid threshold', 'error'); return }
    if (isNaN(amt) || amt <= 0) { showToast('Enter valid amount', 'error'); return }
    setArSaving(true)
    try {
      await api.put(`/auto-recharge/${arSelectedDriver.id}`, {
        isEnabled: true, threshold: thr, rechargeAmount: amt,
      })
      showToast('Auto-recharge configured')
      setShowAutoRechargeModal(false)
      fetchAutoRecharge()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save', 'error')
    } finally { setArSaving(false) }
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
          <h2 className="font-display text-display text-primary">Driver Wallet</h2>
          <p className="text-secondary font-body-lg">Earnings ledger and balance management for all drivers.</p>
        </div>
        <button onClick={handleExport} className="flex items-center gap-2 bg-white border border-outline-variant px-4 py-2 rounded-xl text-on-surface font-semibold hover:shadow-sm transition-all active:scale-[0.98]">
          <Icon name="download" className="text-[20px]" /> Export
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {[
          { key: 'totalBalance', label: 'Total Balance', value: fmt(stats?.totalBalance), icon: 'account_balance_wallet', info: 'Total combined wallet balance across all drivers on the platform. This includes earnings, top-ups, bonuses, and cashback minus withdrawals, penalties, and subscriptions. This is the total amount the platform owes to drivers.' },
          { key: 'payoutsToday', label: "Today's Earnings", value: fmt(stats?.payoutsToday), icon: 'trending_up', border: true, info: 'Total ride earnings credited to driver wallets today. This is the sum of all earning transactions from completed rides. Drivers can withdraw or use this balance for subscriptions. Resets daily at midnight IST.' },
          { key: 'withdrawalsToday', label: 'Withdrawals Today', value: fmt(stats?.withdrawalsToday), icon: 'account_balance', info: `${stats?.pendingWithdrawals || 0} withdrawals currently pending processing. This shows the total amount withdrawn by drivers today via bank transfer or UPI. Pending withdrawals are queued for processing.` },
          { key: 'pendingCredits', label: 'Pending Credits', value: fmt(stats?.pendingCredits || 0), icon: 'schedule', info: 'Amount awaiting settlement or processing. Includes ride earnings not yet finalized, auto-recharge top-ups pending Razorpay confirmation, and any admin-initiated credits still in queue. These amounts will be credited once confirmed.' },
        ].map((card, i) => (
          <div key={i} className={`glass-card p-6 rounded-xl shadow-sm cursor-pointer hover:shadow-md transition-shadow ${card.border ? 'border-l-4 border-l-primary' : ''}`} onClick={() => setInfoCard(infoCard === card.key ? null : card.key)}>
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

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { icon: 'add_circle', label: 'Add Money', desc: 'Top up driver wallet', color: 'bg-primary text-on-primary', action: () => openModal('topup') },
          { icon: 'account_balance', label: 'Withdraw', desc: 'Process withdrawal', color: 'bg-white border border-outline-variant text-on-surface', action: () => openModal('withdraw') },
          { icon: 'card_membership', label: 'Recharge Plan', desc: 'Manage subscriptions', color: 'bg-white border border-outline-variant text-on-surface', action: () => navigate('/subscriptions') },
          { icon: 'card_giftcard', label: 'Send Bonus', desc: 'Reward drivers', color: 'bg-white border border-outline-variant text-on-surface', action: () => openModal('bonus') },
        ].map((a, i) => (
          <button key={i} onClick={a.action} className={`${a.color} rounded-xl p-4 flex items-center gap-3 hover:shadow-sm transition-all font-semibold active:scale-[0.98]`}>
            <Icon name={a.icon} className="text-[24px]" />
            <div className="text-left">
              <p className="text-body-sm font-bold">{a.label}</p>
              <p className="text-secondary text-body-sm">{a.desc}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Wallet Breakdown + Auto Recharge */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <div className="lg:col-span-2 glass-card p-6 rounded-xl shadow-sm">
          <h3 className="font-headline-md font-bold text-on-background mb-2">Earnings Breakdown</h3>
          <p className="text-body-sm text-secondary mb-4">Detailed breakdown of all driver wallet transactions.</p>
          <div className="space-y-3">
            {[
              { label: 'Ride Earnings', value: balanceBreakdown.earnings, color: 'bg-green-500' },
              { label: 'Top-ups', value: balanceBreakdown.topups, color: 'bg-blue-500' },
              { label: 'Bonuses', value: balanceBreakdown.bonuses, color: 'bg-emerald-500' },
              { label: 'Cashback', value: balanceBreakdown.cashback, color: 'bg-pink-500' },
              { label: 'Penalties', value: -balanceBreakdown.penalties, color: 'bg-red-500' },
              { label: 'Subscriptions', value: -balanceBreakdown.subscriptions, color: 'bg-purple-500' },
              { label: 'Withdrawals', value: -balanceBreakdown.withdrawals, color: 'bg-amber-500' },
            ].map((item, i) => (
              <div key={i} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className={`w-2.5 h-2.5 rounded-full ${item.color}`} />
                  <span className="text-body-sm text-on-surface-variant">{item.label}</span>
                </div>
                <span className={`font-mono-data font-bold ${item.value >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {item.value >= 0 ? '+' : ''}{fmt(item.value)}
                </span>
              </div>
            ))}
            <div className="border-t border-outline-variant pt-3 flex justify-between">
              <span className="text-body-sm font-bold text-on-background">Net Balance</span>
              <span className="font-mono-data font-bold text-on-background">{fmt(stats?.totalBalance)}</span>
            </div>
          </div>
        </div>
        <div className="glass-card p-6 rounded-xl shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-headline-md font-bold text-on-background">Auto Recharge</h3>
            <button onClick={openAutoRechargeModal} className="text-[12px] font-bold text-primary hover:underline">+ Add</button>
          </div>
          <div className="bg-surface-container-low rounded-xl p-3 text-body-sm text-secondary mb-4">
            <Icon name="info" className="text-[14px] inline mr-1" />
            Auto-debits driver's bank/UPI when balance falls below threshold. Driver must authorize mandate first.
          </div>
          {autoRechargeLoading ? (
            <p className="text-body-sm text-secondary text-center py-4">Loading...</p>
          ) : autoRechargeSettings.length === 0 ? (
            <div className="text-center py-6">
              <Icon name="sync_disabled" className="text-[32px] text-outline-variant mb-2" />
              <p className="text-body-sm text-secondary">No auto-recharge configured</p>
              <button onClick={openAutoRechargeModal} className="mt-2 text-[12px] font-bold text-primary hover:underline">Set up for a driver</button>
            </div>
          ) : (
            <div className="space-y-2 max-h-[240px] overflow-y-auto">
              {autoRechargeSettings.map((s) => {
                const mandateColor = { active: 'text-green-600', pending: 'text-amber-600', failed: 'text-red-600', inactive: 'text-secondary' }
                const mandateLabel = { active: 'Mandate Active', pending: 'Mandate Pending', failed: 'Mandate Failed', inactive: 'No Mandate' }
                return (
                  <div key={s.id} className="flex items-center justify-between bg-surface-container-low rounded-lg p-3">
                    <div className="min-w-0">
                      <p className="text-body-sm font-bold text-on-surface truncate">{s.driver?.name || s.driverId}</p>
                      <p className="text-[11px] text-secondary">
                        Threshold: {fmt(s.threshold)} | Top-up: {fmt(s.rechargeAmount)}
                      </p>
                      <p className={`text-[11px] font-bold ${mandateColor[s.mandateStatus] || mandateColor.inactive}`}>
                        {mandateLabel[s.mandateStatus] || mandateLabel.inactive}
                      </p>
                      {s.lastRechargedAt && (
                        <p className="text-[11px] text-secondary">Last: {new Date(s.lastRechargedAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                      )}
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-2" title={s.mandateStatus !== 'active' ? 'Driver must authorize mandate first' : ''}>
                      <input type="checkbox" className="sr-only peer" checked={s.isEnabled} disabled={s.mandateStatus !== 'active'} onChange={() => toggleAutoRecharge(s.driverId, s.isEnabled)} />
                      <div className="w-9 h-5 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary peer-disabled:opacity-40"></div>
                    </label>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Transaction History */}
      <div className="glass-card rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-outline-variant flex flex-wrap items-center gap-4">
          <h3 className="font-headline-md font-bold text-on-background">Recent Wallet Activity</h3>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <input
              type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search driver, description..."
              className="border border-outline-variant rounded-lg px-3 py-2 text-body-sm bg-white focus:ring-2 focus:ring-primary/20 outline-none w-full sm:w-48"
            />
            <div className="flex flex-wrap gap-1 bg-surface-container-low rounded-lg p-1">
              {[
                { value: 'all', label: 'All' },
                { value: 'earning', label: 'Earnings' },
                { value: 'topup', label: 'Top-ups' },
                { value: 'bonus', label: 'Bonuses' },
                { value: 'withdrawal', label: 'Withdrawals' },
                { value: 'subscription', label: 'Subscriptions' },
                { value: 'penalty', label: 'Penalties' },
                { value: 'refund', label: 'Refunds' },
                { value: 'cashback', label: 'Cashback' },
              ].map(f => (
                <button key={f.value} onClick={() => { setFilter(f.value); setSearchQuery('') }}
                  className={`px-3 py-1 rounded-md text-[12px] font-bold transition-colors ${filter === f.value ? 'bg-primary text-on-primary' : 'text-secondary hover:bg-white'}`}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-12 text-center text-secondary">Loading transactions...</div>
          ) : filteredTransactions.length === 0 ? (
            <div className="p-12 text-center text-secondary">
              <Icon name="receipt_long" className="text-[40px] mb-3 opacity-30" />
              <p className="font-bold">No transactions found</p>
              <p className="text-body-sm mt-1">Try adjusting your filters.</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[720px]">
              <thead>
                <tr className="bg-surface-container-low/50 border-b border-outline-variant">
                  {['Driver', 'Type', 'Amount', 'Balance After', 'Method', 'Status', 'Date'].map(h => (
                    <th key={h} className="px-6 py-3 text-label-md font-label-md text-secondary uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filteredTransactions.map(t => (
                  <tr key={t.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                          {(t.driver?.name?.split(' ') || []).map(n => n[0]).join('').slice(0, 2) || 'D'}
                        </div>
                        <div>
                          <p className="font-mono-data font-bold text-primary">{t.driver?.name || 'Unknown'}</p>
                          <p className="text-body-sm text-secondary">{t.driver?.city || ''}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`${TX_TYPE_STYLE[t.type] || 'bg-gray-100 text-gray-600'} px-3 py-1 rounded-full text-[12px] font-bold`}>
                        {TX_TYPE_LABEL[t.type] || t.type}
                      </span>
                    </td>
                    <td className={`px-6 py-4 font-mono-data font-bold ${(t.type === 'earning' || t.type === 'topup' || t.type === 'bonus' || t.type === 'refund' || t.type === 'cashback') ? 'text-green-600' : 'text-red-600'}`}>
                      {(t.type === 'earning' || t.type === 'topup' || t.type === 'bonus' || t.type === 'refund' || t.type === 'cashback') ? '+' : '-'}{fmt(t.amount)}
                    </td>
                    <td className="px-6 py-4 font-mono-data font-bold text-on-background">{fmt(t.balanceAfter)}</td>
                    <td className="px-6 py-4 text-body-sm text-secondary capitalize">{t.method || '—'}</td>
                    <td className="px-6 py-4">
                      <span className={`${STATUS_STYLE[t.status] || 'bg-gray-100 text-gray-600'} px-3 py-1 rounded-full text-[12px] font-bold`}>
                        {t.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-body-sm text-secondary">{formatDate(t.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="px-6 py-4 bg-surface-container-low border-t border-outline-variant flex flex-wrap items-center justify-between gap-2">
          <span className="text-label-md font-label-md text-secondary">
            Showing {filteredTransactions.length > 0 ? `${(pagination.page - 1) * pagination.limit + 1}-${Math.min(pagination.page * pagination.limit, pagination.total)}` : '0'} of {pagination.total.toLocaleString()} transactions
          </span>
          <div className="flex items-center gap-1">
            {pagination.totalPages > 1 && (
              <button onClick={() => fetchData(pagination.page - 1)} disabled={pagination.page <= 1}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-secondary hover:bg-surface-container-high disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                <Icon name="chevron_left" className="text-[18px]" />
              </button>
            )}
            {Array.from({ length: Math.min(pagination.totalPages, 7) }, (_, i) => {
              let p
              if (pagination.totalPages <= 7) p = i + 1
              else if (pagination.page <= 4) p = i + 1
              else if (pagination.page >= pagination.totalPages - 3) p = pagination.totalPages - 6 + i
              else p = pagination.page - 3 + i
              return p
            }).map(p => (
              <button key={p} onClick={() => fetchData(p)}
                className={`w-8 h-8 flex items-center justify-center rounded-lg font-label-md ${pagination.page === p ? 'bg-primary text-on-primary font-bold' : 'hover:bg-surface-container-high text-secondary'}`}>
                {p}
              </button>
            ))}
            {pagination.totalPages > 1 && (
              <button onClick={() => fetchData(pagination.page + 1)} disabled={pagination.page >= pagination.totalPages}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-secondary hover:bg-surface-container-high disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                <Icon name="chevron_right" className="text-[18px]" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════
          WALLET ACTION MODAL
      ═══════════════════════════════════════════════════════════ */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50" onClick={() => !processing && setShowModal(false)}>
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[480px] max-h-[90dvh] overflow-y-auto m-0 sm:mx-4" onClick={e => e.stopPropagation()}>
            {modalStep === 1 && (
              <>
                <div className="p-5 border-b border-outline-variant flex items-center justify-between">
                  <h3 className="font-headline-md font-bold text-on-background">{modalTitles[modalType]}</h3>
                  <button onClick={() => setShowModal(false)} className="text-secondary hover:text-on-surface transition-colors">
                    <Icon name="close" className="text-[20px]" />
                  </button>
                </div>
                <div className="p-5 space-y-4">
                  <div>
                    <label className="text-label-md text-secondary uppercase tracking-wider block mb-2">Select Driver</label>
                    <input
                      type="text" value={driverSearch} onChange={(e) => setDriverSearch(e.target.value)}
                      placeholder="Search by name or phone..."
                      className="w-full border border-outline-variant rounded-lg px-3 py-2 text-body-sm bg-white focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                    <div className="mt-2 max-h-48 overflow-y-auto border border-outline-variant rounded-lg divide-y divide-outline-variant">
                      {filteredDrivers.length === 0 ? (
                        <p className="p-4 text-body-sm text-secondary text-center">No drivers found</p>
                      ) : (
                        filteredDrivers.map(d => (
                          <button key={d.id} onClick={() => { setSelectedDriver(d); setDriverSearch(d.name) }}
                            className={`w-full text-left px-4 py-3 flex items-center gap-3 text-body-sm hover:bg-surface-container-low transition-colors ${selectedDriver?.id === d.id ? 'bg-primary/5' : ''}`}>
                            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-[10px] font-bold text-primary">
                              {(d.name?.split(' ') || []).map(n => n[0]).join('').slice(0, 2) || 'D'}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-bold text-on-background truncate">{d.name}</p>
                              <p className="text-body-sm text-secondary">{d.phone || ''}</p>
                            </div>
                            {selectedDriver?.id === d.id && <Icon name="check_circle" className="text-primary text-[18px]" />}
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {selectedDriver && (
                    <>
                      <div>
                        <label className="text-label-md text-secondary uppercase tracking-wider block mb-2">
                          {isWithdrawal ? 'Withdrawal Amount' : 'Amount'}
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary font-bold">₹</span>
                          <input
                            type="number" value={amount} onChange={(e) => setAmount(e.target.value)}
                            placeholder="0" min="1"
                            className="w-full border border-outline-variant rounded-lg pl-8 pr-3 py-2 text-body-sm font-mono-data bg-white focus:ring-2 focus:ring-primary/20 outline-none"
                          />
                        </div>
                      </div>

                      {!isWithdrawal && (
                        <div>
                          <label className="text-label-md text-secondary uppercase tracking-wider block mb-2">Payment Method</label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {[
                              { value: 'bank_transfer', label: 'Bank', icon: 'account_balance' },
                              { value: 'upi', label: 'UPI', icon: 'phone_iphone' },
                              { value: 'cash', label: 'Cash', icon: 'payments' },
                              { value: 'wallet', label: 'Wallet', icon: 'account_balance_wallet' },
                            ].map(m => (
                              <button key={m.value} onClick={() => setMethod(m.value)}
                                className={`flex flex-col items-center gap-1 p-2 rounded-lg text-[11px] font-bold transition-all ${method === m.value ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-secondary hover:bg-gray-200'}`}>
                                <Icon name={m.icon} className="text-[16px]" /> {m.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="text-label-md text-secondary uppercase tracking-wider block mb-2">Description (optional)</label>
                        <input
                          type="text" value={description} onChange={(e) => setDescription(e.target.value)}
                          placeholder={modalType === 'bonus' ? 'e.g. Performance bonus...' : modalType === 'withdraw' ? 'e.g. Cash withdrawal...' : 'e.g. Wallet top-up...'}
                          className="w-full border border-outline-variant rounded-lg px-3 py-2 text-body-sm bg-white focus:ring-2 focus:ring-primary/20 outline-none"
                        />
                      </div>
                    </>
                  )}

                  <div className="bg-surface-container-low rounded-xl p-3 flex items-start gap-2">
                    <Icon name="info" className="text-primary text-[16px] mt-0.5" />
                    <p className="text-body-sm text-secondary">
                      {isWithdrawal
                        ? 'This will deduct the amount from the driver\'s wallet balance and record a withdrawal.'
                        : 'This will credit the amount to the driver\'s wallet balance.'}
                    </p>
                  </div>
                </div>
                <div className="p-5 border-t border-outline-variant flex justify-end gap-3">
                  <button onClick={() => setShowModal(false)} className="px-4 py-2 rounded-xl text-body-sm font-semibold text-secondary hover:bg-surface-container-low transition-colors">Cancel</button>
                  <button onClick={() => {
                    if (!selectedDriver || !amount) { showToast('Select driver and enter amount', 'error'); return }
                    setModalStep(2)
                  }} disabled={!selectedDriver || !amount}
                    className="px-6 py-2 rounded-xl text-body-sm font-semibold bg-primary text-on-primary hover:shadow-sm disabled:opacity-40 disabled:cursor-not-allowed transition-all">
                    Review
                  </button>
                </div>
              </>
            )}

            {modalStep === 2 && (
              <>
                <div className="p-5 border-b border-outline-variant flex items-center justify-between">
                  <h3 className="font-headline-md font-bold text-on-background">Confirm {modalType === 'withdraw' ? 'Withdrawal' : modalType === 'bonus' ? 'Bonus' : 'Top-up'}</h3>
                  <button onClick={() => !processing && setModalStep(1)} className="text-secondary hover:text-on-surface transition-colors">
                    <Icon name="arrow_back" className="text-[20px]" />
                  </button>
                </div>
                <div className="p-5 space-y-4">
                  <div className="bg-surface-container-low rounded-xl p-4 space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-body-sm text-secondary">Driver</span>
                      <span className="text-body-sm font-bold text-on-background">{selectedDriver?.name}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-body-sm text-secondary">Phone</span>
                      <span className="text-body-sm font-bold text-on-background">{selectedDriver?.phone}</span>
                    </div>
                    {!isWithdrawal && (
                      <div className="flex justify-between items-center">
                        <span className="text-body-sm text-secondary">Method</span>
                        <span className="text-body-sm font-bold text-on-background capitalize">{method.replace('_', ' ')}</span>
                      </div>
                    )}
                    {description && (
                      <div className="flex justify-between items-center">
                        <span className="text-body-sm text-secondary">Description</span>
                        <span className="text-body-sm font-bold text-on-background">{description}</span>
                      </div>
                    )}
                    <div className="border-t border-outline-variant pt-3 flex justify-between items-center">
                      <span className="text-body-sm font-bold text-on-background">{isWithdrawal ? 'Withdrawal Amount' : 'Amount'}</span>
                      <span className={`font-display text-headline-md ${isWithdrawal ? 'text-red-600' : 'text-primary'}`}>{fmt(parseFloat(amount))}</span>
                    </div>
                  </div>
                </div>
                <div className="p-5 border-t border-outline-variant flex justify-end gap-3">
                  <button onClick={() => setModalStep(1)} className="px-4 py-2 rounded-xl text-body-sm font-semibold text-secondary hover:bg-surface-container-low transition-colors">Back</button>
                  <button onClick={handleProcess} disabled={processing}
                    className="px-6 py-2 rounded-xl text-body-sm font-semibold bg-primary text-on-primary hover:shadow-sm disabled:opacity-40 transition-all flex items-center gap-2">
                    {processing ? (
                      <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Processing...</>
                    ) : (
                      <><Icon name="check_circle" className="text-[14px]" /> Confirm</>
                    )}
                  </button>
                </div>
              </>
            )}

            {modalStep === 3 && (
              <div className="p-12 text-center">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Icon name="check_circle" className="text-primary text-[32px]" />
                </div>
                <p className="font-headline-md font-bold text-on-background">
                  {isWithdrawal ? 'Withdrawal Processed!' : 'Transaction Successful!'}
                </p>
                <p className="text-body-sm text-secondary mt-1">
                  {fmt(parseFloat(amount))} {isWithdrawal ? 'deducted from' : 'credited to'} {selectedDriver?.name}'s wallet
                </p>
                <button onClick={() => { setShowModal(false); setModalStep(1) }}
                  className="mt-6 px-6 py-2 rounded-xl text-body-sm font-semibold bg-primary text-on-primary hover:shadow-sm transition-all">
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {showAutoRechargeModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40" onClick={() => setShowAutoRechargeModal(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90dvh] overflow-y-auto m-0 sm:mx-4" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-outline-variant flex items-center gap-3">
              <div className="p-2 bg-primary/10 rounded-lg"><Icon name="autorenew" className="text-primary text-[20px]" /></div>
              <div>
                <h3 className="font-headline-md font-bold text-on-background">Configure Auto Recharge</h3>
                <p className="text-body-sm text-secondary">Set up automatic wallet top-up for a driver</p>
              </div>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-body-sm font-bold text-on-background block mb-1">Select Driver</label>
                <input
                  type="text" value={arDriverSearch} onChange={(e) => { setArDriverSearch(e.target.value); setArSelectedDriver(null) }}
                  placeholder="Search by name or phone..."
                  className="w-full border border-outline-variant rounded-xl px-4 py-2.5 text-body-sm bg-white focus:ring-2 focus:ring-primary/20 outline-none"
                />
                {arDriverSearch && !arSelectedDriver && (
                  <div className="mt-1 max-h-40 overflow-y-auto border border-outline-variant rounded-xl bg-white shadow-sm">
                    {filteredArDrivers.slice(0, 8).map((d) => (
                      <button key={d.id} onClick={() => { setArSelectedDriver(d); setArDriverSearch(d.name) }}
                        className="w-full text-left px-4 py-2.5 text-body-sm hover:bg-surface-container-low flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-[12px]">
                          {d.name?.[0]?.toUpperCase() || 'D'}
                        </div>
                        <div>
                          <p className="font-bold text-on-surface">{d.name}</p>
                          <p className="text-[11px] text-secondary">{d.phone}</p>
                        </div>
                      </button>
                    ))}
                    {filteredArDrivers.length === 0 && (
                      <p className="px-4 py-3 text-body-sm text-secondary text-center">No drivers found</p>
                    )}
                  </div>
                )}
                {arSelectedDriver && (
                  <div className="mt-1 px-4 py-2.5 bg-primary/5 rounded-xl flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-[12px]">
                      {arSelectedDriver.name?.[0]?.toUpperCase() || 'D'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-on-surface text-body-sm truncate">{arSelectedDriver.name}</p>
                      <p className="text-[11px] text-secondary">{arSelectedDriver.phone}</p>
                    </div>
                    <button onClick={() => { setArSelectedDriver(null); setArDriverSearch('') }} className="text-secondary hover:text-error">
                      <Icon name="close" className="text-[16px]" />
                    </button>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-body-sm font-bold text-on-background block mb-1">Balance Threshold</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary text-body-sm">₹</span>
                    <input type="number" value={arThreshold} onChange={(e) => setArThreshold(e.target.value)} min="0"
                      className="w-full border border-outline-variant rounded-xl pl-7 pr-4 py-2.5 text-body-sm bg-white focus:ring-2 focus:ring-primary/20 outline-none" />
                  </div>
                </div>
                <div>
                  <label className="text-body-sm font-bold text-on-background block mb-1">Top-up Amount</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary text-body-sm">₹</span>
                    <input type="number" value={arAmount} onChange={(e) => setArAmount(e.target.value)} min="1"
                      className="w-full border border-outline-variant rounded-xl pl-7 pr-4 py-2.5 text-body-sm bg-white focus:ring-2 focus:ring-primary/20 outline-none" />
                  </div>
                </div>
              </div>
              <div className="bg-surface-container-low rounded-xl p-3 text-body-sm text-secondary">
                <Icon name="info" className="text-[14px] inline mr-1" />
                When balance falls below ₹{arThreshold || 0}, platform will auto-credit ₹{arAmount || 0} to the driver's wallet.
              </div>
            </div>
            <div className="p-5 border-t border-outline-variant flex justify-end gap-3">
              <button onClick={() => setShowAutoRechargeModal(false)} className="px-4 py-2 rounded-xl text-body-sm font-semibold text-secondary hover:bg-surface-container-low transition-colors">Cancel</button>
              <button onClick={saveAutoRecharge} disabled={arSaving || !arSelectedDriver}
                className="px-6 py-2 rounded-xl text-body-sm font-semibold bg-primary text-on-primary hover:shadow-sm disabled:opacity-40 transition-all flex items-center gap-2">
                {arSaving ? (
                  <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Saving...</>
                ) : (
                  <><Icon name="check_circle" className="text-[14px]" /> Enable Auto Recharge</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
