'use client'
import { Box } from '@/components/ui'
export default function Broken({ reset }: { reset: () => void }) {
  return <Box className="stack"><h1>That didn’t load</h1><p>Your answers are saved. Check your connection and try again.</p><div><button type="button" className="btn hot" onClick={reset}>Try again</button></div></Box>
}
