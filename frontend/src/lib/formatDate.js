const TIME_FORMATS = {
  '12h': { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true },
  '24h': { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false },
  '12h-nosec': { hour: 'numeric', minute: '2-digit', hour12: true },
  '24h-nosec': { hour: '2-digit', minute: '2-digit', hour12: false },
}

const DATE_FORMATS = {
  'dd/mm/yyyy': { day: '2-digit', month: '2-digit', year: 'numeric' },
  'mm/dd/yyyy': { day: '2-digit', month: '2-digit', year: 'numeric' },
  'yyyy-mm-dd': { day: '2-digit', month: '2-digit', year: 'numeric' },
  'dd-MMM-yyyy': { day: 'numeric', month: 'short', year: 'numeric' },
  'dd MMMM yyyy': { day: 'numeric', month: 'long', year: 'numeric' },
}

const DATE_ORDERS = {
  'dd/mm/yyyy': 'dmy',
  'mm/dd/yyyy': 'mdy',
  'yyyy-mm-dd': 'ymd',
  'dd-MMM-yyyy': 'dmy',
  'dd MMMM yyyy': 'dmy',
}

function getDateSeparator(fmt) {
  if (fmt === 'yyyy-mm-dd') return '-'
  if (fmt === 'mm/dd/yyyy') return '/'
  return '/'
}

function formatDateString(date, formatKey) {
  const sep = getDateSeparator(formatKey)
  const d = date
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  const monthsLong = ['January','February','March','April','May','June','July','August','September','October','November','December']
  const MMM = months[d.getMonth()]
  const MMMM = monthsLong[d.getMonth()]

  const order = DATE_ORDERS[formatKey] || 'dmy'
  if (formatKey === 'dd-MMM-yyyy') return `${d.getDate()} ${MMM} ${yyyy}`
  if (formatKey === 'dd MMMM yyyy') return `${d.getDate()} ${MMMM} ${yyyy}`
  if (order === 'ymd') return `${yyyy}${sep}${mm}${sep}${dd}`
  if (order === 'mdy') return `${mm}${sep}${dd}${sep}${yyyy}`
  return `${dd}${sep}${mm}${sep}${yyyy}`
}

export function formatTime(date, timeFormat = getStoredTimeFormat()) {
  const opts = TIME_FORMATS[timeFormat] || TIME_FORMATS['12h']
  return date.toLocaleTimeString('en-US', opts)
}

export function formatDate(date, dateFormat = getStoredDateFormat()) {
  return formatDateString(date, dateFormat)
}

export function formatDateTime(date, timeFormat = getStoredTimeFormat(), dateFormat = getStoredDateFormat()) {
  return `${formatDate(date, dateFormat)} ${formatTime(date, timeFormat)}`
}

export function getTimeFormatOptions() {
  return [
    { value: '12h', label: '12-hour (1:30:45 PM)' },
    { value: '24h', label: '24-hour (13:30:45)' },
    { value: '12h-nosec', label: '12-hour (1:30 PM)' },
    { value: '24h-nosec', label: '24-hour (13:30)' },
  ]
}

export function getDateFormatOptions() {
  return [
    { value: 'dd/mm/yyyy', label: 'DD/MM/YYYY' },
    { value: 'mm/dd/yyyy', label: 'MM/DD/YYYY' },
    { value: 'yyyy-mm-dd', label: 'YYYY-MM-DD' },
    { value: 'dd-MMM-yyyy', label: '15 Jan 2026' },
    { value: 'dd MMMM yyyy', label: '15 January 2026' },
  ]
}

export const DEFAULT_TIME_FORMAT = '12h'
export const DEFAULT_DATE_FORMAT = 'dd/mm/yyyy'

export function getStoredTimeFormat() {
  return localStorage.getItem('torkk_time_format') || DEFAULT_TIME_FORMAT
}

export function getStoredDateFormat() {
  return localStorage.getItem('torkk_date_format') || DEFAULT_DATE_FORMAT
}

export function setStoredTimeFormat(fmt) {
  localStorage.setItem('torkk_time_format', fmt)
}

export function setStoredDateFormat(fmt) {
  localStorage.setItem('torkk_date_format', fmt)
}
