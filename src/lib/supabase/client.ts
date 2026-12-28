import type { SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from './env'

let db: Promise<SupabaseClient> | undefined
/** The database client for the browser. It is large, so it downloads after the page is on screen. */
export const browser = () => (db ??= import('@supabase/ssr').then((m) => m.createBrowserClient(SUPABASE_URL, SUPABASE_KEY) as SupabaseClient, (e) => { db = undefined; throw e }))
