import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'

const unwrap = (response) => response?.data?.data ?? response?.data ?? {}
const when = (value) => value ? new Date(value).toLocaleString() : ''

export default function ChatInbox() {
  const { admin } = useAuth()
  const [conversations, setConversations] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [history, setHistory] = useState({ conversation: null, messages: [] })
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [error, setError] = useState('')

  const selected = useMemo(() => conversations.find((item) => item.id === selectedId) || history.conversation, [conversations, selectedId, history.conversation])

  const loadConversations = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true)
    try {
      const response = await api.get('/admin/chat/conversations')
      const data = unwrap(response)
      const rows = Array.isArray(data) ? data : data.conversations || []
      setConversations(rows)
      setError('')
      if (selectedId && !rows.some((item) => item.id === selectedId) && history.conversation?.status !== 'closed') {
        setSelectedId('')
        setHistory({ conversation: null, messages: [] })
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Could not load support chats.')
    } finally {
      if (!quiet) setLoading(false)
    }
  }, [selectedId, history.conversation?.status])

  const loadHistory = useCallback(async (id, quiet = false) => {
    if (!id) return
    if (!quiet) setDetailLoading(true)
    try {
      const response = await api.get(`/admin/chat/${encodeURIComponent(id)}/history`)
      const data = unwrap(response)
      setHistory({ conversation: data.conversation || null, messages: data.messages || [] })
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Could not load conversation history.')
    } finally {
      if (!quiet) setDetailLoading(false)
    }
  }, [])

  useEffect(() => { loadConversations() }, [loadConversations])
  useEffect(() => {
    const timer = window.setInterval(() => loadConversations(true), 10000)
    return () => window.clearInterval(timer)
  }, [loadConversations])
  useEffect(() => {
    if (!selectedId) return undefined
    loadHistory(selectedId)
    const timer = window.setInterval(() => loadHistory(selectedId, true), 5000)
    return () => window.clearInterval(timer)
  }, [selectedId, loadHistory])

  const runAction = async (action) => {
    if (!selectedId || actionLoading) return
    setActionLoading(true)
    setError('')
    try {
      await action()
      await Promise.all([loadHistory(selectedId, true), loadConversations(true)])
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Chat action failed.')
    } finally {
      setActionLoading(false)
    }
  }

  const assign = () => runAction(() => api.post(`/admin/chat/${encodeURIComponent(selectedId)}/assign`))
  const send = (event) => {
    event.preventDefault()
    const message = draft.trim()
    if (!message) return
    runAction(async () => {
      await api.post(`/admin/chat/${encodeURIComponent(selectedId)}/message`, { message })
      setDraft('')
    })
  }
  const close = () => runAction(() => api.post(`/admin/chat/${encodeURIComponent(selectedId)}/close`))

  const isAssignedToMe = Boolean(admin?.id && history.conversation?.assigned_agent_id === admin.id)
  const canReply = selected?.status === 'agent_active' && history.conversation?.status === 'agent_active' && isAssignedToMe

  return (
    <main className="app-page mx-auto max-w-[1800px] space-y-5 px-4 py-5 sm:px-6 lg:px-8 xl:px-10">
      <PageHeader title="AI Chat Support" description="Accept conversations escalated from the chatbot, reply to customers and drivers, and close resolved chats." icon="support_agent" />
      {error && <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <div className="grid min-h-[620px] grid-cols-1 gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <section className="app-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-outline-variant/60 px-4 py-3">
            <div><h2 className="font-bold text-on-surface">Handoff queue</h2><p className="text-xs text-secondary">Pending and active chats</p></div>
            <button type="button" onClick={() => loadConversations()} aria-label="Refresh chats" className="rounded-lg p-2 text-secondary hover:bg-surface-container"><Icon name="refresh" size={18} /></button>
          </div>
          {loading ? <div className="p-5 text-sm text-secondary">Loading conversations…</div> : conversations.length === 0 ? <div className="p-5"><EmptyState icon="forum" title="No chats waiting" description="Chats handed off from the AI assistant will appear here." /></div> : (
            <div className="max-h-[72vh] overflow-y-auto divide-y divide-outline-variant/50">
              {conversations.map((conversation) => (
                <button key={conversation.id} type="button" onClick={() => { setSelectedId(conversation.id); setError('') }} className={`w-full p-4 text-left transition hover:bg-surface-container-low ${selectedId === conversation.id ? 'bg-primary/5' : ''}`}>
                  <div className="flex items-start justify-between gap-3"><span className="truncate font-semibold text-on-surface">{conversation.user_name || `${conversation.user_type === 'driver' ? 'Driver' : 'Customer'} #${conversation.user_id}`}</span><span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${conversation.status === 'pending_support' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'}`}>{conversation.status === 'pending_support' ? 'Waiting' : 'Active'}</span></div>
                  <p className="mt-1 truncate text-xs text-secondary">{conversation.user_type} · {conversation.user_phone || `ID ${conversation.user_id}`}</p>
                  {conversation.escalation_reason && <p className="mt-2 line-clamp-2 text-xs text-on-surface-variant">{conversation.escalation_reason}</p>}
                  <p className="mt-2 text-[11px] text-secondary">Updated {when(conversation.updated_at)}</p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="app-card flex min-h-[620px] flex-col overflow-hidden">
          {!selectedId ? <div className="m-auto p-6"><EmptyState icon="forum" title="Select a conversation" description="Choose an escalated chat to view its history and respond." /></div> : <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/60 px-4 py-3 sm:px-5">
              <div><h2 className="font-bold text-on-surface">{selected?.user_name || `${selected?.user_type === 'driver' ? 'Driver' : 'Customer'} #${selected?.user_id}`}</h2><p className="text-xs text-secondary">{selected?.user_type} · {selected?.user_phone || `ID ${selected?.user_id}`} · {selected?.status?.replaceAll('_', ' ')}</p></div>
              <div className="flex gap-2">
                {selected?.status === 'pending_support' && <button type="button" disabled={actionLoading} onClick={assign} className="app-button app-button-primary rounded-xl px-3 py-2 text-xs font-bold">{actionLoading ? 'Accepting…' : 'Accept chat'}</button>}
                {canReply && <button type="button" disabled={actionLoading} onClick={close} className="app-button rounded-xl border border-outline-variant px-3 py-2 text-xs font-bold text-on-surface">Close chat</button>}
              </div>
            </div>
            {selected?.escalation_reason && <div className="border-b border-outline-variant/50 bg-amber-50 px-5 py-2 text-xs text-amber-900">Handoff reason: {selected.escalation_reason}</div>}
            <div className="flex-1 space-y-3 overflow-y-auto bg-surface-container-low/40 p-4 sm:p-5">
              {detailLoading ? <p className="text-sm text-secondary">Loading messages…</p> : history.messages.length === 0 ? <p className="text-center text-sm text-secondary">No messages in this conversation yet.</p> : history.messages.map((message) => (
                <div key={message.id} className={`flex ${message.sender_type === 'agent' ? 'justify-end' : 'justify-start'}`}>
                  <article className={`max-w-[85%] rounded-2xl px-4 py-3 ${message.sender_type === 'agent' ? 'bg-primary text-on-primary' : message.sender_type === 'system' ? 'border border-outline-variant bg-surface text-secondary' : 'bg-surface-container text-on-surface'}`}>
                    <p className="mb-1 text-[10px] font-bold uppercase opacity-75">{message.sender_type === 'agent' ? 'You' : message.sender_type}</p><p className="whitespace-pre-wrap break-words text-sm">{message.message}</p><time className="mt-2 block text-right text-[10px] opacity-70">{when(message.created_at)}</time>
                  </article>
                </div>
              ))}
            </div>
            {canReply ? <form onSubmit={send} className="flex gap-2 border-t border-outline-variant/60 p-3 sm:p-4"><textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={4000} rows={2} placeholder="Write a reply…" className="app-input min-h-12 flex-1 resize-y rounded-xl px-3 py-2 text-sm" /><button type="submit" disabled={actionLoading || !draft.trim()} className="app-button app-button-primary self-end rounded-xl px-4 py-2.5 text-xs font-bold">Send</button></form> : selected?.status === 'agent_active' ? <p className="border-t border-outline-variant/60 p-4 text-center text-xs text-secondary">This chat is assigned to another support agent.</p> : selected?.status === 'closed' ? <p className="border-t border-outline-variant/60 p-4 text-center text-xs text-secondary">This conversation is closed.</p> : null}
          </>}
        </section>
      </div>
    </main>
  )
}
