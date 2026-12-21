import { useEffect, useMemo, useState } from 'react'
import type { RevealResult } from '../../core/reveal.ts'
import type { MarketRow } from '../../core/market.ts'
import examples from '../examples.json'
import fork from '../forkrun.json'
import snap from '../exampleSnapshot.json'
import { api, num, short, usd } from '../lib.ts'
import { Link, useCached, useStats } from '../ui.tsx'

/** The example wallet, read once: quick result first, full result when the first-source lookup ends. */
const snapshot = snap as unknown as RevealResult

/** The example wallet. Starts from a stored snapshot so the first render has data, then replaces it with a live read. */
export function useExample() {
  const [q, setQ] = useState<RevealResult | null>(null)
  const [f, setF] = useState<RevealResult | null>(null)
  useEffect(() => {
    let live = true
    api<RevealResult>(`/reveal/${examples[0]}?mode=fast`).then((x) => live && setQ(x)).catch(() => {})
    api<RevealResult>(`/reveal/${examples[0]}`).then((x) => live && setF(x)).catch(() => {})
    return () => { live = false }
  }, [])
  const full = f ?? snapshot
  return { r: f ?? q ?? snapshot, full, live: !!f }
}

export function Ring({ value, size = 96, stroke = 5 }: { value: number; size?: number; stroke?: number }) {
  const r = size / 2 - stroke
  const c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Exposure score ${value} of 100`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#2a2a2a" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={value >= 60 ? '#ededea' : '#ededea'} strokeWidth={stroke} className="ring-draw" style={{ ['--ring' as string]: `${(c * value) / 100}`, ['--circ' as string]: `${c}` }} strokeDasharray={`${(c * value) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  )
}

/* ---------------------------------------------------------------- hero + live preview */
interface GNode { id: string; x: number; y: number; w: number; h: number; label: string; sub: string; kind: 'wallet' | 'source' | 'token'; share: number }

function useGraph(r: RevealResult | null): { nodes: GNode[]; edges: { a: string; b: string; width: number }[] } {
  return useMemo(() => {
    const nodes: GNode[] = [{ id: 'c', x: 600, y: 310, w: 250, h: 84, label: r ? short(r.address) : 'Wallet', sub: 'this wallet', kind: 'wallet', share: 1 }]
    const edges: { a: string; b: string; width: number }[] = []
    if (!r) return { nodes, edges }
    const peers: { addr: string; label: string; sub: string; first: boolean }[] = []
    const add = (addr: string, label: string | null | undefined, sub: string, first = false) => {
      const key = addr.toLowerCase()
      if (peers.some((p) => p.addr === key)) return
      peers.push({ addr: key, label: !label || label.startsWith('Unlabeled') ? short(addr) : label, sub, first })
    }
    if (r.firstSource) add(r.firstSource.from, r.firstSource.label, 'first funding source', true)
    for (const x of r.sources) add(x.from, x.label, `inbound, block ${num(x.block, 0)}`)
    for (const l of r.links) add(l.address, l.label, l.relation)
    const shown = peers.slice(0, 5)
    shown.forEach((p, i, a) => {
      const id = `p${i}`
      nodes.push({ id, x: 150, y: a.length === 1 ? 310 : 80 + i * (460 / (a.length - 1)), w: p.first ? 230 : 190, h: p.first ? 76 : 56, label: p.label, sub: p.sub, kind: 'source', share: p.first ? 1 : 0.4 })
      edges.push({ a: 'c', b: id, width: p.first ? 3 : 1.2 })
    })
    const toks = [...r.holdings].filter((h) => h.valueUsd !== null).sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0)).slice(0, 5)
    const max = Math.max(1, ...toks.map((t) => t.valueUsd ?? 0))
    const ys = [90, 205, 315, 420, 515]
    toks.forEach((t, i) => {
      const share = Math.sqrt((t.valueUsd ?? 0) / max)
      nodes.push({ id: `t${i}`, x: 1040, y: ys[i], w: 130 + share * 100, h: 44 + share * 36, label: t.symbol, sub: usd(t.valueUsd, 0), kind: 'token', share })
      edges.push({ a: 'c', b: `t${i}`, width: 1 + share * 7 })
    })
    return { nodes, edges }
  }, [r])
}

