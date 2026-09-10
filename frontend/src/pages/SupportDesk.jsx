import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'

const formatCategory = (c) => {
  const map = { app_crash: 'App Crash', payment_issue: 'Payment', ride_issue: 'Ride Issue', safety: 'Safety', account: 'Account', other: 'Other' }
  return map[c] || c
}

const categoryStyle = {
  app_crash: 'bg-orange-100 text-orange-700',
  payment_issue: 'bg-blue-100 text-blue-700',
  ride_issue: 'bg-purple-100 text-purple-700',
  safety: 'bg-red-100 text-red-700',
  account: 'bg-teal-100 text-teal-700',
  other: 'bg-gray-100 text-gray-700',
}

const formatPriority = (p) => p.charAt(0).toUpperCase() + p.slice(1)

const priorityStyle = {
  high: 'text-red-500',
  medium: 'text-amber-500',
  low: 'text-gray-400',
}

const formatStatus = (s) => {
  const map = { open: 'Open', in_progress: 'In Progress', resolved: 'Resolved', closed: 'Closed' }
  return map[s] || s
}

const statusStyle = {
  open: 'bg-red-100 text-red-700',
  in_progress: 'bg-amber-100 text-amber-700',
  resolved: 'bg-green-100 text-green-700',
  closed: 'bg-gray-100 text-gray-500',
}

