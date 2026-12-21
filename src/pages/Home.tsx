import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Link } from '../ui.tsx'
import { ROWS as ROADMAP } from './Roadmap.tsx'
import { EXPLORER } from '../site.ts'
import { ICONS } from '../icons.tsx'

const still = () => typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
const ANNOUNCER = '0x55649E01B5Df198D18D95b5cc5051630cfD45564'
const REGISTRY = '0x6538E6bf4B0eBd30A8Ea093027Ac2422ce5d6538'
const v = (k: string, val: string | number) => ({ [k]: val }) as CSSProperties

/** Counts up once when it enters view. Shows the real value at once for reduced motion or a frozen tab. */
export function Num({ v: value, f }: { v: number; f: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [k, setK] = useState(() => (still() ? 1 : 0))
  const done = useRef(false)
  const go = value > 0
  useEffect(() => {
    const e = ref.current
    if (!e || !go || done.current || still()) return
    let raf = 0
    let end = 0
    let heard = false
    const guard = window.setTimeout(() => { if (!heard) setK(1) }, 1000)
    const io = new IntersectionObserver(([x]) => {
      heard = true
      if (!x.isIntersecting) return
      io.disconnect()
      done.current = true
      const t0 = performance.now()
      const tick = (t: number) => { const p = Math.max(0.001, Math.min(1, (t - t0) / 400)); setK(p); if (p < 1) raf = requestAnimationFrame(tick) }
      raf = requestAnimationFrame(tick)
      end = window.setTimeout(() => setK(1), 600)
    })
    io.observe(e)
    return () => { io.disconnect(); cancelAnimationFrame(raf); clearTimeout(end); clearTimeout(guard) }
  }, [go])
  return <span ref={ref} className="tnum">{f(Math.round(value * (1 - Math.pow(1 - k, 3))))}</span>
}

/* ------------------------------------------------------------------ 1. hero: the public record */
type Mode = 'plain' | 'traceable' | 'veiled'
const FIELDS = 13
const CAPTION: Record<Mode, string> = {
  plain: 'Anyone can read these fields and tie them to one owner.',
  traceable: 'Anyone can read these fields and tie them to one owner.',
  veiled: 'Bars cover the links an observer could no longer make if payments went to one-time addresses. Hashes, amounts and payers stay public.',
}

function F({ i, mode, children }: { i: number; mode: Mode; children: ReactNode }) {
  const hid = mode === 'veiled'
  return (
    <span className="f" style={v('--d', `${i * 45}ms`)}>
      <span aria-hidden={hid || undefined}>{children}</span>
      {hid && <span className="sr">covered</span>}
    </span>
  )
}

export function Record() {
  const [mode, setMode] = useState<Mode>('plain')
  const [n, setN] = useState(0)
  const raf = useRef(0)
  const cur = useRef(0)
  const set = (m: Mode) => {
    setMode(m)
    const to = m === 'veiled' ? 0 : FIELDS
    const from = cur.current
    cancelAnimationFrame(raf.current)
    if (still()) { cur.current = to; setN(to); return }
    const t0 = performance.now()
    const dur = Math.max(600, FIELDS * 45)
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / dur)
      cur.current = Math.round(from + (to - from) * p)
      setN(cur.current)
      if (p < 1) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
  }
  const setRef = useRef(set)
  setRef.current = set
  useEffect(() => {
    // The marks draw once the headline has risen.
    const t = window.setTimeout(() => setRef.current('traceable'), still() ? 0 : 640)
    return () => { clearTimeout(t); cancelAnimationFrame(raf.current) }
  }, [])
  const shown: Mode = mode
  const pick = (m: Mode) => { if (m !== mode) set(m) }
  return (
    <div className="hm-stage">
      <div className="hm-ctl">
        <div className="seg" role="radiogroup" aria-label="View the record as" data-v={mode === 'veiled' ? 'veiled' : 'traceable'}
          onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); pick(mode === 'veiled' ? 'traceable' : 'veiled') } }}>
          <i aria-hidden="true" />
          <button type="button" role="radio" aria-checked={mode !== 'veiled'} tabIndex={mode !== 'veiled' ? 0 : -1} onClick={() => pick('traceable')}>Traceable</button>
          <button type="button" role="radio" aria-checked={mode === 'veiled'} tabIndex={mode === 'veiled' ? 0 : -1} onClick={() => pick('veiled')}>Veiled</button>
        </div>
      </div>
      <p className="hm-cap" aria-live="polite">{CAPTION[shown]}</p>
      <div className="docwrap">
        <article className="doc" data-mode={shown} aria-label="Illustrative sample of the public record of one address">
          <div className="doc-hd">
            <div><b>Public record of an address</b><small>Read from Robinhood Chain, no login needed</small></div>
            <span className="stamp">Illustrative sample</span>
          </div>
          <dl>
            <dt>Record for</dt><dd><F i={0} mode={shown}>0x7a3f4c19d2e8b05a6c13f9e07d41b2c8a5e9c91e</F></dd>
            <dt>First seen</dt><dd><F i={1} mode={shown}>Nov 2, 14:07 UTC</F></dd>
            <dt>First funded by</dt><dd><F i={2} mode={shown}>0xB41d…09aE <em>labeled exchange hot wallet</em></F></dd>
            <dt>Balance</dt><dd><F i={3} mode={shown}>14,820.55 USDG and 0.420 ETH</F></dd>
            <dt>Usually active</dt><dd><F i={4} mode={shown}>08:00 to 11:30 UTC</F></dd>
          </dl>
          <h3>Incoming transfers <small>payer, amount and hash still public</small></h3>
          <div className="dtx">
            <div className="r h"><span>When</span><span>Payer</span><span>Amount</span><span>Credited to</span><span>Tx hash</span></div>
            {[
              ['Dec 3, 09:14', '0x19Ab…77d2', '1,250.00 USDG', '0x8e41…c0a7'],
              ['Dec 3, 09:52', '0xC0de…5e31', '0.420 ETH', '0x2b90…1fd3'],
              ['Dec 9, 10:03', '0x19Ab…77d2', '1,250.00 USDG', '0xd6a2…83e5'],
              ['Dec 12, 08:47', '0x5d02…b6f9', '310.00 USDG', '0x41c7…a9b0'],
              ['Dec 16, 11:21', '0x19Ab…77d2', '1,250.00 USDG', '0x93fe…6d28'],
            ].map(([when, payer, amt, hash], k) => (
              <div className="r" key={hash}><span>{when}</span><span>{payer}</span><span>{amt}</span><span><F i={5 + k} mode={shown}>0x7a3f…c91e</F></span><span>{hash}</span></div>
            ))}
          </div>
          <h3>Counterparties</h3>
          <dl><dt>Pays most often</dt><dd><F i={10} mode={shown}>0x19Ab…77d2, 3 transfers <em>labeled payroll sender</em></F></dd></dl>
          <h3>Token approvals</h3>
          <dl style={{ borderBottom: 0, paddingBottom: 4 }}>
            <dt>USDG</dt><dd><F i={11} mode={shown}>spender 0x3fC9…a1D8, unlimited, Oct 21</F></dd>
            <dt>WETH</dt><dd><F i={12} mode={shown}>spender 0xA7e2…44cB, 500.00, Sep 30</F></dd>
          </dl>
          <div className="doc-foot">
            <span>Sample data, not a real wallet</span>
            <span className="count"><b>{n}</b> fields tie these records to one owner</span>
          </div>
        </article>
      </div>
    </div>
  )
}

