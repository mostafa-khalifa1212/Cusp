import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { JoinParty } from '@/components/PartyForms'
import { Box } from '@/components/ui'

export const metadata: Metadata = { title: 'Join a study party', robots: { index: false } }
/** Opened from an invite link. Joining waits for a press, because it shows your numbers to the others. */
export default async function Join({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  if (!/^[a-z0-9]{4,20}$/i.test(code)) notFound()
  return (
    <Box className="stack">
      <h1>You’re invited to a study party</h1>
      <p style={{ maxWidth: '36em' }}>If you join, the people in it see your name, your streak and this week’s numbers, and you see theirs. You can leave at any time.</p>
      <JoinParty code={code} />
    </Box>
  )
}
