import Icon from './Icon'

function getWhatsAppNumber(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.length === 10) return `91${digits}`
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`
  return digits.length >= 11 && digits.length <= 15 ? digits : ''
}

export default function WhatsAppLink({ phone, recipientName = 'contact' }) {
  const number = getWhatsAppNumber(phone)
  if (!number) return null

  return (
    <a
      href={`https://wa.me/${number}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open WhatsApp chat with ${recipientName}`}
      title={`Message ${recipientName} on WhatsApp`}
      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-500/15 dark:text-emerald-400"
    >
      <Icon name="chat" size={13} />
      <span>WhatsApp</span>
    </a>
  )
}
