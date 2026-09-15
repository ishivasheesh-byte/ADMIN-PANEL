import { useEffect, useMemo, useState } from 'react'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import api from '../lib/api'

const number = (value) => value === null || value === undefined || value === '' ? '—' : new Intl.NumberFormat('en-IN').format(Number(value))
const payload = (response) => response.data?.data ?? response.data

function useResource(path, refresh = 0) {
  const [state, setState] = useState({ loading: true, data: null, error: '' })
  useEffect(() => {
    let active = true
    setState({ loading: true, data: null, error: '' })
    api.get(path).then((response) => active && setState({ loading: false, data: payload(response), error: '' }))
      .catch((error) => active && setState({ loading: false, data: null, error: error.response?.data?.message || 'Unable to load Coins data.' }))
    return () => { active = false }
  }, [path, refresh])
  return state
}

function extractRows(data) {
  if (Array.isArray(data)) return data
  return data?.rows || data?.items || data?.results || data?.accounts || data?.events || []
}

function Section({ title, description, actions, children }) {
  return <section className="app-card p-4 sm:p-5 lg:p-6">
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><h2 className="text-lg font-bold text-on-surface">{title}</h2>{description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{description}</p>}</div>
      {actions}
    </div>
    {children}
  </section>
}

function Feedback({ resource, empty = 'No records available.' }) {
  if (resource.loading) return <div className="py-8 text-center text-sm text-slate-500">Loading…</div>
  if (resource.error) return <div className="py-8 text-center text-sm text-red-600">{resource.error}</div>
  return null
}

function Toolbar({ value, onChange, placeholder = 'Search…', children }) {
  return <div className="mb-4 flex flex-col gap-3 sm:flex-row">
    <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="app-input min-w-0 flex-1" />
    {children}
  </div>
}

function Table({ columns, rows, onRowClick }) {
  return <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="text-xs uppercase tracking-[0.12em] text-slate-500"><tr>{columns.map(([label]) => <th key={label} className="px-3 py-3">{label}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={row.id || index} onClick={() => onRowClick?.(row)} className={`border-t border-outline-variant/60 ${onRowClick ? 'cursor-pointer hover:bg-surface-container/60' : ''}`}>{columns.map(([label, key], columnIndex) => <td key={label} className={`px-3 py-3 ${columnIndex === 0 ? 'font-semibold text-on-surface' : 'text-slate-600 dark:text-slate-400'}`}>{key === 'status' ? <StatusBadge status={row.status} /> : number(row[key])}</td>)}</tr>)}</tbody></table></div>
}

function Page({ title, description, icon, children, actions }) {
  return <main className="app-page max-w-[1800px] mx-auto space-y-6 px-4 py-5 sm:px-6 lg:px-8 lg:py-6"><PageHeader title={title} description={description} icon={icon} actions={actions} />{children}</main>
}

function Form({ kind, initial, onDone, onCancel }) {
  const [form, setForm] = useState(initial || {})
  const [error, setError] = useState('')
  const editing = Boolean(initial?.id)
  const fields = kind === 'levels'
    ? [['code', 'Code'], ['name', 'Display name'], ['minLifetimeEarned', 'Minimum lifetime earned'], ['maxLifetimeEarned', 'Maximum lifetime earned']]
    : kind === 'rules'
      ? [['code', 'Code'], ['name', 'Name'], ['eventKey', 'Event key'], ['audience', 'Audience (customer/driver/both)'], ['fixedCoinAmount', 'Fixed coin amount'], ['dailyLimit', 'Daily limit'], ['monthlyLimit', 'Monthly limit']]
      : [['code', 'Code'], ['name', 'Name'], ['audience', 'Audience (customer/driver/both)'], ['coinCost', 'Coin cost'], ['inventoryCap', 'Inventory cap']]
  const submit = async (event) => {
    event.preventDefault()
    setError('')
    const body = { ...form }
    for (const key of ['minLifetimeEarned', 'maxLifetimeEarned', 'fixedCoinAmount', 'dailyLimit', 'monthlyLimit', 'coinCost', 'inventoryCap']) {
      if (body[key] === '') body[key] = null
      else if (body[key] !== undefined && body[key] !== null) body[key] = Number(body[key])
    }
    try {
      const response = editing ? await api.patch(`/coins/${kind}/${form.id}`, body) : await api.post(`/coins/${kind}`, body)
      onDone(payload(response))
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to save Coins configuration.')
    }
  }
  return <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
    {fields.map(([key, label]) => <label key={key} className="text-sm font-medium text-on-surface">{label}<input required={!['maxLifetimeEarned', 'dailyLimit', 'monthlyLimit', 'inventoryCap'].includes(key)} type={key.includes('Amount') || key.includes('Limit') || key.includes('Cost') || key.includes('Earned') || key === 'inventoryCap' ? 'number' : 'text'} value={form[key] ?? ''} onChange={(event) => setForm({ ...form, [key]: event.target.value })} className="app-input mt-1 w-full" /></label>)}
    {error && <p className="sm:col-span-2 text-sm text-red-600">{error}</p>}
    <div className="sm:col-span-2 flex gap-2"><button className="app-button app-button-primary px-4 py-2" type="submit">{editing ? 'Save changes' : 'Create'}</button><button className="app-button app-button-secondary px-4 py-2" type="button" onClick={onCancel}>Cancel</button></div>
  </form>
}

