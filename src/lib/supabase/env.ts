export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''
export const configured = Boolean(SUPABASE_URL && SUPABASE_KEY)
export const imageUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/question-images/${path}`
