import 'server-only'
import { createHmac } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL } from './supabase/env'

/**
 * Messages the site sends by itself. Everything here is optional: without its settings (see SETUP.md) it stays quiet.
 *   SUPABASE_SECRET_KEY               notifications, and finding out who the admins are
 *   GMAIL_USER, GMAIL_APP_PASSWORD    email to admins, and about party messages
 */
const KEY = process.env.SUPABASE_SECRET_KEY
export const pushReady = Boolean(KEY && SUPABASE_URL)
const HOST = process.env.VERCEL_PROJECT_PRODUCTION_URL
export const SITE_URL = HOST ? `https://${HOST}` : 'http://localhost:3000'

const db = () => createClient(SUPABASE_URL, KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
/** Calls a function that only the server may use. */
export async function serverCall<T>(fn: string, args?: object): Promise<T> {
  const { data, error } = await db().rpc(fn, args)
  if (error) throw new Error(`${fn}: ${error.message}`)
  return data as T
}

const smtp = process.env.SMTP_URL, user = process.env.GMAIL_USER, pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '')
export const mailReady = pushReady && Boolean(smtp || (user && pass))
const from = `Cusp <${user ?? 'cusp@localhost'}>`
const post = async () => { const { createTransport } = await import('nodemailer'); return smtp ? createTransport(smtp) : createTransport({ service: 'gmail', auth: { user, pass } }) }
async function mail(to: string[], subject: string, text: string) {
  if (!to.length || !mailReady) return
  await (await post()).sendMail({ from, to: from, bcc: to, subject: subject.replace(/\s+/g, ' ').slice(0, 150), text })
}

type Keys = { publicKey: string; privateKey: string }
const webpush = async () => { const m = await import('web-push'); return m.default ?? m }
/** The pair that signs notifications. Made once, then kept in the database. */
export async function pushKeys() {
  return (await serverCall<Keys | null>('server_push_keys')) ?? serverCall<Keys>('server_push_keys', { p_new: (await webpush()).generateVAPIDKeys() })
}
export type Note = { title: string; body: string; url: string; tag?: string }
type Device = { user: string; endpoint: string; keys: { p256dh: string; auth: string } }
/** Sends to every device of these people. `note` may differ from person to person. */
export async function push(users: string[], note: Note | ((user: string) => Note)) {
  if (!pushReady || !users.length) return 0
  const devices = await serverCall<Device[]>('server_devices', { p_users: users })
  if (!devices.length) return 0
  const [w, keys] = await Promise.all([webpush(), pushKeys()])
  const gone: string[] = []; let sent = 0
  for (let i = 0; i < devices.length; i += 50) await Promise.all(devices.slice(i, i + 50).map(async (d) => {
    try {
      await w.sendNotification({ endpoint: d.endpoint, keys: d.keys }, JSON.stringify(typeof note === 'function' ? note(d.user) : note), { TTL: 86400, timeout: 10_000, vapidDetails: { subject: SITE_URL.startsWith('https') ? SITE_URL : 'https://example.com', ...keys } })
      sent++
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) gone.push(d.endpoint) // the app was removed, or they said no
      else console.error('push', code, (e as Error).message)
    }
  }))
  if (gone.length) await serverCall('server_drop_devices', { p_endpoints: gone })
  return sent
}

/** Email and notification for the people who run the site. Never throws: an alert must not break what caused it. */
export async function alertStaff(ownersOnly: boolean, note: Note, details = '') {
  if (!pushReady) return
  try {
    const staff = await serverCall<{ id: string; email: string }[]>('server_staff', { p_owners_only: ownersOnly })
    const jobs = await Promise.allSettled([mail(staff.map((s) => s.email), note.title, `${note.body}\n\n${details ? `${details}\n\n` : ''}${SITE_URL}${note.url}\n`), push(staff.map((s) => s.id), note)])
    for (const j of jobs) if (j.status === 'rejected') console.error('alert', j.reason)
  } catch (e) { console.error('alert', e) }
}
export const alertError = (message: string, detail: string, path: string) =>
  alertStaff(true, { title: 'Cusp: something broke', body: message.slice(0, 200), url: '/admin#errors', tag: 'error' }, `Page: ${path}\n\n${detail.slice(0, 3000)}`)

export const quietKey = (id: string) => createHmac('sha256', KEY!).update(`quiet ${id}`).digest('hex').slice(0, 32)
// Names are written by students, so nothing in them may turn into a link.
const plain = (s: string) => s.replace(/[^\p{L}\p{M}\p{N} '’-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40)
/** Email to party members who are away and have no phone notifications. The database picks them, so a busy chat is one email. */
export async function mailParty(message: string | number, party: string, partyId: string, by: string) {
  if (!mailReady) return
  const people = await serverCall<{ user: string; email: string }[]>('server_message_emails', { p_message: message })
  if (!people.length) return
  const t = await post(), who = plain(by) || 'Someone', name = plain(party) || 'your party'
  for (const p of people) {
    const stop = `${SITE_URL}/api/quiet?u=${p.user}&k=${quietKey(p.user)}`
    try {
      await t.sendMail({ from, to: p.email, subject: `${who} wrote in ${name}`, headers: { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
        text: `${who} sent a message in your study party, ${name}.\n\nRead it here:\n${SITE_URL}/parties/${partyId}\n\nYou won't get another email about this party until you have opened it.\n\nStop these emails:\n${stop}\n` })
    } catch (e) { console.error('party mail', (e as Error).message) }
  }
}