/* Cursor trail on the hero's dot grid. In Traceable view the dots the pointer passes over light up in
   the exposure yellow and fade over about a second and a half: every move leaves a record. In Veiled view
   nothing new is recorded and what is left fades fast. Mouse only, off for reduced motion, drawn on one canvas. */
function Trail() {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = cv.current
    const host = c?.parentElement
    if (!c || !host) return
    if (!window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const G = 24, LIFE = 1500, FAST = 260
    const pts = new Map<string, { x: number; y: number; t: number; life: number }>()
    let w = 0, h = 0, raf = 0, last: { x: number; y: number } | null = null
    const size = () => {
      const r = host.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1)
      w = r.width; h = r.height
      c.width = Math.round(w * d); c.height = Math.round(h * d)
      ctx.setTransform(d, 0, 0, d, 0, 0)
    }
    const veiled = () => host.querySelector<HTMLElement>('.seg')?.dataset.v === 'veiled'
    // Same grid as the CSS dots: 24px tiles centred horizontally, dot at 1px into each tile.
    const ox = () => ((((w / 2 - G / 2 + 1.5) % G) + G) % G)
    const mark = (x: number, y: number, now: number) => {
      const o = ox(), gx = Math.round((x - o) / G) * G + o, gy = Math.round((y - 1.5) / G) * G + 1.5
      pts.set(gx + ',' + gy, { x: gx, y: gy, t: now, life: LIFE })
    }
    const draw = (now: number) => {
      raf = 0
      ctx.clearRect(0, 0, w, h)
      const v = veiled()
      for (const [k, p] of pts) {
        if (v && p.life > FAST) { p.life = FAST; p.t = now }
        const a = 1 - (now - p.t) / p.life
        if (a <= 0) { pts.delete(k); continue }
        ctx.fillStyle = `rgba(255, 216, 74, ${(a * a * 0.9).toFixed(3)})`
        ctx.beginPath(); ctx.arc(p.x, p.y, 1.2 + a * 0.9, 0, Math.PI * 2); ctx.fill()
      }
      if (pts.size) raf = requestAnimationFrame(draw)
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || veiled()) { last = null; return }
      const r = host.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, now = performance.now()
      // Fill the gaps of a fast move so the trail stays continuous.
      const steps = last ? Math.min(40, Math.ceil(Math.hypot(x - last.x, y - last.y) / (G / 2))) : 1
      for (let i = 1; i <= steps; i++) mark(last ? last.x + ((x - last.x) * i) / steps : x, last ? last.y + ((y - last.y) * i) / steps : y, now)
      last = { x, y }
      if (!raf) raf = requestAnimationFrame(draw)
    }
    const leave = () => { last = null }
    const kick = () => { if (!raf && pts.size) raf = requestAnimationFrame(draw) }
    size()
    const ro = new ResizeObserver(size)
    ro.observe(host)
    host.addEventListener('pointermove', move)
    host.addEventListener('pointerleave', leave)
    host.addEventListener('click', kick)
    return () => { ro.disconnect(); host.removeEventListener('pointermove', move); host.removeEventListener('pointerleave', leave); host.removeEventListener('click', kick); cancelAnimationFrame(raf) }
  }, [])
  return <canvas ref={cv} className="hm-trail" aria-hidden="true" />
}

function Hero() {
  const [go, setGo] = useState(false)
  useEffect(() => { const t = window.setTimeout(() => setGo(!still()), 0); return () => clearTimeout(t) }, [])
  return (
    <section className={`hm-hero dots ${go ? 'go' : ''}`} aria-labelledby="hm-h1" onPointerMove={dotLight}>
      <div className="wrap">
        <div>
          <h1 id="hm-h1"><span className="hm-l"><span>Privacy control</span></span><span className="hm-l"><span>for Robinhood Chain.</span></span></h1>
          <p className="hm-sub">Wallet privacy tooling for Robinhood Chain: exposure analysis, one-time receiving addresses and approval management.</p>
          <div className="hm-acts">
            <Link to="/reveal" className="btn lg">Check a wallet</Link>
            <Link to="/receive" className="btn lg ghost">Create a pay link</Link>
          </div>
          <p className="hm-note">The record beside this text is an illustrative sample. Its addresses and amounts are made up.</p>
          <div className="hm-legend" aria-hidden="true">
            <span><i className="y" />Exposed to anyone</span>
            <span><i className="b" />A link an observer could no longer make</span>
            <span><i className="p" />Still public either way</span>
          </div>
        </div>
        <Record />
      </div>
      <Trail />
    </section>
  )
}

