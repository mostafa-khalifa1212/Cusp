import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { createServerClient } from '@supabase/ssr'
import type { Blocked, Event, Profile, Stats, Subject } from '../types'
import { SUPABASE_KEY, SUPABASE_URL, configured } from './env'

export const server = cache(async () => {
  const jar = await cookies()
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => { try { list.forEach((c) => jar.set(c.name, c.value, c.options)) } catch { /* pages cannot set cookies; proxy.ts does */ } },
    },
  })
})

export const getProfile = cache(async (): Promise<Profile | null> => {
  if (!configured) return null
  const db = await server()
  const { data } = await db.auth.getClaims()
  if (!data?.claims) return null
  const { data: p, error } = await db.from('profiles').select('*').eq('id', data.claims.sub).maybeSingle<Profile>()
  if (error) throw new Error(error.message)
  return p && { ...p, banned_until: stillBanned(p.banned_until) }
})
/** The end of a ban, or null once it is over. */
export const stillBanned = (until?: string | null) => (until && Date.parse(until) > Date.now() ? until : null)
/** Accounts an admin deleted. Null while the table does not exist. */
export async function getBlocked() {
  const { data, error } = await (await server()).from('blocked').select('email,name,reason,created_at').order('created_at', { ascending: false })
  if (error && error.code !== 'PGRST205' && error.code !== '42P01') throw new Error(error.message)
  return error ? null : (data as Blocked[])
}
export async function requireProfile() {
  const p = await getProfile()
  if (!p) redirect('/login')
  if (p.banned_until) redirect('/login?error=banned')
  if (!p.active) redirect('/login?error=not-allowed')
  return p
}
export async function requireAdmin() {
  const p = await requireProfile()
  if (p.role === 'student') notFound()
  return p
}
export async function call<T>(fn: string, args?: object): Promise<T> {
  const { data, error } = await (await server()).rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}
/** For parts that need the newest migration: null instead of an error while the database does not have it yet. */
export async function tryCall<T>(fn: string, args?: object): Promise<T | null> {
  const { data, error } = await (await server()).rpc(fn, args)
  if (error && error.code !== 'PGRST202') throw new Error(error.message)
  return error ? null : (data as T)
}
/** Exams, lectures and other dates, soonest first. Null while the table does not exist. */
export const getEvents = cache(async () => {
  const { data, error } = await (await server()).from('events').select('id,subject_id,kind,title,day').order('day').order('title')
  if (error && error.code !== 'PGRST205' && error.code !== '42P01') throw new Error(error.message)
  return error ? null : (data as Event[])
})
export const getStats = cache(() => call<Stats>('my_stats'))
export async function getSubjects(): Promise<Subject[]> {
  const { data, error } = await (await server()).from('subjects').select('*,topics(*)').order('position').order('name').order('position', { referencedTable: 'topics' })
  if (error) throw new Error(error.message)
  return data as Subject[]
}
