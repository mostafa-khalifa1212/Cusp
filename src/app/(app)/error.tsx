'use client'
import { useEffect } from 'react'
import { Box } from '@/components/ui'
import { tellError } from '@/components/Watch'

export default function Broken({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { tellError(error) }, [error])
  return <Box className="stack"><h1>That didn’t load</h1><p>Every answer you checked is saved. Check your connection and try again.</p><div><button type="button" className="btn hot" onClick={reset}>Try again</button></div></Box>
}