export function LinkageGraph({ data, ready, heading = 'Linkage graph' }: { data: RevealResult | null; ready: boolean; heading?: string }) {
  const r = data
  const full = ready ? data : null
  const [mode, setMode] = useState<'traceable' | 'veiled'>('traceable')
  const { nodes, edges } = useGraph(r)
  const by = new Map(nodes.map((n) => [n.id, n]))
  const veil = mode === 'veiled'
  const src = full?.firstSource
  return (
    <section className="lg-sec lg-inline" id="graph">
      <div className="lg-head">
        <h2>{heading}</h2>
      </div>
      <div className="lg-graph">
        <div className="lg-gmain">
          <div className="lg-tabs" role="tablist">
            <button role="tab" aria-selected={!veil} className={!veil ? 'on' : ''} onClick={() => setMode('traceable')}>Traceable</button>
            <button role="tab" aria-selected={veil} className={veil ? 'on' : ''} onClick={() => setMode('veiled')}>Veiled</button>
            <span className="lg-cap">{veil ? 'Illustration' : full ? 'Public chain data' : 'Reading links, up to 15 s'}</span>
          </div>
          <svg viewBox="0 0 1200 620" role="img" aria-label="Linkage graph of the example wallet" className={`lg-svg ${veil ? 'veil' : ''}`} key={mode}>
            {edges.map((e, i) => {
              const p = by.get(e.a)!, q = by.get(e.b)!
              return <line key={e.b} className="lg-edge" style={{ animationDelay: `${i * 90}ms` }} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={veil ? '#26262a' : q.kind === 'token' ? '#8d8d93' : '#5a5a60'} strokeWidth={veil ? 1 : e.width} strokeLinecap="butt" />
            })}
            {nodes.map((n, i) => {
              const hid = veil && n.kind !== 'wallet'
              const isW = n.kind === 'wallet'
              const lab = n.label.length > 18 ? n.label.slice(0, 17) + '…' : n.label
              return (
                <g key={n.id} className="lg-node" style={{ animationDelay: `${200 + i * 90}ms` }} transform={`translate(${n.x} ${n.y})`}>
                  <rect x={-n.w / 2} y={-n.h / 2} width={n.w} height={n.h} fill={isW ? '#ededea' : n.kind === 'token' ? '#17171a' : '#0f0f11'} stroke={isW ? '#ededea' : '#46464c'} />
                  {hid ? (
                    <>
                      <rect x={-n.w / 2 + 14} y={-9} width={n.w * 0.55} height={9} fill="#2f2f34" />
                      <rect x={-n.w / 2 + 14} y={8} width={n.w * 0.35} height={6} fill="#232327" />
                    </>
                  ) : n.kind === 'token' ? (
                    <>
                      <text x={-n.w / 2 + 16} y={6} fill="#ededea" style={{ font: `600 ${18 + n.share * 8}px var(--mono)` }}>{lab}</text>
                      <text x={n.w / 2 - 16} y={6} textAnchor="end" fill="#a9a9ae" style={{ font: '500 16px var(--mono)' }}>{n.sub}</text>
                    </>
                  ) : (
                    <>
                      <text x={0} y={isW ? -2 : -4} textAnchor="middle" fill={isW ? '#0a0a0b' : '#ededea'} style={{ font: `600 ${isW ? 22 : 17}px var(--mono)` }}>{lab}</text>
                      <text x={0} y={isW ? 26 : 20} textAnchor="middle" fill={isW ? '#4a4a50' : '#8a8a90'} style={{ font: '13px var(--mono)' }}>{n.sub.length > 24 ? n.sub.slice(0, 23) + '…' : n.sub}</text>
                    </>
                  )}
                </g>
              )
            })}
            <text x={40} y={600} fill="#6a6a70" style={{ font: '12px var(--mono)', letterSpacing: '.1em' }}>SOURCES</text>
            <text x={1160} y={600} textAnchor="end" fill="#6a6a70" style={{ font: '12px var(--mono)', letterSpacing: '.1em' }}>LARGEST HOLDINGS BY USD</text>
          </svg>
        </div>
        <aside className="lg-gside">
          <div>
            <span className="lg-cap">Exposure score</span>
            <div className="lg-ringbox"><Ring value={veil ? 0 : (r?.score.value ?? 0)} size={132} stroke={7} /><b>{veil ? 'Covered' : (r?.score.value ?? 'Reading')}</b></div>
          </div>
          <dl>
            <div><dt>Stock token value</dt><dd>{veil ? 'Hidden' : r ? usd(r.stockValueUsd, 0) : 'Reading'}</dd></div>
            <div><dt>Positions</dt><dd>{veil ? 'Hidden' : r ? num(r.holdings.length, 0) : 'Reading'}</dd></div>
            <div><dt>First funding</dt><dd>{veil ? 'Hidden' : src ? `Block ${num(src.block, 0)}` : full ? 'Not found' : 'Reading'}</dd></div>
          </dl>
        </aside>
      </div>
    </section>
  )
}

