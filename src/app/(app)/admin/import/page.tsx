import type { Metadata } from 'next'
import { Importer } from '@/components/Importer'
import { ImportHistory } from '@/components/ImportHistory'
import { Box } from '@/components/ui'
import { getSubjects, requireAdmin, tryCall } from '@/lib/supabase/server'
import type { ImportBatch } from '@/lib/types'

export const metadata: Metadata = { title: 'Import' }
export default async function Import() {
  await requireAdmin()
  const [subjects, history] = await Promise.all([getSubjects(), tryCall<ImportBatch[]>('import_history')])
  return <div className="stack lg"><h1>Import questions</h1><Importer subjects={subjects} />
    {history && <section id="history"><Box className="stack"><h2>Import history</h2><ImportHistory items={history} /></Box></section>}</div>
}
