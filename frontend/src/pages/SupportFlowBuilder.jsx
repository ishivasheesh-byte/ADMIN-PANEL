import { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import api from '../lib/api'

const categories = ['PARCEL', 'RIDE', 'PASS', 'COINS', 'SAFETY', 'GENERAL']
const blank = { category: 'PARCEL', title: '', messageText: '', isRoot: false, triggerKeywords: [], actionType: 'NONE', actionCategory: '', defaultPriority: 'HIGH', isActive: true, options: [] }
const inputClass = 'app-input w-full rounded-xl px-3 py-2.5 text-xs'

export default function SupportFlowBuilder() {
  const [category, setCategory] = useState('PARCEL')
  const [nodes, setNodes] = useState([])
  const [targetNodes, setTargetNodes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [notice, setNotice] = useState('')
  const [keywordText, setKeywordText] = useState('')

  const loadNodes = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const { data } = await api.get('/admin/support/flows/nodes')
      const allNodes = data.data || []
      setTargetNodes(allNodes)
      setNodes(allNodes.filter((node) => node.category === category))
    } catch { setError('Unable to load support flows. Check your connection and try again.') }
    finally { setLoading(false) }
  }, [category])

  useEffect(() => { loadNodes() }, [loadNodes])
  const targets = useMemo(() => targetNodes, [targetNodes])

  const startCreate = () => { setEditing({ ...blank, category }); setKeywordText('') }
  const startEdit = (node) => { setEditing({ ...blank, ...node }); setKeywordText((node.triggerKeywords || []).join(', ')) }
  const save = async (event) => {
    event.preventDefault(); if (!editing) return
    const payload = { ...editing, triggerKeywords: keywordText.split(',').map((value) => value.trim()).filter(Boolean) }
    setSaving(true); setNotice('')
    try {
      if (editing.id) await api.put(`/admin/support/flows/nodes/${editing.id}`, payload)
      else await api.post('/admin/support/flows/nodes', payload)
      setEditing(null); setNotice('Flow saved. Publish active flows to make this version live.'); await loadNodes()
    } catch (err) { setNotice(err.response?.data?.message || 'Could not save this flow.') }
    finally { setSaving(false) }
  }
  const deactivate = async (node) => {
    if (!window.confirm(`Deactivate “${node.title}”?`)) return
    try { await api.delete(`/admin/support/flows/nodes/${node.id}`); setNotice('Flow deactivated.'); await loadNodes() }
    catch (err) { setNotice(err.response?.data?.message || 'Could not deactivate this flow.') }
  }
  const publish = async () => {
    setPublishing(true); setNotice('')
    try { const { data } = await api.post('/admin/support/flows/publish'); setNotice(data.message || 'Active flows published.'); await loadNodes() }
    catch (err) { setNotice(err.response?.data?.message || 'Could not publish flows.') }
    finally { setPublishing(false) }
  }
  const updateOption = (index, key, value) => setEditing((current) => ({ ...current, options: current.options.map((option, i) => i === index ? { ...option, [key]: value } : option) }))

  return <main className="app-page px-4 sm:px-6 lg:px-8 xl:px-10 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
    <PageHeader title="Flow & FAQ Builder" description="Manage the questions, answers, and escalation paths customers see in support." icon="account_tree" actions={<div className="flex gap-2"><button onClick={loadNodes} className="app-button app-button-secondary px-3.5 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5"><Icon name="refresh" size={16}/>Refresh</button><button onClick={publish} disabled={publishing} className="app-button app-button-primary px-3.5 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5"><Icon name="publish" size={16}/>{publishing ? 'Publishing…' : 'Publish active flows'}</button></div>} />
    {notice && <div role="status" className="app-card px-4 py-3 text-xs text-secondary flex justify-between items-center">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><Icon name="close" size={16}/></button></div>}
    <div className="flex gap-2 overflow-x-auto border-b border-outline-variant/60">{categories.map((item) => <button key={item} onClick={() => setCategory(item)} className={`px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap ${category === item ? 'border-primary text-primary' : 'border-transparent text-secondary hover:text-on-surface'}`}>{item}</button>)}</div>
    <div className="flex justify-end"><button onClick={startCreate} className="app-button app-button-primary px-3.5 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5"><Icon name="add" size={17}/>Create new question</button></div>
    {loading ? <div className="app-card p-8 text-center text-xs text-secondary">Loading flows…</div> : error ? <div className="app-card p-8 text-center space-y-3 text-xs text-secondary">{error}<button onClick={loadNodes} className="app-button app-button-secondary px-4 py-2 rounded-xl">Retry</button></div> : nodes.length === 0 ? <EmptyState icon="account_tree" title="No flows in this category" description="Create the first question for this support category."/> : <div className="space-y-4">{nodes.map((node) => <article key={node.id} className="app-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><h2 className="font-bold text-on-surface">{node.title}</h2><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${node.isActive ? 'bg-emerald-500/10 text-emerald-700' : 'bg-surface-container text-secondary'}`}>{node.isActive ? 'Active' : 'Inactive'}</span>{node.isPublished && <span className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-blue-500/10 text-blue-700">Published</span>}</div><p className="mt-1 text-[10px] text-secondary">Node {node.id} · {node.category}{node.isRoot ? ' · Root topic' : ''}</p></div><div className="flex gap-2"><button onClick={() => startEdit(node)} className="app-button app-button-secondary px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"><Icon name="edit" size={14}/>Edit</button><button onClick={() => deactivate(node)} disabled={!node.isActive} className="app-button app-button-secondary px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 disabled:opacity-40"><Icon name="delete" size={14}/></button></div></div>
      <p className="text-xs text-secondary">Keywords: {(node.triggerKeywords || []).join(', ') || 'None'}</p><div className="rounded-xl bg-surface-container-low p-4 text-xs leading-relaxed whitespace-pre-line">{node.messageText}</div>
      {!!node.options?.length && <div className="flex flex-wrap gap-2">{node.options.map((option, index) => <span key={`${option.label}-${index}`} className="rounded-lg border border-outline-variant px-3 py-2 text-xs">{option.label} <span className="text-secondary">→ {option.nextNodeId || option.actionCode || 'No next step'}</span></span>)}</div>}
    </article>)}</div>}
    {editing && <div className="app-modal-backdrop" onClick={() => setEditing(null)}><form onSubmit={save} onClick={(event) => event.stopPropagation()} className="app-modal max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
      <div className="flex justify-between items-center border-b border-outline-variant/60 pb-3"><h2 className="font-bold text-on-surface">{editing.id ? 'Edit question' : 'Create question'}</h2><button type="button" onClick={() => setEditing(null)} className="text-secondary"><Icon name="close" size={18}/></button></div>
      <div className="grid sm:grid-cols-2 gap-4 text-xs"><label className="space-y-1.5"><span className="font-semibold text-secondary">Category</span><select className={inputClass} value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label><label className="space-y-1.5"><span className="font-semibold text-secondary">Internal title</span><input required className={inputClass} value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })}/></label>
      <label className="sm:col-span-2 space-y-1.5"><span className="font-semibold text-secondary">Bot message</span><textarea required rows={4} className={inputClass} value={editing.messageText} onChange={(e) => setEditing({ ...editing, messageText: e.target.value })}/></label><label className="sm:col-span-2 space-y-1.5"><span className="font-semibold text-secondary">Trigger keywords (comma separated)</span><input className={inputClass} value={keywordText} onChange={(e) => setKeywordText(e.target.value)} placeholder="parcel missing, marked delivered"/></label>
      <label className="space-y-1.5"><span className="font-semibold text-secondary">Action type</span><select className={inputClass} value={editing.actionType} onChange={(e) => setEditing({ ...editing, actionType: e.target.value })}>{['NONE','RAISE_TICKET','CALL_HELPLINE','RESOLVED'].map((action) => <option key={action}>{action}</option>)}</select></label>{editing.actionType === 'RAISE_TICKET' && <><label className="space-y-1.5"><span className="font-semibold text-secondary">Ticket sub-category</span><input className={inputClass} value={editing.actionCategory || ''} onChange={(e) => setEditing({ ...editing, actionCategory: e.target.value })}/></label><label className="space-y-1.5"><span className="font-semibold text-secondary">Default priority</span><select className={inputClass} value={editing.defaultPriority || 'HIGH'} onChange={(e) => setEditing({ ...editing, defaultPriority: e.target.value })}>{['LOW','MEDIUM','HIGH','CRITICAL'].map((p) => <option key={p}>{p}</option>)}</select></label></>}
      <div className="sm:col-span-2 flex flex-wrap gap-5"><label className="flex gap-2 items-center"><input type="checkbox" checked={editing.isRoot} onChange={(e) => setEditing({ ...editing, isRoot: e.target.checked })}/>Root topic</label><label className="flex gap-2 items-center"><input type="checkbox" checked={editing.isActive} onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}/>Active</label></div></div>
      <section className="space-y-3"><div className="flex items-center justify-between"><h3 className="font-bold text-xs text-on-surface">Clickable options</h3><button type="button" onClick={() => setEditing({ ...editing, options: [...editing.options, { label: '', nextNodeId: '', actionCode: '', isDestructive: false, displayOrder: editing.options.length + 1 }] })} className="app-button app-button-secondary px-3 py-1.5 rounded-lg text-xs font-semibold">+ Add option</button></div>
      {editing.options.map((option, index) => <div key={index} className="grid sm:grid-cols-2 gap-2 rounded-xl border border-outline-variant/60 p-3"><input aria-label="Option label" className={inputClass} placeholder="Button label" value={option.label} onChange={(e) => updateOption(index, 'label', e.target.value)}/><select aria-label="Next question" className={inputClass} value={option.nextNodeId || ''} onChange={(e) => updateOption(index, 'nextNodeId', e.target.value)}><option value="">No next question</option>{targets.filter((node) => node.id !== editing.id && (node.isActive || node.id === option.nextNodeId)).map((node) => <option key={node.id} value={node.id} disabled={!node.isActive}>{node.category} · {node.title}{node.isActive ? '' : ' (inactive — choose another)'}</option>)}</select><input className={inputClass} placeholder="Action code (optional)" value={option.actionCode || ''} onChange={(e) => updateOption(index, 'actionCode', e.target.value)}/><div className="flex items-center justify-between text-xs"><label className="flex gap-2 items-center"><input type="checkbox" checked={Boolean(option.isDestructive)} onChange={(e) => updateOption(index, 'isDestructive', e.target.checked)}/>Urgent / destructive</label><button type="button" onClick={() => setEditing({ ...editing, options: editing.options.filter((_, i) => i !== index) })} className="text-red-600">Remove</button></div></div>)}</section>
      <div className="flex justify-end gap-2 border-t border-outline-variant/60 pt-4"><button type="button" onClick={() => setEditing(null)} className="app-button app-button-secondary px-4 py-2 rounded-xl text-xs font-semibold">Cancel</button><button disabled={saving} className="app-button app-button-primary px-4 py-2 rounded-xl text-xs font-bold">{saving ? 'Saving…' : 'Save question'}</button></div>
    </form></div>}
  </main>
}