function ConfigPage({ kind, title, description, icon, columns }) {
  const [refresh, setRefresh] = useState(0)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState(null)
  const resource = useResource(`/coins/${kind}`, refresh)
  const rows = useMemo(() => extractRows(resource.data).filter((row) => JSON.stringify(row).toLowerCase().includes(search.toLowerCase())), [resource.data, search])
  return <Page title={title} description={description} icon={icon} actions={!editing && <button className="app-button app-button-primary px-4 py-2" onClick={() => setEditing({})}>Create</button>}>
    <Section title={editing ? `${editing.id ? 'Edit' : 'Create'} ${title.replace(/s$/, '')}` : title}>
      {editing ? <Form kind={kind} initial={editing} onCancel={() => setEditing(null)} onDone={() => { setEditing(null); setRefresh((value) => value + 1) }} /> : <><Toolbar value={search} onChange={setSearch} placeholder={`Search ${title.toLowerCase()}…`} /><Feedback resource />{!resource.loading && !resource.error && (rows.length ? <Table rows={rows} columns={columns} onRowClick={setEditing} /> : <div className="py-8 text-center text-sm text-slate-500">No matching records.</div>)}</>}
    </Section>
  </Page>
}

export function CoinsDashboardPage() {
  const resource = useResource('/coins/dashboard')
  const data = resource.data || {}
  const cards = [['Coins issued', 'totalCoinsIssued', 'monetization_on'], ['Coins held', 'totalCoinsHeld', 'savings'], ['Coins redeemed', 'totalCoinsRedeemed', 'redeem'], ['Coins expired', 'totalCoinsExpired', 'timer_off'], ['Customer accounts', 'customerCoins', 'group'], ['Driver accounts', 'driverCoins', 'directions_car'], ['Active accounts', 'activeCoinUsers', 'person'], ['Redemptions', 'totalRedemptions', 'local_offer']]
  return <Page title="Coins Dashboard" description="Platform-level reward and account analytics." icon="currency_rupee"><Feedback resource /><div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label, key, icon]) => <StatCard key={key} label={label} value={number(data[key])} sub="Coins API" icon={icon} iconBg="bg-surface-container text-secondary" info="Coins are loyalty units, not money." />)}</div></Page>
}

export function CustomerCoinsPage() { return <Accounts audience="customer" /> }
export function DriverCoinsPage() { return <Accounts audience="driver" /> }
function Accounts({ audience }) {
  const [search, setSearch] = useState('')
  const [detail, setDetail] = useState(null)
  const resource = useResource(`/coins/accounts/${audience}`)
  const rows = extractRows(resource.data).filter((row) => JSON.stringify(row).toLowerCase().includes(search.toLowerCase()))
  const detailResource = useResource(detail ? `/coins/accounts/${detail.id}` : '/coins/accounts', detail?.id)
  const ledgerResource = useResource(detail ? `/coins/accounts/${detail.id}/ledger` : '/coins/accounts', detail?.id)
  return <Page title={`${audience === 'customer' ? 'Customer' : 'Driver'} Coins`} description="Account balances and immutable ledger history." icon={audience === 'customer' ? 'group' : 'directions_car'}><Section title="Accounts"><Toolbar value={search} onChange={setSearch} placeholder="Search account ID or owner…" /><Feedback resource />{!resource.loading && !resource.error && <Table rows={rows} columns={[['Owner', 'ownerType'], ['Account', 'id'], ['Balance', 'currentBalance'], ['Lifetime earned', 'lifetimeEarned'], ['Status', 'status']]} onRowClick={setDetail} />}</Section>{detail && <Section title="Account detail" actions={<button className="app-button app-button-secondary px-3 py-2" onClick={() => setDetail(null)}>Close</button>}><Feedback resource={detailResource} />{detailResource.data && <div className="grid gap-3 sm:grid-cols-4 text-sm"><div>Owner: <b>{detailResource.data.ownerType}</b></div><div>Balance: <b>{number(detailResource.data.currentBalance)}</b></div><div>Earned: <b>{number(detailResource.data.lifetimeEarned)}</b></div><div>Redeemed: <b>{number(detailResource.data.lifetimeRedeemed)}</b></div></div>}<h3 className="mt-6 mb-2 font-semibold">Ledger</h3><Feedback resource={ledgerResource} />{ledgerResource.data && <Table rows={extractRows(ledgerResource.data)} columns={[['Type', 'entryType'], ['Amount', 'amount'], ['Before', 'balanceBefore'], ['After', 'balanceAfter'], ['Reference', 'referenceId']]} />}</Section>}</Page>
}