const FLOW = ['Create', 'Share', 'Receiver scans', 'One-time address', 'Payment arrives', 'Receiver sweeps']

export function PayLinks() {
  const [step, setStep] = useState(3)
  return (
    <section className="lg-sec lg-pay">
      <div className="lg-head">
        <p className="lg-kicker">Payment flow <em>Beta</em></p>
        <h2>Receive at one-time addresses.</h2>
      </div>
      <ol className="lg-flow">
        {FLOW.map((s, i) => (
          <li key={s}><button className={step === i ? 'on' : ''} onClick={() => setStep(i)}><b>{i + 1}</b>{s}</button></li>
        ))}
      </ol>
      <div className="lg-pay2">
        <div className="lg-frame">
          <header><span>Payer sees</span><em>veilmere.xyz/pay</em></header>
          <div className="lg-form">
            <label><span className="lg-cap">Asset</span><div className="lg-field">ETH</div></label>
            <label><span className="lg-cap">Amount</span><div className="lg-field">1.0</div></label>
            <div className="lg-sum">Sends to a new one-time address made for this payment. Your wallet asks twice: transfer, then announce.</div>
            <div className="lg-pbtn">Pay 1.0 ETH</div>
          </div>
        </div>
        <div className="lg-frame dark">
          <header><span>Payment received</span><em>From a fork test</em></header>
          <div className="lg-recv">
            <span className="lg-cap">Payment found</span>
            <b>{fork.found} announcements matched, address {short(fork.foundAddress)}</b>
            <div className="lg-prow"><span>Block</span><span className="num">{num(fork.foundBlock, 0)}</span></div>
            <div className="lg-prow"><span>View tag</span><span className="num">{fork.viewTag}</span></div>
            <div className="lg-prow"><span>Swept</span><span className="num">{fork.swept.replace(/0x0+dEaD/, 'a chosen wallet')}</span></div>
            <p className="dim">What stays public: the payer, the amount and the transaction hashes. Gas for the sweep must come from another source, or the link is back.</p>
          </div>
        </div>
      </div>
      <p className="lg-foot">Steps 1 and 2 run live in your browser on <Link to="/receive">Receive</Link>. Steps 3 to 6 are output from a fork of the chain, not a mainnet payment.</p>
    </section>
  )
}

/* ---------------------------------------------------------------- tools + live data + faq */
export function LiveStrip() {
  const s = useStats()
  const { data: mk } = useCached<{ rows: MarketRow[] }>('market', '/market', 30_000)
  const lists = mk ? mk.rows.filter((r) => r.holders !== null).length : null
  const cells: [string, string][] = [
    ['Block', s ? num(s.block, 0) : 'Reading'],
    ['Stock tokens', s ? String(s.stockTokens) : 'Reading'],
    ['Mint and burn, 24 h', s ? usd(s.mintBurnUsd24h, 0) : 'Reading'],
    ['Holder lists', lists !== null && mk ? `${lists} of ${mk.rows.length}` : 'Reading'],
  ]
  return (
    <section className="lg-live">
      {cells.map(([k, v]) => <div key={k}><span className="lg-cap">{k}</span><b>{v}</b></div>)}
      
    </section>
  )
}

