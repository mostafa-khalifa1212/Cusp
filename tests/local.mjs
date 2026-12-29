// Helpers for tests against a local Supabase (npx supabase start). Never point these at the live project.
import { createClient } from '@supabase/supabase-js'
export const URL_ = process.env.TEST_SUPABASE_URL ?? 'http://127.0.0.1:54321'
if (!/127\.0\.0\.1|localhost/.test(URL_)) throw new Error('Tests only run against a local Supabase')
// These are the public demo keys every local Supabase ships with.
export const ANON = process.env.TEST_SUPABASE_ANON_KEY ?? 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
export const SERVICE = process.env.TEST_SUPABASE_SERVICE_KEY ?? 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'
import { execFileSync } from 'node:child_process'
const DB = process.env.TEST_DB_CONTAINER ?? 'supabase_db_cusp'
export const sql = (q) => execFileSync('docker', ['exec', '-i', DB, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim()
export const PASSWORD = 'local-test-password'
/** Inserts an account the way a Microsoft or Google sign-in would. */
export function addUser(email, name, provider = 'azure') {
  sql(`with u as (insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', '${email}', extensions.crypt('${PASSWORD}', extensions.gen_salt('bf')), now(), '{"provider":"${provider}","providers":["${provider}"]}', '{"full_name":"${name}"}', now(), now(), '', '', '', '') returning id, email)
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at) select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id, 'email', email), 'email', now(), now() from u;`)
}
export async function signIn(email) {
  const c = createClient(URL_, ANON, { auth: { persistSession: false } })
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD })
  if (error) throw error
  return c
}
