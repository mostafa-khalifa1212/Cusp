import type { ReactNode } from 'react'
import { Nav } from '@/components/Nav'
import { requireAdmin } from '@/lib/supabase/server'

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdmin()
  return <><Nav label="Admin" className="subnav" links={[['/admin', 'Overview'], ['/admin/questions', 'Questions'], ['/admin/import', 'Import'], ['/admin/subjects', 'Subjects'], ['/admin/people', 'People']]} />{children}</>
}
