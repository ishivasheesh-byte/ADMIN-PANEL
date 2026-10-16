import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'

const formatTimeAgo = (dateStr) => {
  if (!dateStr) return ''
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

const formatCategory = (category) => {
  if (!category) return 'General'
  if (typeof category === 'object') {
    return (category.name || category.label || category.title || category.id || 'General').replace(/_/g, ' ')
  }
  return String(category).replace(/_/g, ' ')
}

const formatRole = (role) => {
  if (!role) return 'Admin'
  if (typeof role === 'object') {
    return (role.name || role.description || role.id || 'Admin').replace(/_/g, ' ')
  }
  return String(role).replace(/_/g, ' ')
}

const formatText = (val, fallback = '—') => {
  if (!val) return fallback
  if (typeof val === 'object') {
    return val.name || val.title || val.message || val.description || val.text || fallback
  }
  return String(val)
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
  const [ticketForm, setTicketForm] = useState({
    subject: '',
    description: '',
    category: 'ride_issue',
    priority: 'medium',
    customerType: 'customer',
    customerId: '',
    driverId: '',
  })
  const [createLoading, setCreateLoading] = useState(false)

  const [assignOpen, setAssignOpen] = useState(false)
  const [assignTicketId, setAssignTicketId] = useState(null)
  const [admins, setAdmins] = useState([])
  const [adminsLoading, setAdminsLoading] = useState(false)
  const [selectedAdminId, setSelectedAdminId] = useState(null)
  const [assignLoading, setAssignLoading] = useState(false)

  useEffect(() => {
    setPage(1)
  }, [activeTab])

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
    } catch {
      setError('Unable to load support tickets.')
    } finally {
      setLoading(false)
    }
  }, [page, activeTab])

  useEffect(() => {
    fetchData()
  }, [fetchData])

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
      fetchData()
    } catch {} finally {
      setStatusLoading(false)
    }
  }

  const handleRespond = async () => {
    if (!detailTicket || !respondMessage.trim()) return
    setRespondLoading(true)
    try {
      const { data } = await api.post(`/support/${detailTicket.id}/respond`, {
        message: respondMessage.trim(),
      })
      if (data.success) {
        setDetailTicket((prev) => ({
          ...prev,
          responses: [...(prev.responses || []), data.data],
        }))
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
      setTicketForm({
        subject: '',
        description: '',
        category: 'ride_issue',
        priority: 'medium',
        customerType: 'customer',
        customerId: '',
        driverId: '',
      })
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

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setNewTicketOpen(false)
        setAssignOpen(false)
      }
    }
    if (newTicketOpen || assignOpen) {
      window.addEventListener('keydown', onKeyDown)
      return () => window.removeEventListener('keydown', onKeyDown)
    }
  }, [newTicketOpen, assignOpen])

  const totalPages = pagination ? pagination.totalPages : 1
  const showStart = pagination && pagination.total > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0
  const showEnd = pagination ? Math.min(pagination.page * pagination.limit, pagination.total) : 0

  return (
    <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Support & Customer Care"
        description="Ticketing system for passenger and driver partner inquiries, complaints, and account support."
        icon="support_agent"
        actions={
          <button
            type="button"
            onClick={() => setNewTicketOpen(true)}
            className="app-button app-button-primary px-3.5 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-soft"
          >
            <Icon name="add" size={17} />
            <span>Create Ticket</span>
          </button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          label="Open Tickets"
          value={stats?.openTickets ?? 0}
          sub="Awaiting agent response"
          icon="confirmation_number"
          iconBg="bg-amber-500/10 text-amber-600 dark:text-amber-400"
          info="Total number of support tickets currently open and unresolved."
        />
        <StatCard
          label="Avg. Response Time"
          value={stats?.avgResponseTime ? `${stats.avgResponseTime}m` : '—'}
          sub="Turnaround from submission"
          icon="timer"
          iconBg="bg-blue-500/10 text-blue-600 dark:text-blue-400"
          info="Average time in minutes between ticket creation and initial agent response."
        />
        <StatCard
          label="Resolution Rate"
          value={stats?.resolutionRate ? `${stats.resolutionRate}%` : '—'}
          sub="Tickets successfully closed"
          icon="check_circle"
          iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          info="Percentage of processed tickets resolved without reopening."
        />
        <StatCard
          label="High Priority Issues"
          value={stats?.criticalIssues ?? 0}
          sub="Safety & payment escalations"
          icon="priority_high"
          iconBg="bg-red-500/10 text-red-600 dark:text-red-400"
          live={(stats?.criticalIssues || 0) > 0}
          info="Urgent tickets flagged for high priority (e.g. lost items, safety disputes)."
        />
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-outline-variant/60">
        {[
          { key: 'all', label: 'All Tickets' },
          { key: 'assigned', label: 'Assigned to Me' },
          { key: 'unassigned', label: 'Unassigned Queue' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
              activeTab === tab.key
                ? 'border-primary text-primary'
                : 'border-transparent text-secondary hover:text-on-surface'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tickets Table */}
      <div className="app-card overflow-hidden">
        <div className="app-table-wrap border-0 rounded-none">
          {loading ? (
            <TableSkeleton rows={8} cols={7} />
          ) : error ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-xs text-red-600">{error}</p>
              <button
                type="button"
                aria-label="Previous page"
                onClick={fetchData}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Retry
              </button>
            </div>
          ) : tickets.length === 0 ? (
            <EmptyState
              icon="support_agent"
              title="No tickets found"
              description="There are currently no support inquiries matching this view."
            />
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-secondary">
                  <th className="px-5 py-3.5">Ticket ID</th>
                  <th className="px-5 py-3.5">Subject</th>
                  <th className="px-5 py-3.5">Category</th>
                  <th className="px-5 py-3.5">Priority</th>
                  <th className="px-5 py-3.5">Raised By</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/50 text-[13.5px]">
                {tickets.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => openDetail(t)}
                    className="hover:bg-surface-container-low/70 transition-colors cursor-pointer"
                  >
                    <td className="px-5 py-3.5 table-id font-semibold text-on-surface whitespace-nowrap">
                      #{t.ticketNumber || `TCK-${String(t.id).slice(-4)}`}
                    </td>
                    <td className="px-5 py-3.5 max-w-xs truncate font-semibold text-on-surface">
                      {formatText(t.subject, 'Untitled Ticket')}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-secondary capitalize">
                      {formatCategory(t.category)}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span
                        className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full ${
                          t.priority === 'high'
                            ? 'bg-red-50 text-red-600 dark:bg-red-950/40'
                            : t.priority === 'medium'
                            ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/40'
                            : 'bg-surface-container text-secondary'
                        }`}
                      >
                        {formatText(t.priority, 'normal')}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-secondary">
                      {formatText(t.customer?.name || t.driver?.name || t.customerName, 'User')}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <StatusBadge status={typeof t.status === 'object' ? t.status?.name : t.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openAssignModal(t.id)}
                          title="Assign Agent"
                          className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-surface-container"
                        >
                          <Icon name="person_add" size={18} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openDetail(t)}
                          title="View Conversation"
                          className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-surface-container"
                        >
                          <Icon name="visibility" size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {!loading && pagination && pagination.total > 0 && (
          <div className="px-5 py-3.5 border-t border-outline-variant/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-secondary">
            <span>
              Showing <strong className="text-on-surface">{showStart}</strong> to{' '}
              <strong className="text-on-surface">{showEnd}</strong> of{' '}
              <strong className="text-on-surface">{pagination.total}</strong> tickets
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Next page"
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

      {/* Ticket Detail Drawer */}
      {detailOpen && detailTicket && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs transition-opacity"
            onClick={() => setDetailOpen(false)}
          />
          <div className="relative w-full max-w-md h-full bg-surface border-l border-outline-variant shadow-2xl flex flex-col z-10">
            <div className="p-5 border-b border-outline-variant/70 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-on-surface">
                  #{detailTicket.ticketNumber || `TCK-${detailTicket.id}`}
                </h3>
                <p className="text-xs text-secondary truncate max-w-[280px]">{detailTicket.subject}</p>
              </div>
              <button
                onClick={() => setDetailOpen(false)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
              <div className="flex items-center justify-between bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/60">
                <div>
                  <span className="text-[10px] text-secondary font-bold uppercase">Status</span>
                  <div className="mt-1">
                    <StatusBadge status={detailTicket.status} />
                  </div>
                </div>
                <div className="flex gap-1.5">
                  {detailTicket.status !== 'resolved' && (
                    <button
                      type="button"
                      disabled={statusLoading}
                      onClick={() => handleStatusUpdate('resolved')}
                      className="app-button app-button-primary px-3 py-1 text-[11px] font-bold rounded-lg shadow-soft"
                    >
                      Resolve
                    </button>
                  )}
                  {detailTicket.status === 'resolved' && (
                    <button
                      type="button"
                      disabled={statusLoading}
                      onClick={() => handleStatusUpdate('open')}
                      className="app-button app-button-secondary px-3 py-1 text-[11px] font-bold rounded-lg"
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/60 space-y-1.5">
                <span className="text-[10px] text-secondary font-bold uppercase">Issue Description</span>
                <p className="text-on-surface leading-relaxed whitespace-pre-line">{formatText(detailTicket.description)}</p>
              </div>

              {/* Conversation history */}
              <div className="space-y-3 pt-2">
                <h5 className="font-bold text-secondary uppercase tracking-wider text-[10px]">Responses</h5>
                {detailTicket.responses?.length ? (
                  detailTicket.responses.map((resp, i) => (
                    <div key={i} className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/50 space-y-1">
                      <div className="flex justify-between text-[10px] text-secondary font-semibold">
                        <span>{resp.admin?.name || 'Agent'}</span>
                        <span>{formatTimeAgo(resp.createdAt)}</span>
                      </div>
                      <p className="text-on-surface">{resp.message}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-secondary italic text-center py-2">No responses sent yet.</p>
                )}
              </div>
            </div>

            {/* Response composer */}
            <div className="p-4 border-t border-outline-variant/70 bg-surface space-y-2">
              <textarea
                value={respondMessage}
                onChange={(e) => setRespondMessage(e.target.value)}
                placeholder="Type reply to customer/driver..."
                rows={2}
                className="app-input w-full p-2.5 rounded-xl text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={respondLoading || !respondMessage.trim()}
                  onClick={handleRespond}
                  className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl shadow-soft disabled:opacity-40"
                >
                  {respondLoading ? 'Sending...' : 'Send Reply'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Ticket Modal */}
      {newTicketOpen && (
        <div className="app-modal-backdrop" onClick={() => setNewTicketOpen(false)}>
          <div className="app-modal max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <h3 className="text-base font-bold text-on-surface">Create Support Ticket</h3>
              <button
                type="button"
                onClick={() => setNewTicketOpen(false)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-secondary mb-1">Subject *</label>
                <input
                  type="text"
                  value={ticketForm.subject}
                  onChange={(e) => setTicketForm((f) => ({ ...f, subject: e.target.value }))}
                  placeholder="e.g. Fare dispute on Trip #1234"
                  className="app-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-secondary mb-1">Category</label>
                  <select
                    value={ticketForm.category}
                    onChange={(e) => setTicketForm((f) => ({ ...f, category: e.target.value }))}
                    className="app-input w-full px-3 py-2 rounded-xl text-xs"
                  >
                    <option value="ride_issue">Ride Issue</option>
                    <option value="payment_issue">Payment / Wallet</option>
                    <option value="safety">Safety / Emergency</option>
                    <option value="account">Account Access</option>
                    <option value="app_crash">Technical / Bug</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-secondary mb-1">Priority</label>
                  <select
                    value={ticketForm.priority}
                    onChange={(e) => setTicketForm((f) => ({ ...f, priority: e.target.value }))}
                    className="app-input w-full px-3 py-2 rounded-xl text-xs"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High / Urgent</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-secondary mb-1">Description *</label>
                <textarea
                  value={ticketForm.description}
                  onChange={(e) => setTicketForm((f) => ({ ...f, description: e.target.value }))}
                  rows={3}
                  placeholder="Describe the problem details..."
                  className="app-input w-full p-3 rounded-xl text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setNewTicketOpen(false)}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={createLoading || !ticketForm.subject || !ticketForm.description}
                onClick={handleCreateTicket}
                className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl shadow-soft disabled:opacity-40"
              >
                {createLoading ? 'Creating...' : 'Create Ticket'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Agent Modal */}
      {assignOpen && (
        <div className="app-modal-backdrop" onClick={() => setAssignOpen(false)}>
          <div className="app-modal max-w-sm p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <h3 className="text-base font-bold text-on-surface">Assign Support Agent</h3>
              <button
                type="button"
                onClick={() => setAssignOpen(false)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            {adminsLoading ? (
              <div className="py-6 flex justify-center">
                <div className="w-6 h-6 border-2 border-primary border-t-transparent animate-spin rounded-full" />
              </div>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto custom-scrollbar">
                {admins.map((adm) => (
                  <div
                    key={adm.id}
                    onClick={() => setSelectedAdminId(adm.id)}
                    className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${
                      selectedAdminId === adm.id
                        ? 'border-primary bg-primary text-white font-bold'
                        : 'border-outline-variant/60 bg-surface-container-low hover:bg-surface text-on-surface'
                    }`}
                  >
                    <span className="text-xs">{adm.name}</span>
                    <span className="text-[10px] opacity-75 capitalize">{formatRole(adm.role)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setAssignOpen(false)}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={assignLoading || !selectedAdminId}
                onClick={handleAssign}
                className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl shadow-soft disabled:opacity-40"
              >
                {assignLoading ? 'Assigning...' : 'Confirm Assignment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
