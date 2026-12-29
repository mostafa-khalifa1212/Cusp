'use client'
import { useEffect } from 'react'
import { tellError } from '@/components/Watch'
import './globals.css'

export default function Broken({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { tellError(error) }, [error])
  return <html lang="en"><body><main className="wrap page"><div className="box stack"><h1>That didn’t load</h1><p>Check your connection and try again.</p><div><button type="button" className="btn hot" onClick={reset}>Try again</button></div></div></main></body></html>
}
