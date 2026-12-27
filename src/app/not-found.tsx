import Link from 'next/link'
import { Box } from '@/components/ui'
export default function NotFound() {
  return <main className="wrap page" style={{ maxWidth: 560 }}><Box className="stack"><h1>Nothing here</h1><p>The page moved, or it was never yours to open.</p><Link className="link" href="/home">Go to your home page</Link></Box></main>
}
