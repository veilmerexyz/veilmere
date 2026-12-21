import { useEffect, useRef, useState, type ReactNode } from 'react'
import QRCode from 'qrcode'
import type { RevealResult } from '../../core/reveal.ts'
import { fixesFor } from '../../core/fixes.ts'
import { buildPayLink } from '../../core/paylink.ts'
import { generateKeys } from '../../core/stealth.ts'
import fork from '../forkrun.json'
import examples from '../examples.json'
import { api, num, short, usd } from '../lib.ts'

export type StepState = 'idle' | 'running' | 'done' | 'failed'

export interface WalkStep {
  title: string
  text: string
  right: ReactNode
  state?: StepState
  ms?: number
  run?: () => void
  label?: string // small tag above the right column, e.g. "From a fork test"
}

const STATE_TEXT: Record<StepState, string> = { idle: 'not run', running: 'running', done: 'done', failed: 'failed' }

export function Walk({ steps }: { steps: WalkStep[] }) {
  const [active, setActive] = useState(0)
  const refs = useRef<(HTMLLIElement | null)[]>([])
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i))
      },
      { rootMargin: '-35% 0px -55% 0px' },
    )
    refs.current.forEach((r) => r && io.observe(r))
    return () => io.disconnect()
  }, [steps.length])
  return (
    <ol className="walk">
      {steps.map((s, i) => {
        const st = s.state ?? 'idle'
        return (
          <li key={s.title} data-i={i} ref={(el) => { refs.current[i] = el }} className={`ws ${active === i ? 'cur' : ''} ${st}`}>
            <span className="dot" aria-hidden="true">{st === 'done' ? '' : i + 1}</span>
            <div className="wl">
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <div className="wm">
                {s.run && <button className="ghost" onClick={s.run} disabled={st === 'running'}>{st === 'running' ? 'Running' : 'Run'}</button>}
                {s.run && <span className={`pill ${st}`}>{STATE_TEXT[st]}{s.ms !== undefined && st === 'done' ? `, ${(s.ms / 1000).toFixed(1)} s` : ''}</span>}
              </div>
            </div>
            <div className="wr">
              {s.label && <span className="label">{s.label}</span>}
              {s.right}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

const Copy = ({ v, show }: { v: string; show?: string }) => (
  <span className="cp">
    <span className="mono">{show ?? v}</span>
    <button className="ghost mini" onClick={() => void navigator.clipboard.writeText(v)} aria-label="Copy">Copy</button>
  </span>
)

/** Pay link walkthrough. Steps 1 and 2 run for real in the page. Steps 3 to 6 show output captured from a mainnet fork test. */
export function PayWalk() {
  const [link, setLink] = useState('')
  const [qr, setQr] = useState('')
  const [st1, setSt1] = useState<StepState>('idle')
  const run = async () => {
    setSt1('running')
    const k = generateKeys()
    const url = buildPayLink(location.origin, { meta: k.metaAddress })
    setLink(url)
    setQr(await QRCode.toDataURL(url, { margin: 1, width: 120, color: { dark: '#0a0a0b', light: '#ededea' } }))
    setSt1('done')
  }
  const F = 'From a fork test'
  const steps: WalkStep[] = [
    {
      title: 'Make a link',
      text: 'Your browser makes a key pair. The public half goes in the link after the #, so it is never sent to a server.',
      state: st1,
      run: () => void run(),
      label: link ? 'From this run' : undefined,
      right: link ? <Copy v={link} show={link.replace(/^https?:\/\//, '').slice(0, 44) + '...'} /> : <span className="dim">Press Run to make a throw-away link. Keys stay in this tab.</span>,
    },
    { title: 'Share it', text: 'Send the link or the QR code. It holds no secret: anyone with it can pay you, nobody can spend what they send.', state: link ? 'done' : 'idle', right: qr ? <img src={qr} width={96} height={96} alt="QR code of the link" /> : <span className="dim">QR appears after step 1.</span> },
    { title: 'Someone pays', text: 'The payer derives a new one-time address from your link and sends to it. Their wallet and the hash stay public.', label: F, right: <><Copy v={fork.stealthAddress} show={short(fork.stealthAddress)} /><Copy v={fork.transferHash} show={'tx ' + short(fork.transferHash)} /></> },
    { title: 'It is announced', text: 'A second transaction posts the ephemeral key and a one-byte view tag to the ERC-5564 announcer.', label: F, right: <><span className="mono">view tag {fork.viewTag}</span><Copy v={fork.ephemeralPublicKey} show={'key ' + fork.ephemeralPublicKey.slice(0, 14) + '...'} /><Copy v={fork.announceHash} show={'tx ' + short(fork.announceHash)} /></> },
    { title: 'You scan with your view key', text: 'Your browser reads announcements, skips most by view tag, and recomputes the address for the rest.', label: F, right: <span className="mono">found {fork.found} payments, address matches {short(fork.foundAddress ?? '')} at block {num(fork.foundBlock ?? 0, 0)}</span> },
    { title: 'You sweep it', text: 'Your spending key signs a transfer from the one-time address to a wallet you choose. Gas must come from an unrelated source.', label: F, right: <span className="mono">{fork.swept}</span> },
  ]
  return (
    <>
      <Walk steps={steps} />
      <p className="note">Steps 3 to 6 are output from a Hardhat fork of Robinhood Chain mainnet using the live announcer bytecode. Those hashes exist only on the fork, so there is no explorer link. A run with your own wallet is on the Pay page.</p>
    </>
  )
}

interface Stage {
  state: StepState
  ms?: number
  err?: string
}
const none: Stage = { state: 'idle' }

/** Reveal walkthrough. Runs the real API on an address you give, stage by stage, with the time each stage took. */
export function RevealWalk() {
  const [addr, setAddr] = useState<string>(examples[0])
  const [quick, setQuick] = useState<RevealResult | null>(null)
  const [full, setFull] = useState<RevealResult | null>(null)
  const [s, setS] = useState<{ quick: Stage; full: Stage }>({ quick: none, full: none })
  const run = async () => {
    setQuick(null)
    setFull(null)
    setS({ quick: { state: 'running' }, full: { state: 'idle' } })
    const t0 = performance.now()
    try {
      const q = await api<RevealResult>(`/reveal/${addr.trim()}?mode=fast`)
      setQuick(q)
      setS({ quick: { state: 'done', ms: performance.now() - t0 }, full: { state: 'running' } })
      const t1 = performance.now()
      try {
        const f = await api<RevealResult>(`/reveal/${addr.trim()}`)
        setFull(f)
        setS((x) => ({ ...x, full: { state: 'done', ms: performance.now() - t1 } }))
      } catch (e) {
        setS((x) => ({ ...x, full: { state: 'failed', err: (e as Error).message } }))
      }
    } catch (e) {
      setS({ quick: { state: 'failed', err: (e as Error).message }, full: none })
    }
  }
  const example = addr === examples[0]
  useEffect(() => {
    void run() // complete at rest: the page opens filled with a real example wallet
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const r = full ?? quick
  const fx = r ? fixesFor(r.score.factors)[0] : null
  const priced = r?.holdings.filter((h) => h.valueUsd !== null).length ?? 0
  const waiting = <span className="dim">Press Run on step 1.</span>
  const wait2 = s.full.state === 'running' ? <span className="dim">Reading first source, up to 60 s...</span> : s.full.state === 'failed' ? <span className="err">{s.full.err}</span> : waiting
  const steps: WalkStep[] = [
    { title: 'Read balances', text: 'One Multicall3 request reads ETH, USDG, WETH and every stock token at the address.', state: s.quick.state, ms: s.quick.ms, run: () => void run(), right: s.quick.state === 'failed' ? <span className="err">{s.quick.err}</span> : r ? <span className="mono">{r.holdings.length} stock tokens, ETH {num(r.eth, 4)}, USDG {num(r.usdg, 2)} at block {num(r.block, 0)}</span> : waiting },
    { title: 'Price them', text: 'Prices come from the Robinhood stock token API. A token without a price is counted by amount only.', state: quick ? 'done' : 'idle', right: r ? <span className="mono">{priced} of {r.holdings.length} priced, total {usd(r.stockValueUsd, 0)}</span> : waiting },
    { title: 'Find the first funding source', text: 'Log queries find the earliest inbound transfer of the largest holdings. The public RPC rate limits, so this stage can be partial.', state: s.full.state, ms: s.full.ms, right: full ? (full.firstSource ? <Copy v={full.firstSource.from} show={`${short(full.firstSource.from)} (${full.firstSource.kind}) at block ${num(full.firstSource.block, 0)}`} /> : <span className="dim">None found in the time allowed.</span>) : wait2 },
    { title: 'Match known labels', text: 'Counterparties are compared with a short free list: Robinhood gateways, Permit2, Multicall and the stock tokens.', state: s.full.state, right: full ? <span className="mono">{full.links.length ? full.links.map((l) => l.label).join(', ') : 'no labeled counterparty found'}</span> : wait2 },
    {
      title: 'Score the exposure',
      text: 'Each factor adds fixed points, capped at 100. The rule is in the open: click a factor to read it.',
      state: r ? 'done' : 'idle',
      right: r ? (
        <div className="fbars">
          {r.score.factors.map((f) => (
            <details key={f.label}>
              <summary><span>{f.label}</span><span className="bar"><i style={{ width: `${f.points}%` }} /></span><b>+{f.points}</b></summary>
              <p className="note">{f.evidence}. Points are fixed in the score rules, not fitted to the wallet.</p>
            </details>
          ))}
          <div className="fsum">Score {r.score.value} of 100{full ? '' : ' (holdings only so far)'}</div>
        </div>
      ) : waiting,
    },
    { title: 'Close it', text: 'The factor with the most points gets one concrete step, and a note on what it does not fix.', state: r ? 'done' : 'idle', right: fx ? <span>{fx.step} <span className="dim">{fx.limit}</span></span> : r ? <span className="dim">Nothing readable to close.</span> : waiting },
  ]
  return (
    <>
      <div className="btnrow" style={{ marginBottom: 14 }}>
        {example && r && <span className="label">Example: a real wallet read just now. Paste yours and press Run on step 1 to replace it.</span>}
        <input className="filter wide" value={addr} onChange={(e) => setAddr(e.target.value)} spellCheck={false} aria-label="Address to walk through" />
      </div>
      <Walk steps={steps} />
      <p className="note">Runs the same API as the Reveal page on the address above. Times are measured in your browser. Other ERC-20 tokens are read too, but the 50 with the largest value only.</p>
    </>
  )
}
