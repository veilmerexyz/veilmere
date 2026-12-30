import type { CSSProperties, ReactNode } from 'react'
import type { RevealResult } from '../../core/reveal.ts'
import { Link } from '../ui.tsx'
import { num, usd } from '../lib.ts'

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`
const amount = (s: string) => Number(s).toLocaleString('en-US', { maximumFractionDigits: 4 })

/* The visitor's own address on the same sheet as the sample: only what the public chain returned. */
export default function MySheet({ r, veiled, more, own }: { r: RevealResult; veiled: boolean; more: boolean; own: ReactNode }) {
  let i = 0
  const F = ({ children }: { children: ReactNode }) => (
    <span className="f" style={{ '--d': `${i++ * 45}ms` } as CSSProperties}>
      <span aria-hidden={veiled || undefined}>{children}</span>
      {veiled && <span className="sr">covered</span>}
    </span>
  )
  const first = r.firstSource
  return (
    <article className="doc mine" data-mode={veiled ? 'veiled' : 'traceable'} aria-label="What the public chain shows for your address">
      <div className="doc-hd">
        <div><b>Public record of this address</b><small>Read from BNB Chain at block {num(r.block)}</small></div>
        <span className="stamp">{r.type === 'contract' ? 'Contract' : 'Live data'}</span>
      </div>
      {own}
      <dl>
        <dt>Record for</dt><dd><F>{r.address}</F></dd>
        <dt>Balance</dt><dd><F>{amount(r.usdc)} USDC and {amount(r.bnb)} BNB</F></dd>
        <dt>Tokens</dt><dd><F>{r.holdings.length ? `${r.holdings.length} held, ${usd(r.tokenValueUsd)}` : 'none found'}</F></dd>
        <dt>Transactions sent</dt><dd><F>{num(r.txCount)}</F></dd>
        <dt>First funded by</dt><dd><F>{first ? <>{short(first.from)} <em>{first.label ?? first.kind}</em></> : more ? 'still reading' : 'not found'}</F></dd>
      </dl>
      {r.holdings.length > 0 && <>
        <h3>Holdings <small>anyone can read these</small></h3>
        <dl>
          {r.holdings.slice(0, 5).map((h) => <div key={h.token} style={{ display: 'contents' }}><dt>{h.symbol}</dt><dd><F>{amount(h.balance)}{h.valueUsd !== null && <em>{usd(h.valueUsd)}</em>}</F></dd></div>)}
        </dl>
      </>}
      {r.score.factors.length > 0 && <>
        <h3>Why it stands out</h3>
        <dl style={{ borderBottom: 0, paddingBottom: 4 }}>
          {r.score.factors.slice(0, 4).map((f) => <div key={f.label} style={{ display: 'contents' }}><dt>+{f.points}</dt><dd>{f.label}</dd></div>)}
        </dl>
      </>}
      <div className="doc-foot">
        <Link to={`/reveal?a=${r.address}`}>Open the full report</Link>
        <span className="count"><b>{r.score.value}</b> of 100 exposure score</span>
      </div>
    </article>
  )
}
