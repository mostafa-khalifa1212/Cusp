'use client'
import { useRouter } from 'next/navigation'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { browser } from '@/lib/supabase/client'
import { Box } from './ui'

type Ask = globalThis.Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let ask: Ask | null = null
if (typeof window !== 'undefined') addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e as Ask; dispatchEvent(new Event('cusp-install')) })
const isApple = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

/** How to put Cusp on the home screen, written for the phone in your hand. */
export function InstallApp() {
  const [s, setS] = useState<'' | 'in' | 'ask' | 'apple' | 'menu'>('')
  useEffect(() => {
    const look = () => setS(installed() ? 'in' : ask ? 'ask' : isApple() ? 'apple' : 'menu')
    look(); addEventListener('cusp-install', look); return () => removeEventListener('cusp-install', look)
  }, [])
  if (!s || s === 'in') return null
  return <Box className="stack"><h2>Get the app</h2>
    {s === 'ask' ? <><p>Cusp opens from your home screen, in its own window. It takes almost no space.</p><div><button type="button" className="btn hot" onClick={async () => { if (!ask) return; await ask.prompt(); const { outcome } = await ask.userChoice; ask = null; setS(outcome === 'accepted' ? 'in' : 'menu') }}>Install Cusp</button></div></>
      : s === 'apple' ? <p>In Safari, tap the <b>Share</b> button, then <b>Add to Home Screen</b>. Open Cusp from there, and you can also turn on notifications.</p>
      : <p>Open your browser’s menu and choose <b>Install app</b> or <b>Add to home screen</b>.</p>}
  </Box>
}

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
type Prefs = { tell_reminders: boolean; tell_lectures: boolean; tell_messages: boolean }
const KINDS: [keyof Prefs, string, string][] = [['tell_reminders', 'Reminders', 'In the evening, if today’s questions are not done yet'], ['tell_lectures', 'New lectures', 'When questions for a new lecture are added'], ['tell_messages', 'Party messages', 'When someone writes in your party']]

export function Notifications({ id, prefs, email }: { id: string; prefs: Prefs; email?: boolean }) {
  const [mail, setMail] = useState(email)
  const [on, setOn] = useState<boolean | null>(null) // on this device
  const [p, setP] = useState(prefs)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [can, setCan] = useState(true)
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) { setCan(false); setOn(false); return }
    void navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()).then((x) => setOn(Boolean(x) && Notification.permission === 'granted'), () => setOn(false))
  }, [])
  const start = async () => {
    setBusy(true); setMsg('')
    try {
      if (await Notification.requestPermission() !== 'granted') { setMsg('Notifications are blocked. Allow them for this site in your browser’s settings, then try again.'); return }
      const k = await fetch('/api/device').then((r) => r.json())
      if (!k.key) { setMsg(k.error ?? 'That didn’t work. Try again.'); return }
      await navigator.serviceWorker.register('/sw.js')
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(k.key) })
      const r = await fetch('/api/device', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sub) })
      if (r.ok) setOn(true); else { await sub.unsubscribe(); setMsg((await r.json()).error) }
    } catch { setMsg('That didn’t work on this browser. Try Chrome, or install the app first.') } finally { setBusy(false) }
  }
  const stop = async () => { setBusy(true); setMsg(''); try { await forgetDevice(); setOn(false) } catch { setMsg('That didn’t work. Try again.') } setBusy(false) }
  const change = async (k: keyof Prefs, v: boolean) => {
    setP((x) => ({ ...x, [k]: v })); setMsg('')
    const { error } = await (await browser()).from('profiles').update({ [k]: v }).eq('id', id)
    if (error) { setP((x) => ({ ...x, [k]: !v })); setMsg('Not saved. Try again.') }
  }
  return <Box className="stack"><h2>Notifications</h2>
    {!can ? <p>{isApple() ? 'On an iPhone or iPad, add Cusp to your home screen first and open it from there.' : 'This browser can’t show notifications. Chrome, Edge and Firefox can.'}</p>
      : on ? <>
        {KINDS.map(([k, t, d]) => <label className="check" key={k}><input type="checkbox" checked={p[k]} onChange={(e) => change(k, e.target.checked)} /><span><b>{t}</b><small>{d}</small></span></label>)}
        <div><button type="button" className="btn" disabled={busy} onClick={stop}>Turn off on this device</button></div></>
      : <><p>A reminder in the evening if today’s questions aren’t done, new lectures, and messages from your parties. You choose which.</p><div><button type="button" className="btn hot" disabled={busy || on === null} onClick={start}>Turn on notifications</button></div></>}
    {mail !== undefined && <label className="check"><input type="checkbox" checked={mail} onChange={async (e) => { const v = e.target.checked; setMail(v); setMsg(''); const { error } = await (await browser()).from('profiles').update({ tell_email: v }).eq('id', id); if (error) { setMail(!v); setMsg('Not saved. Try again.') } }} /><span><b>Email about party messages</b><small>Only when you are away and have no notifications on your phone. One email per party until you open it.</small></span></label>}
    {msg && <p className="err" role="alert">{msg}</p>}
  </Box>
}
async function forgetDevice() {
  if (!('serviceWorker' in navigator)) return
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager?.getSubscription()
  if (!sub) return
  await (await browser()).rpc('remove_device', { p_endpoint: sub.endpoint })
  await sub.unsubscribe()
}
/** Signing out also stops this device's notifications, so the next person here doesn't get yours. */
export function SignOut() {
  const go = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = e.currentTarget; await Promise.race([forgetDevice().catch(() => {}), new Promise((r) => setTimeout(r, 2000))]); f.submit() }
  return <form action="/auth/signout" method="post" onSubmit={go}><button className="btn">Sign out</button></form>
}
export function DeleteMe() {
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const [word, setWord] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg('')
    const db = await browser(), { error } = await db.rpc('delete_me')
    if (error) { setMsg(error.message); setBusy(false); return }
    await db.auth.signOut({ scope: 'local' }).catch(() => {})
    router.replace('/'); router.refresh()
  }
  return <><button type="button" className="btn warn" onClick={() => dialog.current?.showModal()}>Delete my account</button>
    <dialog ref={dialog} aria-labelledby="del-h"><Box><form className="stack" onSubmit={go}>
      <h2 id="del-h">Delete your account?</h2>
      <p>Your answers, streak, badges, flags and messages are deleted at once, and nobody can bring them back. A party you own passes to its next member.</p>
      <label className="lbl"><span>Write <b>delete</b> to go on</span><input className="field" autoComplete="off" autoCapitalize="none" value={word} onChange={(e) => setWord(e.target.value)} /></label>
      {msg && <p className="err" role="alert">{msg}</p>}
      <div className="row"><button className="btn warn" disabled={busy || word.trim().toLowerCase() !== 'delete'}>Delete everything</button><button type="button" className="btn" onClick={() => dialog.current?.close()}>Keep my account</button></div>
    </form></Box></dialog></>
}
