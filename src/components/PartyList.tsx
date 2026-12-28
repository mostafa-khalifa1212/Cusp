import Link from 'next/link'
import { plural } from '@/lib/format'
import { Box } from './ui'

export type Party = { id: string; name: string; members: number; week: number }
export const PartyList = ({ list }: { list: Party[] }) => <Box className="qlist">{list.map((p) => <Link key={p.id} href={`/parties/${p.id}`}><h3>{p.name}</h3><span className="soft">{plural(p.members, 'member')}, {plural(p.week, 'question')} this week</span></Link>)}</Box>