const formatTimeAgo = (dateStr) => {
  if (!dateStr) return ''
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export default function SupportDesk() {
  const [activeTab, setActiveTab] = useState('all')
  const [tickets, setTickets] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState(null)

  const [detailOpen, setDetailOpen] = useState(false)
  const [detailTicket, setDetailTicket] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [statusLoading, setStatusLoading] = useState(false)
  const [respondLoading, setRespondLoading] = useState(false)
  const [respondMessage, setRespondMessage] = useState('')

  const [newTicketOpen, setNewTicketOpen] = useState(false)
  const [ticketForm, setTicketForm] = useState({ subject: '', description: '', category: 'ride_issue', priority: 'medium', customerType: 'customer', customerId: '', driverId: '' })
  const [createLoading, setCreateLoading] = useState(false)

  const [assignOpen, setAssignOpen] = useState(false)
  const [assignTicketId, setAssignTicketId] = useState(null)
  const [admins, setAdmins] = useState([])
  const [adminsLoading, setAdminsLoading] = useState(false)
  const [selectedAdminId, setSelectedAdminId] = useState(null)
  const [assignLoading, setAssignLoading] = useState(false)

  const [menuOpen, setMenuOpen] = useState(null)
  const [infoCard, setInfoCard] = useState(null)

  useEffect(() => { setPage(1) }, [activeTab])

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = { page, limit: 10 }
      if (activeTab === 'assigned') params.assigned = 'me'
      if (activeTab === 'unassigned') params.assigned = 'none'

      const [ticketRes, statsRes] = await Promise.all([
        api.get('/support', { params }),
        api.get('/support/stats'),
      ])
      if (ticketRes.data.success) {
        setTickets(ticketRes.data.data)
        setPagination(ticketRes.data.pagination)
      }
      if (statsRes.data.success) setStats(statsRes.data.data)
    } catch (err) {
      setError('Unable to load support tickets.')
    } finally {
      setLoading(false)
    }
  }, [page, activeTab])

  useEffect(() => { fetchData() }, [fetchData])

  const criticalCount = stats ? stats.criticalIssues : 0
  const openTickets = stats ? stats.openTickets : '--'
  const avgResponse = stats ? stats.avgResponseTime : '--'
  const resolutionRate = stats ? `${stats.resolutionRate}%` : '--'

  const totalPages = pagination ? pagination.totalPages : 1
  const totalTickets = pagination ? pagination.total : 0
  const startIdx = pagination ? (pagination.page - 1) * pagination.limit + 1 : 0
  const endIdx = pagination ? Math.min(pagination.page * pagination.limit, pagination.total) : 0

  const openDetail = async (ticket) => {
    setDetailOpen(true)
    setDetailLoading(true)
    setDetailTicket(ticket)
    setRespondMessage('')
    try {
      const { data } = await api.get(`/support/${ticket.id}`)
      if (data.success) setDetailTicket(data.data)
    } catch {} finally {
      setDetailLoading(false)
    }
  }

  const handleStatusUpdate = async (newStatus) => {
    if (!detailTicket) return
    setStatusLoading(true)
    try {
      await api.put(`/support/${detailTicket.id}/status`, { status: newStatus })
      setDetailTicket((prev) => ({ ...prev, status: newStatus }))
      setMenuOpen(null)
      fetchData()
    } catch {} finally {
      setStatusLoading(false)
    }
  }

  const handleRespond = async () => {
    if (!detailTicket || !respondMessage.trim()) return
    setRespondLoading(true)
    try {
      const { data } = await api.post(`/support/${detailTicket.id}/respond`, { message: respondMessage.trim() })
      if (data.success) {
        setDetailTicket((prev) => ({ ...prev, responses: [...(prev.responses || []), data.data] }))
        setRespondMessage('')
      }
    } catch {} finally {
      setRespondLoading(false)
    }
  }

  const handleCreateTicket = async () => {
    if (!ticketForm.subject.trim() || !ticketForm.description.trim()) return
    setCreateLoading(true)
    try {
      await api.post('/support', ticketForm)
      setNewTicketOpen(false)
      setTicketForm({ subject: '', description: '', category: 'ride_issue', priority: 'medium', customerType: 'customer', customerId: '', driverId: '' })
      fetchData()
    } catch {} finally {
      setCreateLoading(false)
    }
  }

  const openAssignModal = async (ticketId) => {
    setAssignTicketId(ticketId)
    setAssignOpen(true)
    setSelectedAdminId(null)
    setAdminsLoading(true)
    try {
      const { data } = await api.get('/admin/admins', { params: { isActive: true, limit: 50 } })
      if (data.success) setAdmins(data.data)
    } catch {} finally {
      setAdminsLoading(false)
    }
  }

  const handleAssign = async () => {
    if (!selectedAdminId || !assignTicketId) return
    setAssignLoading(true)
    try {
      await api.put(`/support/${assignTicketId}/assign`, { adminId: selectedAdminId })
      setAssignOpen(false)
      setAssignTicketId(null)
      fetchData()
    } catch {} finally {
      setAssignLoading(false)
    }
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-headline-lg font-headline-lg text-on-background">Support Desk</h2>
          <p className="text-body-md text-secondary mt-1">Manage and resolve user issues.</p>
        </div>
        <div className="flex gap-3">
          <button onClick={() => setNewTicketOpen(true)}
            className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2 rounded-xl text-body-sm font-medium hover:opacity-95 transition-opacity">
            <Icon name="add" className="text-sm" /> New Ticket
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {[
          { key: 'open', label: 'Open Tickets', value: openTickets, icon: 'confirmation_number', info: 'Total number of tickets currently in OPEN status. These are tickets that have been created but not yet assigned to an agent or worked on.\n\nIncludes tickets from both customers and drivers across all categories.' },
          { key: 'response', label: 'Avg. Response Time', value: avgResponse, icon: 'timer', info: 'Average time between ticket creation and resolution across all resolved tickets.\n\nCalculated as: (resolvedAt − createdAt) averaged across all tickets with status RESOLVED and a non-null resolvedAt timestamp.' },
          { key: 'resolution', label: 'Resolution Rate', value: resolutionRate, icon: 'check_circle', info: 'Percentage of closed tickets that were resolved (not just closed without resolution).\n\nFormula: (Total Resolved Tickets ÷ Total Closed + Resolved Tickets) × 100\n\nA higher rate indicates better support quality.' },
          { key: 'critical', label: 'Critical Issues', value: criticalCount, live: true, icon: 'priority_high', info: 'Number of HIGH priority tickets that are still active (status: OPEN or IN_PROGRESS).\n\nThese tickets require immediate attention as they involve urgent issues like safety concerns, payment failures, or app crashes affecting users.' },
        ].map((kpi, i) => (
          <div key={i} className="glass-card p-6 rounded-xl shadow-sm cursor-pointer hover:shadow-md transition-shadow" onClick={() => setInfoCard(infoCard === kpi.key ? null : kpi.key)}>
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-primary/10 rounded-lg text-primary"><Icon name={kpi.icon} /></div>
              <div className="flex items-center gap-2">
                {kpi.live && <div className="flex items-center gap-1.5"><span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" /><span className="text-red-600 font-label-md text-xs font-bold">LIVE</span></div>}
                <button onClick={(e) => { e.stopPropagation(); setInfoCard(infoCard === kpi.key ? null : kpi.key) }}
                  className="w-5 h-5 rounded-full bg-surface-container flex items-center justify-center text-secondary hover:bg-surface-container-high transition-colors">
                  <span className="text-[12px] font-bold">i</span>
                </button>
              </div>
            </div>
            <h4 className="text-secondary font-label-md mb-1 uppercase tracking-wider text-[11px]">{kpi.label}</h4>
            <p className="font-display text-headline-md text-on-background">{kpi.value}</p>
            {infoCard === kpi.key && (
              <div className="mt-3 p-3 rounded-lg bg-surface-container-low border border-outline-variant text-xs text-secondary leading-relaxed whitespace-pre-line" onClick={(e) => e.stopPropagation()}>
                {kpi.info}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex gap-2 overflow-x-auto border-b border-outline-variant">
        {[
          { key: 'all', label: 'All Tickets' },
          { key: 'assigned', label: 'Assigned to Me' },
          { key: 'unassigned', label: 'Unassigned' },
        ].map((tab) => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)}
            className={`px-6 py-3 text-body-sm font-bold border-b-2 transition-colors ${
              activeTab === tab.key ? 'border-primary text-primary' : 'border-transparent text-secondary hover:text-on-surface'
            }`}>
            {tab.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-outline-variant overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="space-y-0">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-6 px-6 py-4 border-b border-outline-variant animate-pulse">
                  <div className="w-4 h-4 bg-gray-200 rounded" />
                  <div className="w-20 h-4 bg-gray-200 rounded" />
                  <div className="flex-1 space-y-2"><div className="w-48 h-4 bg-gray-200 rounded" /><div className="w-32 h-3 bg-gray-100 rounded" /></div>
                  <div className="w-16 h-5 bg-gray-200 rounded-full" />
                  <div className="w-14 h-5 bg-gray-200 rounded-full" />
                  <div className="w-16 h-5 bg-gray-200 rounded-full" />
                  <div className="w-16 h-5 bg-gray-200 rounded-full" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="text-center py-16">
              <Icon name="error_outline" className="text-[48px] text-red-300 mx-auto mb-3" />
              <p className="text-secondary font-body-md mb-4">{error}</p>
              <button onClick={fetchData} className="px-4 py-2 bg-primary text-on-primary rounded-xl text-body-sm font-bold hover:opacity-90">Retry</button>
            </div>
          ) : tickets.length === 0 ? (
            <div className="text-center py-16">
              <Icon name="confirmation_number" className="text-[48px] text-secondary/20 mx-auto mb-3" />
              <p className="text-secondary font-body-md">No support tickets found.</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[720px]">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant">
                  {['Ticket ID', 'Subject', 'Category', 'Priority', 'User', 'Status', 'Last Updated', ''].map((h) => (
                    <th key={h} className="px-6 py-3 text-label-md font-label-md text-secondary uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {tickets.map((t) => (
                  <tr key={t.id} onClick={() => openDetail(t)}
                    className="hover:bg-primary/5 transition-colors cursor-pointer">
                    <td className="px-6 py-4 font-mono-data text-primary font-bold">#{t.ticketNumber}</td>
                    <td className="px-6 py-4">
                      <div className="font-body-md font-semibold">{t.subject}</div>
                      <div className="text-body-sm text-secondary truncate max-w-[300px]">{t.description}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`${categoryStyle[t.category] || 'bg-gray-100 text-gray-700'} px-3 py-1 rounded-full text-[12px] font-bold`}>{formatCategory(t.category)}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${(priorityStyle[t.priority] || 'bg-gray-400').replace('text-', 'bg-')}`}></div>
                        <span className={`font-label-md text-[12px] font-bold ${priorityStyle[t.priority] || 'text-gray-400'}`}>{formatPriority(t.priority)}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-surface-container-highest flex items-center justify-center text-[10px] font-bold">{t.customerName ? t.customerName.split(' ').map((n) => n[0]).join('') : '?'}</div>
                        <span className="text-body-sm">{t.customerName}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`${statusStyle[t.status] || 'bg-gray-100 text-gray-500'} px-3 py-1 rounded-full text-[12px] font-bold`}>{formatStatus(t.status)}</span>
                    </td>
                    <td className="px-6 py-4 text-body-sm text-secondary">{formatTimeAgo(t.updatedAt)}</td>
                    <td className="px-6 py-4 relative">
                      <button className="p-2 hover:bg-surface-container rounded-lg text-secondary transition-colors" onClick={(e) => { e.stopPropagation(); setMenuOpen(menuOpen === t.id ? null : t.id) }}>
                        <Icon name="more_horiz" />
                      </button>
                      {menuOpen === t.id && (
                        <>
                          <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(null)} />
                          <div className="absolute right-0 top-full mt-1 bg-white rounded-xl shadow-lg border border-outline-variant z-50 py-1 min-w-[160px]">
                            {t.status !== 'resolved' && t.status !== 'closed' && (
                              <button onClick={(e) => { e.stopPropagation(); handleStatusUpdate('resolved') }} className="w-full px-4 py-2.5 text-left text-body-sm hover:bg-surface-container-low flex items-center gap-2">
                                <Icon name="check_circle" className="text-green-600 text-[18px]" /> Resolve
                              </button>
                            )}
                            {t.status !== 'closed' && (
                              <button onClick={(e) => { e.stopPropagation(); handleStatusUpdate('closed') }} className="w-full px-4 py-2.5 text-left text-body-sm hover:bg-surface-container-low flex items-center gap-2">
                                <Icon name="cancel" className="text-gray-500 text-[18px]" /> Close
                              </button>
                            )}
                            {t.status !== 'in_progress' && t.status !== 'resolved' && t.status !== 'closed' && (
                              <button onClick={(e) => { e.stopPropagation(); handleStatusUpdate('in_progress') }} className="w-full px-4 py-2.5 text-left text-body-sm hover:bg-surface-container-low flex items-center gap-2">
                                <Icon name="pending" className="text-amber-600 text-[18px]" /> Mark In Progress
                              </button>
                            )}
                            {t.status !== 'resolved' && t.status !== 'closed' && (
                              <button onClick={(e) => { e.stopPropagation(); setMenuOpen(null); openAssignModal(t.id) }} className="w-full px-4 py-2.5 text-left text-body-sm hover:bg-surface-container-low flex items-center gap-2">
                                <Icon name="person_add" className="text-primary text-[18px]" /> Assign Agent
                              </button>
                            )}
                            {t.status === 'closed' && (
                              <button onClick={(e) => { e.stopPropagation(); handleStatusUpdate('open') }} className="w-full px-4 py-2.5 text-left text-body-sm hover:bg-surface-container-low flex items-center gap-2">
                                Reopen
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {!loading && !error && pagination && (
          <div className="px-6 py-4 bg-surface-container-low border-t border-outline-variant flex flex-wrap items-center justify-between gap-3">
            <span className="text-label-md font-label-md text-secondary">
              {totalTickets > 0 ? `Showing ${startIdx}-${endIdx} of ${totalTickets} tickets` : 'No tickets'}
            </span>
            <div className="flex gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1).slice(0, 5).map((p) => (
                <button key={p} onClick={() => setPage(p)}
                  className={`w-8 h-8 flex items-center justify-center rounded-lg font-label-md ${p === page ? 'bg-primary text-on-primary font-bold' : 'hover:bg-surface-container-high text-secondary'}`}>
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Ticket Detail Drawer */}
      {detailOpen && detailTicket && (
        <>
          <div className="fixed inset-0 bg-on-background/20 backdrop-blur-sm z-[60]" onClick={() => setDetailOpen(false)} />
          <div className="fixed top-0 right-0 h-full w-full lg:w-[480px] bg-white shadow-2xl z-[70] border-l border-outline-variant overflow-hidden flex flex-col">
            <div className="p-6 border-b border-outline-variant flex items-center justify-between flex-shrink-0">
              <div>
                <h3 className="font-headline-md font-bold text-on-background">Ticket Details</h3>
                <p className="text-sm text-secondary font-mono-data">#{detailTicket.ticketNumber}</p>
              </div>
              <button className="p-2 hover:bg-surface-container rounded-full transition-colors" onClick={() => setDetailOpen(false)}>
                <Icon name="close" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {detailLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                </div>
              ) : (
                <>
                  <div className={`p-4 rounded-xl flex items-center gap-3 ${statusStyle[detailTicket.status] || 'bg-gray-100 text-gray-500'}`}>
                    <Icon name={detailTicket.status === 'resolved' ? 'check_circle' : detailTicket.status === 'closed' ? 'cancel' : detailTicket.status === 'in_progress' ? 'pending' : 'error'} className="text-lg" />
                    <div>
                      <div className="font-bold text-sm">{formatStatus(detailTicket.status)}</div>
                      <div className="text-xs opacity-70">Updated {formatTimeAgo(detailTicket.updatedAt)}</div>
                    </div>
                    {statusLoading && <div className="ml-auto w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />}
                  </div>

                  <div>
                    <h5 className="font-label-md text-secondary uppercase tracking-widest mb-2 border-b pb-2 text-[11px]">Subject</h5>
                    <p className="font-body-md font-semibold">{detailTicket.subject}</p>
                    <p className="text-body-sm text-secondary mt-2">{detailTicket.description}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                      <div className="text-[10px] text-secondary uppercase font-bold tracking-wider mb-0.5">Category</div>
                      <span className={`${categoryStyle[detailTicket.category] || 'bg-gray-100 text-gray-700'} px-2 py-0.5 rounded-full text-[11px] font-bold`}>{formatCategory(detailTicket.category)}</span>
                    </div>
                    <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                      <div className="text-[10px] text-secondary uppercase font-bold tracking-wider mb-0.5">Priority</div>
                      <span className={`font-label-md text-[12px] font-bold ${priorityStyle[detailTicket.priority] || 'text-gray-400'}`}>{formatPriority(detailTicket.priority)}</span>
                    </div>
                  </div>

                  {detailTicket.customer && (
                    <div>
                      <h5 className="font-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2 text-[11px]">Customer</h5>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-secondary-container flex items-center justify-center text-sm font-bold">
                          {detailTicket.customer.name?.split(' ').map((n) => n[0]).join('')}
                        </div>
                        <div>
                          <div className="font-bold text-sm">{detailTicket.customer.name}</div>
                          <div className="text-xs text-secondary">{detailTicket.customer.phone} {detailTicket.customer.email ? `· ${detailTicket.customer.email}` : ''}</div>
                        </div>
                      </div>
                    </div>
                  )}

                  {detailTicket.driver && (
                    <div>
                      <h5 className="font-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2 text-[11px]">Driver</h5>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
                          {detailTicket.driver.name?.split(' ').map((n) => n[0]).join('')}
                        </div>
                        <div>
                          <div className="font-bold text-sm">{detailTicket.driver.name}</div>
                          <div className="text-xs text-secondary">{detailTicket.driver.phone}</div>
                        </div>
                      </div>
                    </div>
                  )}

                  {detailTicket.assignedTo && (
                    <div>
                      <h5 className="font-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2 text-[11px]">Assigned To</h5>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center text-sm font-bold text-amber-700">
                          {detailTicket.assignedTo.name?.split(' ').map((n) => n[0]).join('')}
                        </div>
                        <div className="font-bold text-sm">{detailTicket.assignedTo.name}</div>
                      </div>
                    </div>
                  )}

                  {detailTicket.responses && detailTicket.responses.length > 0 && (
                    <div>
                      <h5 className="font-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2 text-[11px]">Responses ({detailTicket.responses.length})</h5>
                      <div className="space-y-3">
                        {detailTicket.responses.map((r) => (
                          <div key={r.id} className={`p-3 rounded-xl text-sm ${r.senderType === 'admin' ? 'bg-primary/5 border border-primary/20 ml-4' : 'bg-surface-container-low border border-outline-variant mr-4'}`}>
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-bold text-[11px] uppercase">{r.senderType}</span>
                              <span className="text-[10px] text-secondary">{formatTimeAgo(r.createdAt)}</span>
                            </div>
                            <p className="text-body-sm">{r.message}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {detailTicket.status !== 'resolved' && detailTicket.status !== 'closed' && (
                    <div className="pt-2 border-t border-outline-variant">
                      <h5 className="font-label-md text-secondary uppercase tracking-widest mb-3 text-[11px]">Reply</h5>
                      <textarea value={respondMessage} onChange={(e) => setRespondMessage(e.target.value)}
                        className="w-full p-3 border border-outline-variant rounded-xl text-body-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                        rows={3} placeholder="Type your response..." />
                      <button onClick={handleRespond} disabled={respondLoading || !respondMessage.trim()}
                        className="mt-2 px-4 py-2 bg-primary text-on-primary rounded-xl text-body-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-2">
                        {respondLoading ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Sending...</> : <><Icon name="send" className="text-[16px]" /> Send Reply</>}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </>
      )}

      {/* New Ticket Modal */}
      {newTicketOpen && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setNewTicketOpen(false)} />
          <div className="fixed inset-0 flex items-end sm:items-center justify-center z-[90] p-0 sm:p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-outline-variant max-h-[90dvh] overflow-y-auto flex flex-col" onClick={(e) => e.stopPropagation()}>
              <div className="p-6 border-b border-outline-variant flex items-center justify-between flex-shrink-0">
                <div>
                  <h3 className="font-headline-md font-bold text-on-background">New Ticket</h3>
                  <p className="text-sm text-secondary mt-1">Create a new support ticket</p>
                </div>
                <button onClick={() => setNewTicketOpen(false)} className="p-2 hover:bg-surface-container rounded-full"><Icon name="close" /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                <div>
                  <label className="text-label-md text-secondary mb-1.5 block">Subject</label>
                  <input value={ticketForm.subject} onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
                    className="w-full px-4 py-2.5 border border-outline-variant rounded-xl text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary" placeholder="Brief subject" />
                </div>
                <div>
                  <label className="text-label-md text-secondary mb-1.5 block">Description</label>
                  <textarea value={ticketForm.description} onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
                    className="w-full px-4 py-2.5 border border-outline-variant rounded-xl text-body-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                    rows={4} placeholder="Detailed description" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-label-md text-secondary mb-1.5 block">Category</label>
                    <select value={ticketForm.category} onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
                      className="w-full px-4 py-2.5 border border-outline-variant rounded-xl text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary bg-white">
                      <option value="ride_issue">Ride Issue</option>
                      <option value="payment_issue">Payment</option>
                      <option value="app_crash">App Crash</option>
                      <option value="safety">Safety</option>
                      <option value="account">Account</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-label-md text-secondary mb-1.5 block">Priority</label>
                    <select value={ticketForm.priority} onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}
                      className="w-full px-4 py-2.5 border border-outline-variant rounded-xl text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary bg-white">
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-label-md text-secondary mb-1.5 block">User Type</label>
                    <select value={ticketForm.customerType} onChange={(e) => setTicketForm({ ...ticketForm, customerType: e.target.value })}
                      className="w-full px-4 py-2.5 border border-outline-variant rounded-xl text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary bg-white">
                      <option value="customer">Customer</option>
                      <option value="driver">Driver</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-label-md text-secondary mb-1.5 block">User ID</label>
                    <input value={ticketForm.customerId} onChange={(e) => setTicketForm({ ...ticketForm, customerId: e.target.value })}
                      className="w-full px-4 py-2.5 border border-outline-variant rounded-xl text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary" placeholder="Optional" />
                  </div>
                </div>
              </div>
              <div className="p-6 border-t border-outline-variant flex gap-3 flex-shrink-0">
                <button onClick={() => setNewTicketOpen(false)}
                  className="flex-1 py-2.5 border border-outline-variant rounded-xl text-body-sm font-bold hover:bg-surface-container-low transition-colors">Cancel</button>
                <button onClick={handleCreateTicket} disabled={createLoading || !ticketForm.subject.trim() || !ticketForm.description.trim()}
                  className="flex-1 py-2.5 bg-primary text-on-primary rounded-xl text-body-sm font-bold hover:shadow-md transition-all disabled:opacity-50 flex items-center justify-center gap-2">
                  {createLoading ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Creating...</> : <><Icon name="add" className="text-[18px]" /> Create Ticket</>}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Assign Agent Modal */}
      {assignOpen && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setAssignOpen(false)} />
          <div className="fixed inset-0 flex items-end sm:items-center justify-center z-[90] p-0 sm:p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-outline-variant max-h-[90dvh] overflow-y-auto flex flex-col" onClick={(e) => e.stopPropagation()}>
              <div className="p-6 border-b border-outline-variant flex items-center justify-between flex-shrink-0">
                <div>
                  <h3 className="font-headline-md font-bold text-on-background">Assign Agent</h3>
                  <p className="text-sm text-secondary mt-1">Assigning ticket #{tickets.find((t) => t.id === assignTicketId)?.ticketNumber || ''}</p>
                </div>
                <button onClick={() => setAssignOpen(false)} className="p-2 hover:bg-surface-container rounded-full"><Icon name="close" /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-6">
                {adminsLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : admins.length === 0 ? (
                  <div className="text-center py-8 text-secondary text-body-sm">No agents available</div>
                ) : (
                  <div className="space-y-2">
                    {admins.map((a) => (
                      <div key={a.id} onClick={() => setSelectedAdminId(a.id)}
                        className={`p-3 rounded-xl border-2 cursor-pointer transition-all ${selectedAdminId === a.id ? 'border-primary bg-primary/5 shadow-sm' : 'border-outline-variant hover:border-primary/30'}`}>
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-surface-container-highest flex items-center justify-center text-sm font-bold">
                            {a.name?.split(' ').map((n) => n[0]).join('')}
                          </div>
                          <div className="flex-1">
                            <div className="font-bold text-sm">{a.name}</div>
                            <div className="text-xs text-secondary">{a.role?.name || 'Admin'}</div>
                          </div>
                          {selectedAdminId === a.id && (
                            <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center">
                              <Icon name="check" className="text-white text-[14px]" />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="p-6 border-t border-outline-variant flex gap-3 flex-shrink-0">
                <button onClick={() => setAssignOpen(false)}
                  className="flex-1 py-2.5 border border-outline-variant rounded-xl text-body-sm font-bold hover:bg-surface-container-low transition-colors">Cancel</button>
                <button onClick={handleAssign} disabled={assignLoading || !selectedAdminId}
                  className="flex-1 py-2.5 bg-primary text-on-primary rounded-xl text-body-sm font-bold hover:shadow-md transition-all disabled:opacity-50 flex items-center justify-center gap-2">
                  {assignLoading ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Assigning...</> : <><Icon name="person_add" className="text-[18px]" /> Assign</>}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  )
}
