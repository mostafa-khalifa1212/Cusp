import 'server-only'
import { NextResponse } from 'next/server'
import { server } from './supabase/server'

export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })
export const body = async (req: Request) => { try { const b = await req.json(); return b && typeof b === 'object' ? (b as Record<string, unknown>) : {} } catch { return {} } }
export const str = (v: unknown) => (typeof v === 'string' ? v : '')
/** Runs a database function as the person who sent the request, so its own permission checks apply. */
export const asUser = async (fn: string, args: object) => (await server()).rpc(fn, args)