export function CoinRulesPage() { return <ConfigPage kind="rules" title="Coin Rules" description="Create and maintain rule configuration." icon="rule" columns={[['Name', 'name'], ['Audience', 'audience'], ['Amount', 'fixedCoinAmount'], ['Status', 'isEnabled']]} /> }
export function LevelsPage() { return <ConfigPage kind="levels" title="Levels" description="Create and maintain qualification levels." icon="military_tech" columns={[['Name', 'name'], ['Minimum earned', 'minLifetimeEarned'], ['Status', 'status']]} /> }
export function BenefitsRewardsPage() { return <ConfigPage kind="rewards" title="Benefits & Rewards" description="Create and maintain non-cash reward catalog entries." icon="local_offer" columns={[['Name', 'name'], ['Audience', 'audience'], ['Cost', 'coinCost'], ['Status', 'status']]} /> }

export function RedemptionsPage() {
  const [refresh, setRefresh] = useState(0)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const resource = useResource('/coins/redemptions', refresh)
  const rows = extractRows(resource.data).filter((row) => JSON.stringify(row).toLowerCase().includes(search.toLowerCase()))
  const update = async (row, status) => { await api.patch(`/coins/redemptions/${row.id}/status`, { status }); setRefresh((value) => value + 1); setSelected({ ...row, status }) }
  return <Page title="Redemptions" description="Review and manage reward redemption lifecycle status." icon="redeem"><Section title="Redemption queue"><Toolbar value={search} onChange={setSearch} placeholder="Search redemption…" /><Feedback resource />{!resource.loading && !resource.error && <Table rows={rows} columns={[['Key', 'redemptionKey'], ['Account', 'accountId'], ['Reward', 'rewardId'], ['Amount', 'requestedAmount'], ['Status', 'status']]} onRowClick={setSelected} />}{rows.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{rows.slice(0, 5).map((row) => <div key={row.id} className="flex items-center gap-2 text-xs"><span>{row.redemptionKey}</span><select value={row.status} onChange={(event) => update(row, event.target.value)} className="app-input py-1"><option value="requested">requested</option><option value="approved">approved</option><option value="rejected">rejected</option><option value="fulfilled">fulfilled</option><option value="cancelled">cancelled</option><option value="failed">failed</option></select></div>)}</div>}</Section>{selected && <Section title="Redemption detail" actions={<button className="app-button app-button-secondary px-3 py-2" onClick={() => setSelected(null)}>Close</button>}><div className="grid gap-3 text-sm sm:grid-cols-3"><div>Key: <b>{selected.redemptionKey}</b></div><div>Account: <b>{selected.accountId}</b></div><div>Reward: <b>{selected.rewardId}</b></div><div>Requested amount: <b>{number(selected.requestedAmount)}</b></div><div>Requester: <b>{selected.requesterType}:{selected.requesterId}</b></div><div>Status: <StatusBadge status={selected.status} /></div><div className="sm:col-span-3">Metadata: <pre className="mt-1 overflow-auto rounded-lg bg-surface-container p-3 text-xs">{JSON.stringify(selected.metadata || {}, null, 2)}</pre></div></div></Section>}</Page>
}

export function FraudAbusePage() { return <Page title="Fraud & Abuse" description="This surface is not available in the approved Coins schema." icon="security"><Section title="Unavailable"><div className="py-8 text-center text-sm text-slate-500">No fraud data source is configured.</div></Section></Page> }

export function CoinLedgerPage() { return <Ledger title="Coin Ledger" path="/coins/ledger" /> }
export function CoinAnalyticsPage() { const resource = useResource('/coins/analytics'); return <Page title="Coin Analytics" description="Ledger-derived analytics." icon="analytics"><Section title="Analytics"><Feedback resource />{resource.data && <Table rows={extractRows(resource.data)} columns={[['Event key', 'eventKey'], ['Entries', 'entries'], ['Issued', 'issued'], ['Deducted', 'deducted']]} />}</Section></Page> }
function Ledger({ title, path }) {
  const [search, setSearch] = useState('')
  const resource = useResource(path)
  const rows = extractRows(resource.data).filter((row) => JSON.stringify(row).toLowerCase().includes(search.toLowerCase()))
  return <Page title={title} description="Immutable Coins ledger entries." icon="receipt_long"><Section title="Ledger entries"><Toolbar value={search} onChange={setSearch} placeholder="Search event, source or reference…" /><Feedback resource />{!resource.loading && !resource.error && <Table rows={rows} columns={[['Type', 'entryType'], ['Amount', 'amount'], ['Before', 'balanceBefore'], ['After', 'balanceAfter'], ['Source', 'source'], ['Reference', 'referenceId']]} />}</Section></Page>
}

export function ManualAdjustmentsPage() { return <Page title="Manual Adjustments" description="Direct balance adjustment UI is intentionally unavailable." icon="edit_note"><Section title="Unavailable"><div className="py-8 text-center text-sm text-slate-500">Use approved future workflows; no direct ledger insertion is exposed here.</div></Section></Page> }
export default CoinsDashboardPage