/* ------------------------------------------------------------------ 2. what one address tells a stranger */
const LEAKS: [string, string, ReactNode][] = [
  ['Where the money first came from', 'The first deposit names the exchange or person who funded you.', <>First funded by <span className="f mark"><span>0xB41d…09aE, labeled exchange hot wallet</span></span>, Nov 2, 14:07 UTC</>],
  ['Who pays you, and how often', 'Repeat payers show up as a pattern, and the pattern shows who they are to you.', <><span className="f mark"><span>0x19Ab…77d2</span></span> paid this address 3 times, 1,250.00 USDG each</>],
  ['What you let contracts spend', 'Old approvals stay open until you close them, and anyone can read them.', <>Approved <span className="f mark"><span>0x3fC9…a1D8</span></span> to spend <span className="f mark"><span>unlimited USDG</span></span></>],
  ['When you are awake', 'Timestamps on every transfer add up to a daily rhythm and a time zone.', <>Transfers cluster <span className="f mark"><span>between 08:00 and 11:30 UTC</span></span></>],
  ['What you hold', 'Anyone who pays you can check your balance before they negotiate.', <>Holds <span className="f mark"><span>14,820.55 USDG and 0.420 ETH</span></span> at this address</>],
]

/* Held like the diagram below: the section pins, and each scroll step reads one more fact. */
function useHold(ref: RefObject<HTMLElement | null>, steps: number, size: number) {
  const [held, setHeld] = useState(false)
  const [s, setS] = useState(1)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 761px) and (prefers-reduced-motion: no-preference)')
    const sync = () => setHeld(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  useEffect(() => {
    if (!held) return
    let ticking = false
    const frame = () => {
      ticking = false
      const e = ref.current
      if (!e) return
      const r = e.getBoundingClientRect()
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)))
      setS(Math.min(steps, Math.floor(p / size) + 1))
    }
    const on = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame) } }
    frame()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on) }
  }, [held, ref, steps, size])
  return [held, s] as const
}

