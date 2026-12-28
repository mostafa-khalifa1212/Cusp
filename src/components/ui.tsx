import type { ReactNode } from 'react'
import { LiveMap } from './Relief'

export const Box = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`box ${className}`}>{children}</div>
/** Torn blue paper in three levels. `live` puts the moving map on the top sheet. */
export const SheetBg = ({ live }: { live?: boolean | 'calm' }) => <span className="sheet-bg" aria-hidden="true"><span className="under"><i><i /></i><i><i /></i></span><i className="over"><i>{live && <LiveMap calm={live === 'calm'} />}</i></i></span>
export const Bar = ({ value, label, gold }: { value: number; label: string; gold?: boolean }) => (
  <div className={`bar${gold ? ' gold' : ''}`} role="img" aria-label={label}><i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>
)
export const Fig = ({ n, label, note }: { n: ReactNode; label: string; note?: string }) => <div className="fig"><b>{n}</b><span>{label}</span>{note && <small>{note}</small>}</div>
export const Online = ({ on }: { on: boolean }) => <span className={`dot${on ? ' on' : ''}`} aria-hidden="true" />
