import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { createServerClient } from '@supabase/ssr'
import type { Profile, Stats, Subject } from '../types'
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
  const { data: p, error } = await db.from('profiles').select('id,email,full_name,role,active').eq('id', data.claims.sub).maybeSingle<Profile>()
  if (error) throw new Error(error.message)
  return p
})
export async function requireProfile() {
  const p = await getProfile()
  if (!p) redirect('/login')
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
export const getStats = cache(() => call<Stats>('my_stats'))
export async function getSubjects(): Promise<Subject[]> {
  const { data, error } = await (await server()).from('subjects').select('*,topics(*)').order('position').order('name').order('position', { referencedTable: 'topics' })
  if (error) throw new Error(error.message)
  return data as Subject[]
}
