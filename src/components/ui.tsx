import type { ReactNode } from 'react'

export const Ink = () => <span className="ib" aria-hidden="true"><i /><i /><i /><i /></span>
export const Box = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`box ${className}`}><Ink />{children}</div>
export const SheetBg = () => <span className="sheet-bg" aria-hidden="true"><i><i /></i><i><i /></i></span>
export const Bar = ({ value, label, gold }: { value: number; label: string; gold?: boolean }) => (
  <div className={`bar${gold ? ' gold' : ''}`} role="img" aria-label={label}><i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>
)
export const Fig = ({ n, label, note }: { n: ReactNode; label: string; note?: string }) => <div className="fig"><b>{n}</b><span>{label}</span>{note && <small>{note}</small>}</div>
export const Online = ({ on }: { on: boolean }) => <span className={`dot${on ? ' on' : ''}`} aria-hidden="true" />