function Exposes() {
  const ref = useRef<HTMLElement>(null)
  const [held, s] = useHold(ref, LEAKS.length, 0.19)
  return (
    <section ref={ref} className={`hm-sec hm-exp ${held ? 'held' : ''}`} id="exposes" aria-labelledby="hm-exp">
      <div className="wrap hm-split hold">
        <div className="hm-stick dots" onPointerMove={dotLight}>
          <h2 className="hm-h2" id="hm-exp">What one address tells a stranger</h2>
          <p className="hm-lede">No hacking involved. Each line is read straight from the public chain by anyone who has the address.</p>
          {held && <>
            <div className="hm-count" aria-hidden="true"><span key={s} className="n">{s}</span></div>
            <p className="hm-count-l" aria-hidden="true">of {LEAKS.length} facts read so far, from one address</p>
          </>}
        </div>
        <div className="exp-r">
          <ul className="leaks">
            {LEAKS.map(([h, p, strip], i) => (
              <li key={h} className={!held ? 'lit' : i === s - 1 ? 'lit on' : ''}>
                <h3>{h}</h3>
                <p>{p}</p>
                <div className="paperstrip">{strip}</div>
              </li>
            ))}
          </ul>
          {held && (
            <div className="exp-sheet" aria-hidden="true">
              <span className="pv-tag">Sample</span>
              {LEAKS.map(([h, , strip], i) => <p key={h} className={i < s ? (i === s - 1 ? 'lit new' : 'lit') : ''}>{strip}</p>)}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ 3. why it matters: the scale change */
/* What one payment opens. Illustrative values only, the same made-up wallet as the hero record. */
const FILE: [string, string, string][] = [
  ['Dec 18', 'In from 0x51c4…9e02', '+2,400 USDG'],
  ['Dec 17', 'Out to 0x8d2a…441f', '−950 USDG'],
  ['Dec 12', 'Swap on a DEX', '1.2 TSLA'],
  ['Nov 18', 'In from 0x51c4…9e02', '+2,400 USDG'],
  ['Nov 17', 'Out to 0x8d2a…441f', '−950 USDG'],
  ['Nov 3', 'In from exchange hot wallet', '+5,000 USDG'],
]

function Matters() {
  const words = 'One payment shows the payer'.split(' ')
  return (
    <section className="hm-paper dots" aria-labelledby="hm-why">
      <div className="wrap hm-why-g">
        <div>
          <h2 className="hm-giant" id="hm-why">
            {words.map((w, i) => <span key={i}><span className="ww" style={v('--i', i)}>{w}</span>{' '}</span>)}
            <span className="f mark on"><span className="ww" style={v('--i', words.length)}>your whole file.</span></span>
          </h2>
          <div className="cols">
            <p>The payer, their accountant and anyone who later finds the transaction can open your address and read it. Nothing needs to be broken. This is how a public chain works.</p>
            <p>Past history cannot be erased. What you can change is what the next payment reveals, and whether it can be tied to the wallet you already use.</p>
          </div>
        </div>
        <figure className="hm-file" aria-label="Illustrative sample: the payment history anyone can read for an address">
          <figcaption><b>0x7a3f…c91e</b><span>Illustrative sample</span></figcaption>
          <ol>
            {FILE.map(([d, what, amt], i) => (
              <li key={i} style={v('--i', i)}>
                <span className="hf-d">{d}</span>
                <span className="hf-w"><mark>{what}</mark></span>
                <span className="hf-a">{amt}</span>
              </li>
            ))}
          </ol>
          <p>Same payer every month, same rent every month. Anyone with the address can read the pattern.</p>
        </figure>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ 4. how it works: ERC-5564, held while it plays */
const STEPS: [string, string][] = [
  ['Look up', 'The sender reads your meta-address from the ERC-6538 registry.'],
  ['Derive', 'From it and a fresh key, the sender computes a one-time address only you can spend from.'],
  ['Pay and announce', 'Funds go to that address, and the fresh public key goes out through the announcer.'],
  ['Scan', 'Your viewing key reads the announcements and finds the payments that are yours.'],
  ['Sweep', 'You move the funds to a wallet you choose. The sweep is public, so a wallet already known as yours links to the one-time address. Gas for the sweep comes from a separate source.'],
]
const ACTIVE: Record<number, string[]> = { 1: ['registry', 'sender'], 2: ['sender', 'ot'], 3: ['sender', 'ot', 'announcer'], 4: ['announcer', 'wallet'], 5: ['ot', 'wallet', 'gas'] }
const FIRST: Record<string, number> = { sender: 1, registry: 1, ot: 2, announcer: 3, wallet: 4, gas: 5 }
const EDGE_STEP: Record<string, number> = { e1: 1, e2: 3, e3: 3, e4: 4, e5: 5, e6: 5 }

function Node({ id, s, all, x, y, w, h, t, sub, mono, ot }: { id: string; s: number; all: boolean; x: number; y: number; w: number; h: number; t: string; sub?: string; mono?: string; ot?: boolean }) {
  const cls = ['fnode', ot ? 'ot' : '', all || FIRST[id] <= s ? 'seen' : '', all || ACTIVE[s]?.includes(id) ? 'on' : ''].join(' ')
  const two = sub || mono
  return (
    <g className={cls}>
      <rect x={x} y={y} width={w} height={h} rx={12} style={id === 'gas' ? { strokeDasharray: '5 5' } : undefined} />
      <text className="t" x={x + 18} y={y + (two ? h / 2 - 4 : h / 2 + 6)} fontSize={18} fontWeight={500}>{t}</text>
      {sub && <text className="s" x={x + 18} y={y + h / 2 + 18} fontSize={13.5}>{sub}</text>}
      {mono && <text className="a" x={x + 18} y={y + h / 2 + 18} fontSize={11.5}>{mono}</text>}
    </g>
  )
}

function Edge({ id, d, s, all, sig, gas, label, lx, ly }: { id: string; d: string; s: number; all: boolean; sig?: boolean; gas?: boolean; label?: string; lx?: number; ly?: number }) {
  const on = all || EDGE_STEP[id] <= s
  return (
    <>
      <path d={d} className={`edge ${gas ? 'gas' : ''}`} />
      {!gas && <path d={d} pathLength={1} className={`edge-on ${sig ? 'sig' : ''} ${on ? 'on' : ''}`} />}
      {label && <text x={lx} y={ly} textAnchor="middle" className={`elabel ${on ? 'on' : ''}`}>{label}</text>}
    </>
  )
}

function How() {
  const ref = useRef<HTMLElement>(null)
  const [held, s] = useHold(ref, 5, 0.19)
  const all = !held
  const p = { s, all }
  return (
    <section ref={ref} className={`hm-how ${held ? 'held' : ''}`} id="how" aria-labelledby="hm-how">
      <div className="hold wrap">
        <div className="how-head">
          <h2 className="hm-h2" id="hm-how">A fresh address for every payment</h2>
          <p>Veilmere uses ERC-5564 stealth addresses. The sender derives a new address that only you can spend from, then tells you where to look.</p>
        </div>
        <div className="flow dots" onPointerMove={dotLight}>
          <svg className="wide" viewBox="0 0 1280 560" role="img" aria-label="ERC-5564 payment flow. The sender reads your meta-address from the registry, pays a derived one-time address and posts an announcement. You scan the announcements with your viewing key and sweep the funds, paying gas from a separate source.">
            <Edge id="e1" d="M180 262 C 240 262 240 88 300 88" label="reads your meta-address" lx={236} ly={160} {...p} />
            <Edge id="e2" d="M180 280 H760" sig label="sends funds" lx={470} ly={268} {...p} />
            <Edge id="e3" d="M180 298 C 240 298 240 472 300 472" label="posts the fresh public key" lx={236} ly={404} {...p} />
            <Edge id="e4" d="M650 472 C 900 472 1185 460 1185 322" label="scan with your viewing key" lx={930} ly={494} {...p} />
            <Edge id="e5" d="M960 280 H1090" sig label="sweep" lx={1025} ly={268} {...p} />
            <Edge id="e6" d="M860 380 V322" gas {...p} />
            <Node id="sender" x={0} y={240} w={180} h={80} t="Sender" sub="any wallet that pays you" {...p} />
            <Node id="registry" x={300} y={40} w={350} h={96} t="Registry, ERC-6538" mono={REGISTRY} {...p} />
            <Node id="announcer" x={300} y={424} w={350} h={96} t="Announcer, ERC-5564" mono={ANNOUNCER} {...p} />
            <Node id="ot" x={760} y={240} w={200} h={80} t="One-time address" sub="new for each payment" ot {...p} />
            <Node id="wallet" x={1090} y={240} w={190} h={80} t="You" sub="keys stay with you" {...p} />
            <Node id="gas" x={760} y={380} w={200} h={56} t="Separate gas source" {...p} />
          </svg>
          <svg className="narrow" viewBox="0 0 360 600" role="img" aria-label="ERC-5564 payment flow, top to bottom: registry, sender, announcer, one-time address, your wallet.">
            <Edge id="e1" d="M100 130 V82" {...p} />
            <Edge id="e2" d="M30 162 C 6 162 6 432 30 432" sig {...p} />
            <Edge id="e3" d="M100 194 V250" {...p} />
            <Edge id="e4" d="M330 286 C 354 286 354 552 330 552" {...p} />
            <Edge id="e5" d="M180 464 V520" sig {...p} />
            <Node id="registry" x={30} y={0} w={300} h={82} t="Registry, ERC-6538" sub="holds your meta-address" {...p} />
            <Node id="sender" x={30} y={130} w={300} h={64} t="Sender" {...p} />
            <Node id="announcer" x={30} y={250} w={300} h={72} t="Announcer, ERC-5564" sub="one announcement per payment" {...p} />
            <Node id="ot" x={30} y={400} w={300} h={64} t="One-time address" sub="new for each payment" ot {...p} />
            <Node id="wallet" x={30} y={520} w={300} h={64} t="You" sub="scan, then sweep" {...p} />
          </svg>
        </div>
        <div>
          <ol className="hm-steps">
            {STEPS.map(([b, t], i) => <li key={b} className={held && i === s - 1 ? 'on' : ''}><b>{b}</b><span>{t}</span></li>)}
          </ol>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ 5. what you can do */
/* Small previews on the three main cards. Same illustrative sample as the hero record. */
const Tick = () => <svg className="pv-tick" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8.5l3 3 7-7" /></svg>
const PREVIEW: Record<string, ReactNode> = {
  receive: (
    <div className="pv pv-recv" aria-hidden="true">
      <span className="pv-link">veilmere.xyz/pay#st:eth:0x7a3f…c91e</span>
      <span className="pv-row" style={{ '--j': 0 } as CSSProperties}><i>Payment 1</i><b>0x9b2e…41a0</b></span>
      <span className="pv-row" style={{ '--j': 1 } as CSSProperties}><i>Payment 2</i><b>0x3c71…d8f5</b></span>
      <span className="pv-row" style={{ '--j': 2 } as CSSProperties}><i>Payment 3</i><b>0xe40d…7b19</b></span>
    </div>
  ),
  send: (
    <div className="pv pv-send" aria-hidden="true">
      <span className="pv-h">Before you send</span>
      <span className="pv-row" style={{ '--j': 0 } as CSSProperties}><Tick /><i>Paying wallet read from public data</i></span>
      <span className="pv-row" style={{ '--j': 1 } as CSSProperties}><Tick /><i>Address checked for lookalikes</i></span>
      <span className="pv-row" style={{ '--j': 2 } as CSSProperties}><Tick /><i>What becomes connected, listed</i></span>
    </div>
  ),
  reveal: (
    <div className="pv pv-rev" aria-hidden="true">
      <svg className="pv-ring" viewBox="0 0 64 64" width="72" height="72"><circle cx="32" cy="32" r="27" /><circle className="on" cx="32" cy="32" r="27" pathLength="100" /></svg>
      <b className="pv-num">58</b>
      <span className="pv-facts">
        <span className="pv-row" style={{ '--j': 0 } as CSSProperties}><i>Holdings</i><mark>14,820 USDG</mark></span>
        <span className="pv-row" style={{ '--j': 1 } as CSSProperties}><i>First funded by</i><mark>exchange hot wallet</mark></span>
      </span>
    </div>
  ),
  approvals: (
    <div className="pv pv-appr" aria-hidden="true">
      <span className="pv-h">Can move your tokens</span>
      <span className="pv-row" style={{ '--j': 0 } as CSSProperties}><i>USDG to 0x5b1e…7c02</i><mark>Unlimited</mark></span>
      <span className="pv-row" style={{ '--j': 1 } as CSSProperties}><i>WETH to 0x8a44…19fd</i><b>0.5 WETH</b></span>
      <span className="pv-row" style={{ '--j': 2 } as CSSProperties}><i>TSLA to 0x2e9c…b3a1</i><mark>Unlimited</mark></span>
    </div>
  ),
}

const MAIN: [string, string, string, string, string][] = [
  ['/reveal', 'reveal', 'Reveal', 'Paste any address and see what a stranger can read: holdings, where its first funds came from, and the steps that reduce it.', 'Check an address'],
  ['/receive', 'receive', 'Receive', 'Create your keys and a pay link. Every payer pays a new one-time address, so payments are not listed under your wallet.', 'Create a pay link'],
  ['/approvals', 'approvals', 'Approvals', 'See which contracts can move your tokens, flag risky ones and revoke them from your own wallet.', 'Check approvals'],
]
const MORE: [string, string, string, string][] = [
  ['/account', 'account', 'Account', 'Find payments at your one-time addresses and sweep them.'],
  ['/send', 'send', 'Send', 'Pay a link or a meta-address, with a check before you sign.'],
  ['/payroll', 'payroll', 'Payroll', 'Pay a CSV of people, each to a new address.'],
  ['/contacts', 'contacts', 'Contacts', 'Save who you pay, encrypted in this browser.'],
  ['/portfolio', 'portfolio', 'Portfolio', 'Add up what sits at your one-time addresses.'],
  ['/vault', 'vault', 'Key Vault', 'Split your keys into shares and restore them.'],
  ['/agents', 'agents', 'Agents', 'Let an agent get a one-time address over MCP.'],
  ['/tools', 'all', 'All tools', 'Every tool and its status, on one page.'],
]

function Products() {
  return (
    <section className="hm-sec alt" id="products" aria-labelledby="hm-prod">
      <div className="wrap">
        <h2 className="hm-h2" id="hm-prod">More than a private payment</h2>
        <p className="hm-lede">Receiving privately is one part. Veilmere also shows what your wallet exposes, who can move your tokens, and what gives you away by accident.</p>
        <ul className="pg-main">
          {MAIN.map(([to, ic, n, d, a], i) => (
            <li key={to} style={{ '--i': i } as CSSProperties}>
              <Link to={to} className="pg-card pg-big">
                <span className="pg-pv">{PREVIEW[ic]}<span className="pv-tag">Sample</span></span>
                <span className="pg-t"><span className="pg-ico sm">{ICONS[ic]}</span><b className="pg-n">{n}</b></span>
                <span className="pg-d">{d}</span>
                <span className="pg-a">{a}</span>
              </Link>
            </li>
          ))}
        </ul>
        <ul className="pg-more">
          {MORE.map(([to, ic, n, d], i) => (
            <li key={to} style={{ '--i': i + 3 } as CSSProperties}>
              <Link to={to} className="pg-card">
                <span className="pg-ico">{ICONS[ic]}</span>
                <b className="pg-n">{n}</b>
                <span className="pg-d">{d}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ 6. who can see what */
const Pub = ({ children }: { children: ReactNode }) => <span className="pub">{children}</span>
/** The one-time cell first shows what a reused address would show, then that mark lifts off. */
const Unl = ({ was }: { was?: string }) => was
  ? <span className="flip"><span className="was" aria-hidden="true"><Pub>{was}</Pub></span><span className="unl">Unlinkable</span></span>
  : <span className="unl">Unlinkable</span>

/** Plays a section's entrance once when it scrolls into view. Returns '' when motion is off or the section
 *  is already on screen at load, so the final state shows without waiting. */
function useReveal<T extends HTMLElement>(threshold = 0.3) {
  const ref = useRef<T>(null)
  const [st, setSt] = useState<'' | 'rv' | 'rv seen'>('')
  useEffect(() => {
    const e = ref.current
    if (!e || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return
    if (e.getBoundingClientRect().top < innerHeight * 0.8) return
    setSt('rv')
    const io = new IntersectionObserver(([x]) => { if (x.isIntersecting) { io.disconnect(); setSt('rv seen') } }, { threshold })
    io.observe(e)
    return () => io.disconnect()
  }, [threshold])
  return [ref, st] as const
}
const ix = (i: number) => ({ '--i': i } as CSSProperties)

/** Column heads: three payments into one reused address, or into three separate one-time addresses. */
const ColHead = ({ kind }: { kind: 'reused' | 'onetime' }) => (
  <span className="vh">
    <svg viewBox="0 0 84 44" width="84" height="44" aria-hidden="true">
      {[8, 22, 36].map((y) => <circle key={y} cx="6" cy={y} r="3" className="vh-p" />)}
      {kind === 'reused'
        ? <>{[8, 22, 36].map((y) => <path key={y} d={`M10 ${y} C40 ${y} 50 22 70 22`} className="vh-l" />)}<circle cx="74" cy="22" r="6" className="vh-r" /></>
        : <>{[8, 22, 36].map((y) => <path key={y} d={`M10 ${y} H68`} className="vh-l" />)}{[8, 22, 36].map((y) => <circle key={y} cx="73" cy={y} r="4.5" className="vh-o" />)}</>}
    </svg>
    <b>{kind === 'reused' ? 'Reused address' : 'One-time address'}</b>
    <small>{kind === 'reused' ? 'Every payment lands on one address' : 'Each payment gets a new address'}</small>
  </span>
)

function Visibility() {
  const ref = useRef<HTMLDivElement>(null)
  const [st, setSt] = useState<'' | 'anim' | 'anim seen'>('')
  useEffect(() => {
    const e = ref.current
    if (!e || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return
    if (e.getBoundingClientRect().top < innerHeight * 0.8) return // already in view on load: show the final state
    setSt('anim')
    const io = new IntersectionObserver(([x]) => { if (x.isIntersecting) { io.disconnect(); setSt('anim seen') } }, { threshold: 0.35 })
    io.observe(e)
    return () => io.disconnect()
  }, [])
  return (
    <section className="hm-sec" id="visibility" aria-labelledby="hm-vis">
      <div className="wrap">
        <h2 className="hm-h2" id="hm-vis">Who can see what</h2>
        <p className="hm-lede">A reused address next to a one-time address. Some things change. Some never will.</p>
        <div className={`hm-tbl ${st}`} ref={ref}>
          <table>
            <thead><tr><th scope="col"><span className="vh-q">What someone can read</span></th><th scope="col"><ColHead kind="reused" /></th><th scope="col"><ColHead kind="onetime" /></th></tr></thead>
            <tbody className="chg">
              <tr className="grp"><th colSpan={3} scope="rowgroup">What a one-time address changes</th></tr>
              <tr><th scope="row">Your main wallet and its balance</th><td data-h="Reused"><Pub>Linked to the payment</Pub></td><td data-h="One-time"><Unl was="Linked to the payment" /><small>for the payment itself</small></td></tr>
              <tr><th scope="row">That two payments reached the same person</th><td data-h="Reused"><Pub>Visible</Pub></td><td data-h="One-time"><Unl was="Visible" /></td></tr>
            </tbody>
            <tbody className="same">
              <tr className="grp"><th colSpan={3} scope="rowgroup">What stays the same</th></tr>
              <tr><th scope="row">Transaction hash and amount</th><td colSpan={2} className="both" data-h="Both">Public either way</td></tr>
              <tr><th scope="row">Payer address</th><td colSpan={2} className="both" data-h="Both">Public either way</td></tr>
              <tr><th scope="row">Your token approvals</th><td colSpan={2} className="both" data-h="Both">Public either way<small>until you revoke them</small></td></tr>
              <tr><th scope="row">Your history before today</th><td colSpan={2} className="both" data-h="Both">Stays public either way</td></tr>
              <tr><th scope="row">A first transfer from a wallet that knows you</th><td colSpan={2} className="both" data-h="Both">Links either way</td></tr>
              <tr><th scope="row">The sweep, if gas came from your main wallet</th><td data-h="Reused">Not applicable</td><td data-h="One-time">Links<small>fund gas from a separate source</small></td></tr>
              <tr><th scope="row">A sweep to a wallet already known as yours</th><td data-h="Reused">Not applicable</td><td data-h="One-time">Links<small>sweep to a fresh wallet instead</small></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ 7. what it rests on */
const TESTED = ['Stealth address derivation', 'Pay links and handles', 'Account scan and sweep', 'Payroll runs', 'Approvals and revoke', 'Agent receive over MCP', 'Key Vault shares', 'Encrypted contacts and backups', 'API and HTTP handlers', 'Exposure fixes and compare', 'Token concentration', 'Address poisoning checks', 'Portfolio totals', 'RPC failure handling']

function Addr({ name, value, job }: { name: string; value: string; job: string }) {
  const [done, setDone] = useState(false)
  return (
    <div>
      <b>{name}</b>
      <code>{value}</code>
      <p>{job}</p>
      <span className="hm-addr-act">
        <button type="button" className="ghost sm" onClick={() => void navigator.clipboard.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1400) })}>{done ? 'Copied' : 'Copy address'}</button>
        <a className="btn ghost sm" href={`${EXPLORER}/address/${value}`} target="_blank" rel="noreferrer">Open on the explorer</a>
      </span>
    </div>
  )
}

function Proof() {
  const [ref, st] = useReveal<HTMLElement>()
  return (
    <section ref={ref} className={`hm-sec alt ${st}`} id="proof" aria-labelledby="hm-proof">
      <div className="wrap hm-split">
        <div>
          <h2 className="hm-h2" id="hm-proof">What it rests on</h2>
          <p className="hm-lede">Veilmere deploys no contracts of its own. Payments go through the two standard contracts below, so you can check them on the explorer before you pay.</p>
          <div className="hm-addr">
            <Addr name="Announcer, ERC-5564" value={ANNOUNCER} job="Emits the announcement the receiver scans for." />
            <Addr name="Registry, ERC-6538" value={REGISTRY} job="Stores each receiver's public meta-address." />
          </div>
        </div>
        <div className="hm-tests">
          <h3>Covered by the test suite</h3>
          <ul>{TESTED.map((t, i) => <li key={t} style={ix(i)}><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8.5l3 3L13 4.5" pathLength={1} /></svg>{t}</li>)}</ul>
          <p className="hm-stmt"><b>Not audited.</b> No outside firm has reviewed this code. Start with a small amount and read what you sign.</p>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ 8. developers */
const API_ROWS: [string, string, string][] = [
  ['GET', '/reveal/{address}', 'what one address exposes'],
  ['GET', '/approvals/{address}', 'active allowances'],
  ['GET', '/holders/{token}', 'largest holders'],
  ['GET', '/stats', 'chain and service stats'],
  ['GET', '/tokens', 'stock tokens and prices'],
  ['GET', '/market', 'mint and burn by token'],
  ['GET', '/transfers', 'recent large transfers'],
  ['GET', '/handle/{name}', 'handle to pay link'],
  ['GET', '/batch-reveal?a=…', 'exposure of many addresses'],
  ['POST', '/mcp', 'JSON-RPC for agents'],
]
const MCP_ROWS: [string, string, string][] = [
  ['', 'create_receive_address', 'new one-time address'],
  ['', 'reveal_address', 'exposure of one address'],
  ['', 'batch_reveal', 'exposure of many'],
  ['', 'approvals', 'active allowances, read only'],
  ['', 'exposure_fixes', 'steps that reduce a score'],
  ['', 'compare_addresses', 'what two addresses share'],
  ['', 'resolve_handle', 'handle to meta-address'],
  ['', 'wallet_assets', 'assets at an address'],
  ['', 'token_holders', 'largest holders of a token'],
  ['', 'token_concentration', 'who holds the supply'],
  ['', 'list_tokens', 'stock tokens on the chain'],
]
const Rows = ({ head, rows }: { head: string; rows: [string, string, string][] }) => (
  <>
    <p className="ep-h">{head}</p>
    <ul className="ep">{rows.map(([m, p, d], i) => <li key={p} style={ix(i)}>{m && <i>{m}</i>}<code>{p}</code><span>{d}</span></li>)}</ul>
  </>
)

function Developers() {
  const [tab, setTab] = useState<'api' | 'mcp'>('api')
  const tabs: ['api' | 'mcp', string][] = [['api', 'HTTP API'], ['mcp', 'MCP']]
  const [ref, st] = useReveal<HTMLElement>()
  return (
    <section ref={ref} className={`hm-sec ${st}`} id="developers" aria-labelledby="hm-dev">
      <div className="wrap hm-split">
        <div>
          <h2 className="hm-h2" id="hm-dev">For developers and agents</h2>
          <p className="hm-lede">The checks the app runs are open over HTTP and over MCP, so scripts and agents can use them. An agent can ask for a one-time address and pay into it.</p>
          <div className="hm-tabs" role="tablist" aria-label="Interface"
            onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const n = tab === 'api' ? 'mcp' : 'api'; setTab(n); document.getElementById(`hm-t-${n}`)?.focus() } }}>
            {tabs.map(([k, l]) => (
              <button key={k} type="button" role="tab" id={`hm-t-${k}`} aria-selected={tab === k} aria-controls={`hm-p-${k}`} tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>
          <Link to="/api" className="btn ghost hm-ref">Read the API and MCP reference</Link>
        </div>
        <div className="hm-code">
          {tab === 'api' ? (
            <div role="tabpanel" id="hm-p-api" aria-labelledby="hm-t-api" tabIndex={0}>
<Rows head="Read endpoints on the same origin" rows={API_ROWS} />
            </div>
          ) : (
            <div role="tabpanel" id="hm-p-mcp" aria-labelledby="hm-t-mcp" tabIndex={0}>
<Rows head="POST /mcp, tools/call" rows={MCP_ROWS} />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ 9, 10, 11 */
const STAGES = [['Live', 'Live now'], ['In build', 'In build'], ['Planned', 'Planned'], ['In research', 'In research']] as const
function Research() {
  const [ref, st] = useReveal<HTMLElement>()
  return (
    <section ref={ref} className={`hm-sec alt ${st}`} id="research" aria-labelledby="hm-res">
      <div className="wrap">
        <h2 className="hm-h2" id="hm-res">What works today, and what is next</h2>
        <p className="hm-lede">Built, being built, planned and still being studied. No dates.</p>
        <dl className="hm-st">
          {STAGES.map(([k, label], i) => {
            const rows = ROADMAP.filter((x) => x.status === k)
            return (
              <div key={k} style={ix(i)}>
                <dt>{label}<span className="tnum">{rows.length}</span></dt>
                <dd>{rows.map((x, j) => <span key={x.name}>{j > 0 && ', '}{x.to ? <Link to={x.to}>{x.name}</Link> : x.name}</span>)}</dd>
              </div>
            )
          })}
        </dl>
        <Link to="/roadmap" className="btn ghost hm-st-a">See the roadmap</Link>
      </div>
    </section>
  )
}

const FAQ: [string, string][] = [
  ['Can anyone still see my payments?', 'Yes. Transaction hashes, amounts and the payer stay public. What changes is that the payment to a one-time address is unlinkable to your main wallet. That holds for the payment itself. Sweeping to a wallet already known as yours links the one-time address to it in public, so sweep to a fresh wallet or spend from the one-time address directly.'],
  ['Can it clean up my past history?', 'No. What is on the chain stays there. Veilmere changes what future payments reveal.'],
  ['What if the payer already knows my wallet?', 'A first transfer from a wallet that knows you still links. A one-time address helps against people who do not know you yet.'],
  ['Who pays gas to sweep?', 'You do, and it must come from a separate source. Gas sent from your main wallet ties the two together.'],
  ['Do I need to connect a wallet to check exposure?', 'No. Reveal reads public data for any address you paste.'],
  ['Does anyone see which addresses I check?', 'Yes. Lookups go through this site\'s server or the public Robinhood Chain RPC, and both see your IP address and the addresses you check. A mode that uses your own RPC is planned.'],
  ['Is it audited?', 'No. Treat it as unaudited software and start with small amounts.'],
]

function Questions() {
  return (
    <section className="hm-sec" id="faq" aria-labelledby="hm-faq">
      <div className="wrap hm-split">
        <div className="faq-l"><h2 className="hm-h2" id="hm-faq">Questions</h2><p className="hm-lede">The short answers. The limits are written out in full in the docs.</p><Link to="/docs" className="btn ghost">Read the docs</Link></div>
        <div className="hm-faq">
          {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </div>
      </div>
    </section>
  )
}

/** Closing drawing: one wallet hands out a pay link, and each payer lands on a different one-time address. */
/* The dot grid brightens a little around the pointer. Only a CSS variable changes, so nothing re-renders. */
function dotLight(e: React.PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return
  const r = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`)
  e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`)
}

function CloseArt({ on }: { on: boolean }) {
  const outs = [40, 100, 160, 220, 280]
  return (
    <svg className={`hm-close-art ${on ? 'on' : ''}`} viewBox="0 0 520 320" role="img" aria-label="One pay link leads to five separate one-time addresses">
      <circle cx="54" cy="160" r="26" className="ca-w" />
      <text x="54" y="210" textAnchor="middle" className="ca-t ca-mute">you</text>
      <text x="458" y="312" textAnchor="middle" className="ca-t ca-mute">one-time addresses</text>
      <path d="M80 160 H170" className="ca-l" pathLength={1} style={ix(0)} />
      <rect x="170" y="140" width="108" height="40" rx="10" className="ca-chip" style={ix(1)} />
      <text x="224" y="165" textAnchor="middle" className="ca-t">pay link</text>
      {outs.map((y, i) => (
        <g key={y}>
          <path d={`M278 160 C350 160 380 ${y} 440 ${y}`} className="ca-l" pathLength={1} style={ix(2 + i)} />
          <circle cx="458" cy={y} r="14" className="ca-o" style={ix(3 + i)} />
        </g>
      ))}
    </svg>
  )
}

function Close() {
  const [ref, st] = useReveal<HTMLElement>(0.25)
  return (
    <section ref={ref} className={`hm-close dots ${st}`} aria-labelledby="hm-close" onPointerMove={dotLight}>
      <div className="wrap hm-close-g">
        <div>
          <h2 id="hm-close">Start with what your wallet shows today.</h2>
          <div className="hm-acts">
            <Link to="/reveal" className="btn lg">Check a wallet</Link>
            <Link to="/receive" className="btn lg ghost">Create a pay link</Link>
          </div>
        </div>
        <CloseArt on={st !== 'rv'} />
      </div>
    </section>
  )
}

export function Home() {
  return (
    <div className="home">
      <Hero />
      <Exposes />
      <Matters />
      <Products />
      <Visibility />
      <How />
      <Proof />
      <Developers />
      <Research />
      <Questions />
      <Close />
    </div>
  )
}
