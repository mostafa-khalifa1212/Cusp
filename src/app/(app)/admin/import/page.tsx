import type { Metadata } from 'next'
import { Importer } from '@/components/Importer'
import { getSubjects, requireAdmin } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Import' }
export default async function Import() { await requireAdmin(); return <div className="stack lg"><h1>Import questions</h1><Importer subjects={await getSubjects()} /></div> }
