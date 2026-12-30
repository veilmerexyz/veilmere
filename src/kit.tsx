// The one set of building blocks every page uses. Surfaces, borders and spacing come from the CSS tokens, so a page
// cannot drift from the rest by styling its own boxes.
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

export const Card = ({ title, right, children, pad, className = '' }: { title?: string; right?: ReactNode; children: ReactNode; pad?: boolean; className?: string }) => (
  <section className={`win ${className}`}>
    {title && (
      <div className="bar">
        <b>{title}</b>
        <span>{right}</span>
      </div>
    )}
    {pad ? <div className="pad">{children}</div> : children}
  </section>
)

export const Section = ({ n, title, children }: { n?: number; title: string; children: ReactNode }) => (
  <section className="kit-sec">
    <h2 className="pay-h">{n !== undefined && <span>{n}</span>}{title}</h2>
    {children}
  </section>
)

export const Stat = ({ label, value, sub, wide }: { label: string; value: ReactNode; sub?: ReactNode; wide?: boolean }) => (
  <div className={`acct-stat ${wide ? 'wide' : ''}`}>
    <span className="lg-cap">{label}</span>
    <b>{value}</b>
    <span className="dim">{sub ?? ' '}</span>
  </div>
)
export const StatRow = ({ children }: { children: ReactNode; cols?: string }) => <section className="acct-stats">{children}</section>

export const Badge = ({ on, children }: { on?: boolean; children: ReactNode }) => <span className={`badge ${on ? 'on' : ''}`}>{children}</span>

export const Button = ({ variant, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'ghost' }) => <button {...p} className={`${variant === 'ghost' ? 'ghost' : ''} ${p.className ?? ''}`} />

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="field"><span>{label}</span>{children}</label>
)

/** Data table. Below 700 px each row becomes a labelled card, so row actions stay in view. */
export const Table = ({ head, children }: { head: { label: string; right?: boolean; w?: string }[]; children: ReactNode }) => (
  <div className="tw kit-table">
    <table>
      <colgroup>{head.map((h, i) => <col key={i} style={h.w ? { width: h.w } : undefined} />)}</colgroup>
      <thead><tr>{head.map((h, i) => <th key={i} className={h.right ? 'r' : ''}>{h.label}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>
)

/** A long hex value, shortened with Copy and Show full. */
export function Hex({ value, head = 10, tail = 4, label }: { value: string; head?: number; tail?: number; label?: string }) {
  const [full, setFull] = useState(false)
  const short = value.length > head + tail + 2 ? `${value.slice(0, head)}…${value.slice(-tail)}` : value
  return (
    <span className="hexv">
      {label && <span className="lg-cap">{label}</span>}
      <span className={`mono ${full ? 'wrap' : ''}`}>{full ? value : short}</span>
      <span className="btnrow">
        <button className="ghost mini" onClick={() => void navigator.clipboard.writeText(value)}>Copy</button>
        <button className="ghost mini" onClick={() => setFull(!full)}>{full ? 'Show short' : 'Show full'}</button>
      </span>
    </span>
  )
}
