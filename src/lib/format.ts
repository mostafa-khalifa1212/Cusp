export const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '–')
export const share = (a: number, b: number) => (b ? Math.min(100, (100 * a) / b) : 0)
/** 48 s, or 1:12 past a minute */
export const secs = (ms: number | null) => {
  if (ms == null) return '–'
  const s = Math.round(ms / 1000)
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
export const hours = (ms: number) => {
  const m = Math.round(ms / 60000)
  return m < 60 ? `${m} min` : `${(ms / 36e5).toFixed(1)} h`
}
export const clock = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`
}
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`
export const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
/** Calendar days are plain YYYY-MM-DD strings from the database, already on Cairo time. */
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
export const dayName = (day: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' })
/** How long ago, for times in the past */
export const ago = (iso: string | null) => {
  if (!iso) return 'never'
  const m = Math.floor((Date.now() - Date.parse(iso)) / 60000)
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : m < 10080 ? plural(Math.floor(m / 1440), 'day') + ' ago' : stamp(iso)
}
export const stamp = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Africa/Cairo' })
/** Marks can be parts of one, such as 7.5 */
export const num = (n: number) => String(Math.round(n * 10) / 10)
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
