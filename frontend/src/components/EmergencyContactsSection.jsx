import { useEffect, useState } from 'react'
import Icon from './Icon'
import api from '../lib/api'

export default function EmergencyContactsSection({ personType, personId }) {
  const [contacts, setContacts] = useState([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setFailed(false)
    api.get(`/${personType}/${personId}/emergency-contacts`)
      .then(({ data }) => { if (active) setContacts(data.data || data.contacts || []) })
      .catch(() => { if (active) setFailed(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [personType, personId])

  return (
    <section className="rounded-xl border border-outline-variant/60 bg-surface-container-low p-4">
      <div className="mb-3 flex items-center gap-2">
        <Icon name="health_and_safety" size={18} className="text-primary" />
        <h5 className="text-sm font-bold text-on-surface">Emergency Contacts</h5>
      </div>
      {loading ? (
        <p className="text-xs text-secondary">Loading contacts…</p>
      ) : failed ? (
        <p className="text-xs text-secondary">Emergency contacts could not be loaded.</p>
      ) : contacts.length === 0 ? (
        <p className="text-xs text-secondary">No emergency contacts on file.</p>
      ) : (
        <ul className="space-y-2">
          {contacts.map((contact, index) => (
            <li key={`${contact.phone}-${index}`} className="flex items-center justify-between gap-3 rounded-lg border border-outline-variant/50 bg-surface p-3 text-xs">
              <span className="min-w-0 truncate font-semibold text-on-surface">{contact.name || 'Emergency contact'}</span>
              <a className="shrink-0 font-mono font-medium text-primary hover:underline" href={`tel:${contact.phone}`}>{contact.phone || '—'}</a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
