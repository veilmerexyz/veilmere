import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import ToolArt from './ToolArt.tsx'
import TryIt from './TryIt.tsx'
import MySheet from './MySheet.tsx'
import type { RevealResult } from '../../core/reveal.ts'
import { api, isAddr } from '../lib.ts'
import HeroWater from './HeroWater.tsx'
import LakeWater from './LakeWater.tsx'
import { Link, Pasteable } from '../ui.tsx'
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
  veiled: 'With one-time addresses, each payment lands somewhere new. Bars cover the links an observer could no longer make. Hashes, amounts and payers stay public.',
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

/* The sheet leans a few degrees toward the mouse, with a soft light under the pointer. */
function tilt(e: React.PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse' || still()) return
  const el = e.currentTarget, r = el.getBoundingClientRect()
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
  el.style.setProperty('--ry', `${(x - 0.5) * 7}deg`)
  el.style.setProperty('--rx', `${(0.5 - y) * 5}deg`)
  el.style.setProperty('--gx', `${x * 100}%`)
  el.style.setProperty('--gy', `${y * 100}%`)
}

/** One reused address that turns into its own one-time address: the characters roll, then settle. */
function Hop({ on, to, i }: { on: boolean; to: string; i: number }) {
  const from = '0x7a3f…c91e'
  const [s, setS] = useState(from)
  useEffect(() => {
    if (!on) { setS(from); return }
    if (still()) { setS(to); return }
    let raf = 0
    const t0 = performance.now() + i * 140
    const tick = (t: number) => {
      const p = Math.max(0, Math.min(1, (t - t0) / 620))
      setS(p === 0 ? from : to.split('').map((c, k) => (k < 2 || c === '…' || k < p * to.length ? c : '0123456789abcdef'[(Math.random() * 16) | 0])).join(''))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [on, to, i])
  return <span className={`hop ${on ? 'on' : ''}`}>{s}</span>
}
const ONCE = ['0x9b2e…41a0', '0x3c71…d8f5', '0xe40d…7b19', '0x52af…0c93', '0xb8d1…6e24']

export function Record() {
  const [mode, setMode] = useState<Mode>('plain')
  const [n, setN] = useState(0)
  const raf = useRef(0)
  const cur = useRef(0)
  const touched = useRef(false)
  const [addr, setAddr] = useState('')
  const [mine, setMine] = useState<RevealResult | null>(null)
  const [note, setNote] = useState('')
  const [more, setMore] = useState(false)
  const run = useRef(0)
  const read = async (e: React.FormEvent) => {
    e.preventDefault()
    const a = addr.trim()
    if (!isAddr(a)) { setNote('Enter a full 0x address (42 characters).'); return }
    const id = ++run.current
    touched.current = true
    setNote('Reading the chain…'); setMore(true)
    try {
      const quick = await api<RevealResult>(`/reveal/${a}?mode=fast`)
      if (id !== run.current) return
      setMine(quick); set('traceable'); setNote('')
      const full = await api<RevealResult>(`/reveal/${a}`)
      if (id === run.current) setMine(full)
    } catch (err) {
      if (id === run.current) setNote((err as Error).message)
    } finally {
      if (id === run.current) setMore(false)
    }
  }
  const back = () => { run.current++; setMine(null); setAddr(''); setNote(''); setMore(false) }
  /* A writing line on the sheet itself: paste an address and press Enter. */
  const own = (
    <form className="doc-own" onSubmit={read}>
      <label htmlFor="own-a">Your address</label>
      <Pasteable set={(v) => { touched.current = true; setAddr(v) }}><input id="own-a" value={addr} onFocus={() => { touched.current = true }} onChange={(e) => setAddr(e.target.value)} placeholder="0x address" spellCheck={false} autoComplete="off" /></Pasteable>
      {mine && <button type="button" onClick={back}>Back to sample</button>}
      <p aria-live="polite">{note}</p>
    </form>
  )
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
    // Then the sheet veils itself once, unless the reader has already used the switch.
    // The countdown starts only once the sheet is really on screen, so a phone reader sees it open first.
    let t2 = 0
    const card = document.querySelector('.hm-stage')
    const io = still() || !card || !('IntersectionObserver' in window) ? null : new IntersectionObserver(([x]) => {
      if (!x.isIntersecting) return
      io?.disconnect()
      t2 = window.setTimeout(() => { if (!touched.current) setRef.current('veiled') }, 4200)
    }, { rootMargin: '0px 0px -55% 0px' })
    if (card) io?.observe(card)
    return () => { io?.disconnect(); clearTimeout(t); clearTimeout(t2); cancelAnimationFrame(raf.current) }
  }, [])
  const shown: Mode = mode
  const pick = (m: Mode) => { touched.current = true; if (m !== mode) set(m) }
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
      <div className="docwrap" onPointerMove={tilt} onPointerLeave={(e) => e.currentTarget.removeAttribute('style')}>
        {shown !== 'plain' && <i key={shown} className="scan" aria-hidden="true" />}
        {mine ? <MySheet r={mine} veiled={shown === 'veiled'} more={more} own={own} /> : <article className="doc" data-mode={shown} aria-label="Illustrative sample of the public record of one address">
          <div className="doc-hd">
            <div><b>Public record of an address</b><small>Read from BNB Chain, no login needed</small></div>
            <span className="stamp">Illustrative sample</span>
          </div>
          {own}
          <dl>
            <dt>Record for</dt><dd><F i={0} mode={shown}>0x7a3f4c19d2e8b05a6c13f9e07d41b2c8a5e9c91e</F></dd>
            <dt>First seen</dt><dd><F i={1} mode={shown}>Nov 2, 14:07 UTC</F></dd>
            <dt>First funded by</dt><dd><F i={2} mode={shown}>0xB41d…09aE <em>labeled exchange hot wallet</em></F></dd>
            <dt>Balance</dt><dd><F i={3} mode={shown}>14,820.55 USDC and 0.420 BNB</F></dd>
            <dt>Usually active</dt><dd><F i={4} mode={shown}>08:00 to 11:30 UTC</F></dd>
          </dl>
          <h3>Incoming transfers <small>payer, amount and hash still public</small></h3>
          <div className="dtx">
            <div className="r h"><span>When</span><span>Payer</span><span>Amount</span><span>Credited to</span><span>Tx hash</span></div>
            {[
              ['Dec 3, 09:14', '0x19Ab…77d2', '1,250.00 USDC', '0x8e41…c0a7'],
              ['Dec 3, 09:52', '0xC0de…5e31', '0.420 BNB', '0x2b90…1fd3'],
              ['Dec 9, 10:03', '0x19Ab…77d2', '1,250.00 USDC', '0xd6a2…83e5'],
              ['Dec 12, 08:47', '0x5d02…b6f9', '310.00 USDC', '0x41c7…a9b0'],
              ['Dec 16, 11:21', '0x19Ab…77d2', '1,250.00 USDC', '0x93fe…6d28'],
            ].map(([when, payer, amt, hash], k) => (
              <div className="r" key={hash}><span>{when}</span><span>{payer}</span><span>{amt}</span><span><Hop on={shown === 'veiled'} to={ONCE[k]} i={k} /></span><span>{hash}</span></div>
            ))}
          </div>
          <h3>Counterparties</h3>
          <dl><dt>Pays most often</dt><dd><F i={10} mode={shown}>0x19Ab…77d2, 3 transfers <em>labeled payroll sender</em></F></dd></dl>
          <h3>Token approvals</h3>
          <dl style={{ borderBottom: 0, paddingBottom: 4 }}>
            <dt>USDC</dt><dd><F i={11} mode={shown}>spender 0x3fC9…a1D8, unlimited, Oct 21</F></dd>
            <dt>WBNB</dt><dd><F i={12} mode={shown}>spender 0xA7e2…44cB, 500.00, Sep 30</F></dd>
          </dl>
          <div className="doc-foot">
            <span>Sample data, not a real wallet</span>
            <span className="count"><b>{n}</b> fields tie these records to one owner</span>
          </div>
        </article>}
      </div>
    </div>
  )
}

/* Cursor trail on the hero's dot grid. In Traceable view the dots the pointer passes over light up in
   plain white and fade over about a second and a half: every move leaves a record. In Veiled view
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
        ctx.fillStyle = `rgba(236,236,237, ${(a * a * 0.9).toFixed(3)})`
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
      <HeroWater />
      <div className="wrap">
        <div>
          <h1 id="hm-h1"><span className="hm-l"><span>Privacy control</span></span><span className="hm-l"><span>for BNB Chain.</span></span></h1>
          <p className="hm-sub">Everything on-chain is public by default. Veilmere is the privacy layer built to take it back.</p>
          <div className="hm-acts">
            <Link to="/reveal" className="btn lg">Check a wallet</Link>
            <Link to="/receive" className="btn lg ghost">Create a pay link</Link>
          </div>
          <img className="hm-3d" src="/art/mark3d.webp" alt="" width="700" height="700" />
          <HeroWater className="narrow-water" />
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
  ['Who pays you, and how often', 'Repeat payers show up as a pattern, and the pattern shows who they are to you.', <><span className="f mark"><span>0x19Ab…77d2</span></span> paid this address 3 times, 1,250.00 USDC each</>],
  ['What you let contracts spend', 'Old approvals stay open until you close them, and anyone can read them.', <>Approved <span className="f mark"><span>0x3fC9…a1D8</span></span> to spend <span className="f mark"><span>unlimited USDC</span></span></>],
  ['When you are awake', 'Timestamps on every transfer add up to a daily rhythm and a time zone.', <>Transfers cluster <span className="f mark"><span>between 08:00 and 11:30 UTC</span></span></>],
  ['What you hold', 'Anyone who pays you can check your balance before they negotiate.', <>Holds <span className="f mark"><span>14,820.55 USDC and 0.420 BNB</span></span> at this address</>],
]

const KINDS = ['Source', 'Payer', 'Approval', 'Hours', 'Balance']
const SCORE = [18, 31, 42, 49, 58]

/* Held like the diagram below: the section pins, and each scroll step reads one more fact. */
function useHold(ref: RefObject<HTMLElement | null>, steps: number, size: number) {
  const [held, setHeld] = useState(false)
  const [s, setS] = useState(1)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1101px) and (min-height: 660px) and (prefers-reduced-motion: no-preference)')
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
      const now = Math.min(steps, Math.floor(p / size) + 1)
      e.style.setProperty('--seg', String(Math.min(1, Math.max(0, p / size - (now - 1)))))
      setS(now)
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
        <div className="hm-stick">
          <h2 className="hm-h2" id="hm-exp">What one address tells a stranger</h2>
          <p className="hm-lede">No hacking involved. Each line is read straight from the public chain by anyone who has the address.</p>
          {held && <>
            <div className="hm-prog" aria-hidden="true">
              <span className="hm-prog-bar">{LEAKS.map((l, i) => <i key={l[0]} className={i < s ? 'on' : ''} />)}</span>
              <span>{s} of {LEAKS.length} facts read from one address</span>
            </div>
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
                <header className="xs-hd">
                  <div><b>File on 0x7a3f…c91e</b><span className="pv-tag">Sample</span></div>
                  <span className="xs-score"><svg viewBox="0 0 64 64" width="64" height="64"><circle cx="32" cy="32" r="27" /><circle className="on" cx="32" cy="32" r="27" pathLength="100" style={{ strokeDasharray: `${SCORE[s - 1]} 100` }} /></svg><b>{SCORE[s - 1]}</b><small>exposure</small></span>
                </header>
                {LEAKS.map(([h, , strip], i) => (
                  <div key={h} className={`xs-row ${i === s - 1 ? 'new' : ''}`}>
                    <i>{KINDS[i]}</i>
                    <p className={i < s ? (i === s - 1 ? 'lit new' : 'lit') : ''}>{strip}</p>
                  </div>
                ))}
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
  ['Dec 18', 'In from 0x51c4…9e02', '+2,400 USDC'],
  ['Dec 17', 'Out to 0x8d2a…441f', '−950 USDC'],
  ['Dec 12', 'Swap on a DEX', '1.2 TSLA'],
  ['Nov 18', 'In from 0x51c4…9e02', '+2,400 USDC'],
  ['Nov 17', 'Out to 0x8d2a…441f', '−950 USDC'],
  ['Nov 3', 'In from exchange hot wallet', '+5,000 USDC'],
]

function Matters() {
  const words = 'One payment shows the payer'.split(' ')
  return (
    <section className="hm-paper" aria-labelledby="hm-why">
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
  ['Sweep', 'You move the funds out. The sweep is public, so use a fresh wallet and fund its gas separately.'],
]
const ACTIVE: Record<number, string[]> = { 1: ['registry', 'sender'], 2: ['sender', 'ot'], 3: ['sender', 'ot', 'announcer'], 4: ['announcer', 'wallet'], 5: ['ot', 'wallet', 'gas'] }
const FIRST: Record<string, number> = { sender: 1, registry: 1, ot: 2, announcer: 3, wallet: 4, gas: 5 }
const EDGE_STEP: Record<string, number> = { e1: 1, e2: 3, e3: 3, e4: 4, e5: 5, e6: 5 }
/* A new sample address each time the loop comes round: the point of the whole diagram. */
const FRESH = ['0x9b2e…41a0', '0x3c71…d8f5', '0xe40d…7b19', '0x52af…0c93']
const STEP_MS = 3200

/** Walks the five steps while the diagram is on screen. A picked step restarts the clock from there. */
function useCycle(ref: RefObject<HTMLElement | null>, off: boolean) {
  const [s, setS] = useState(1)
  const [round, setRound] = useState(0)
  const [seen, setSeen] = useState(false)
  const [still] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const e = ref.current
    if (!e || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([x]) => setSeen(x.isIntersecting), { rootMargin: '-25% 0px -25% 0px' })
    io.observe(e)
    return () => io.disconnect()
  }, [ref])
  useEffect(() => {
    if (off || still || !seen) return
    const t = window.setTimeout(() => { if (s === 5) setRound((r) => r + 1); setS(s === 5 ? 1 : s + 1) }, STEP_MS)
    return () => clearTimeout(t)
  }, [s, seen, still, off])
  return { s, setS, round, playing: seen && !still, still }
}

/* Each actor is a lit orb with its own mark, not a box. */
const pic = (id: string) => `/art/how-${id}.webp`

function Node({ id, s, all, x, y, r, t, sub, mono, ot, at = 'below' }: { id: string; s: number; all: boolean; x: number; y: number; r: number; t: string; sub?: string; mono?: string; ot?: boolean; at?: 'above' | 'below' | 'right' }) {
  const cls = ['orb', ot ? 'ot' : '', all || FIRST[id] <= s ? 'seen' : '', all || ACTIVE[s]?.includes(id) ? 'on' : ''].join(' ')
  const right = at === 'right'
  const tx = right ? x + r + 18 : x
  const two = sub || mono
  const ty = right ? y + (two ? -3 : 6) : at === 'above' ? y - r - (two ? 40 : 22) : y + r + 32
  const anchor = right ? 'start' : 'middle'
  return (
    <g className={cls}>
      {/* rings on the water under whoever is acting */}
      <g className="ripple">
        {[0, 1, 2].map((i) => <ellipse key={i} cx={x} cy={y + r * 0.7} rx={r * 3} ry={r * 0.9} style={{ animationDelay: `${i * 0.8}s` }} />)}
      </g>
      <g className="ball">
        <circle className="halo" cx={x} cy={y} r={r * 1.9} />
        <circle className="ring" cx={x} cy={y} r={r} />
        <circle className="disc" cx={x} cy={y} r={r} />
        <circle className="arc" cx={x} cy={y} r={r + 9} pathLength={100} />
        <image className="pic" href={pic(id)} x={x - r} y={y - r} width={r * 2} height={r * 2} />
        <circle className="rim" cx={x} cy={y} r={r} />
      </g>
      <text className="t" x={tx} y={ty} textAnchor={anchor} fontSize={18} fontWeight={500}>{t}</text>
      {sub && <text key={sub} className="s" x={tx} y={ty + 22} textAnchor={anchor} fontSize={13.5}>{sub}</text>}
      {mono && <text className="a" x={tx} y={ty + 20} textAnchor={anchor} fontSize={11.5}>{mono}</text>}
    </g>
  )
}

function Edge({ id, d, s, all, sig, gas, label, lx, ly }: { id: string; d: string; s: number; all: boolean; sig?: boolean; gas?: boolean; label?: string; lx?: number; ly?: number }) {
  const on = all || EDGE_STEP[id] <= s
  return (
    <>
      <path d={d} className={`edge ${gas ? 'gas' : ''}`} />
      {!gas && <path d={d} pathLength={1} className={`edge-on ${sig ? 'sig' : ''} ${on ? 'on' : ''}`} />}
      {!gas && (all || EDGE_STEP[id] === s) && <><path d={d} pathLength={1} className="edge-tail" /><path d={d} pathLength={1} className="edge-run" /></>}
      {label && (
        // the label sits on its own line, in a capsule
        <g className={`elabel ${on ? 'on' : ''} ${all || EDGE_STEP[id] === s ? 'now' : ''}`}>
          <rect x={lx! - label.length * 3.5 - 14} y={ly! - 14} width={label.length * 7 + 28} height={28} rx={14} />
          <text x={lx} y={ly! + 5} textAnchor="middle">{label}</text>
        </g>
      )}
    </>
  )
}

/* Phones: the five steps as one path. Scrolling runs the light down it and wakes each stop. */
const STOPS: [string, string, string][] = [
  ['registry', 'Meta-address', 'st:eth:0x7a3f…c91e'],
  ['ot', 'New address', '0x9b2e…41a0'],
  ['announcer', 'Announced', '250 USDC'],
  ['wallet', 'Found by your key', '3 payments'],
  ['sender', 'Now public', 'use a fresh wallet'],
]

function HowPath() {
  const ref = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const list = ref.current
    if (!list) return
    const stops = [...list.children] as HTMLElement[]
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      list.style.setProperty('--p', '1')
      stops.forEach((li) => li.classList.add('lit'))
      return
    }
    let ticking = false
    const frame = () => {
      ticking = false
      const line = window.innerHeight * 0.66
      const r = list.getBoundingClientRect()
      list.style.setProperty('--p', String(Math.min(1, Math.max(0, (line - r.top) / Math.max(1, r.height - 40)))))
      stops.forEach((li) => li.classList.toggle('lit', li.getBoundingClientRect().top + 28 < line))
    }
    const on = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame) } }
    frame()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on) }
  }, [])
  return (
    <ol className="path" ref={ref}>
      {STEPS.map(([b, text], i) => (
        <li key={b}>
          <span className="path-orb" aria-hidden="true">
            <img src={pic(STOPS[i][0])} alt="" width="256" height="256" loading="lazy" />
          </span>
          <div className="path-card">
            <h3>{b}</h3>
            <p>{text}</p>
            <span className="path-chip"><i>{STOPS[i][1]}</i><b>{STOPS[i][2]}</b></span>
          </div>
        </li>
      ))}
    </ol>
  )
}

function How() {
  const ref = useRef<HTMLElement>(null)
  // wide screens: the page holds and scrolling walks the steps. Elsewhere it plays by itself.
  const [held, scrolled] = useHold(ref, 5, 0.19)
  const cycle = useCycle(ref, held)
  const { still } = cycle
  const s = held ? scrolled : cycle.s
  const [passes, setPasses] = useState(0)
  useEffect(() => { if (held && s === 1) setPasses((n) => n + 1) }, [held, s])
  const round = held ? Math.max(0, passes - 1) : cycle.round
  const playing = !held && cycle.playing
  const p = { s, all: still }
  const go = (n: number) => {
    const e = ref.current
    if (!held || !e) return cycle.setS(n)
    const top = e.getBoundingClientRect().top + window.scrollY
    window.scrollTo({ top: top + ((n - 1) * 0.19 + 0.12) * (e.offsetHeight - window.innerHeight), behavior: 'smooth' })
  }
  const fresh = still || s < 2 ? 'new for each payment' : FRESH[round % FRESH.length]
  return (
    <section ref={ref} className={`hm-how auto ${held ? 'held' : ''} ${playing ? 'playing' : ''}`} id="how" aria-labelledby="hm-how">
      <div className="hold wrap">
        <div className="how-head">
          <h2 className="hm-h2" id="hm-how">Every payment, a new address</h2>
          <p>Veilmere uses ERC-5564 stealth addresses. The sender derives a new address that only you can spend from, then tells you where to look.</p>
        </div>
        <div className="flow">
          <LakeWater />
          <svg className="defs" width="0" height="0" aria-hidden="true">
            <defs>
              <radialGradient id="how-halo"><stop offset="35%" stopColor="#c4c4c7" stopOpacity="0.34" /><stop offset="100%" stopColor="#c4c4c7" stopOpacity="0" /></radialGradient>
              <radialGradient id="how-disc" cx="50%" cy="28%" r="80%"><stop offset="0%" stopColor="#525255" /><stop offset="100%" stopColor="#212124" /></radialGradient>
            </defs>
          </svg>
          <svg className="wide" viewBox="0 0 1080 466" role="img" aria-label="ERC-5564 payment flow. The sender reads your meta-address from the registry, pays a derived one-time address and posts an announcement. You scan the announcements with your viewing key and sweep the funds, paying gas from a separate source.">
            <Edge id="e1" d="M134 194 C 260 190 250 70 376 70" label="reads your meta-address" lx={255} ly={130} {...p} />
            <Edge id="e2" d="M134 210 H644" sig label="sends funds" lx={390} ly={210} {...p} />
            <Edge id="e3" d="M134 226 C 260 232 250 350 376 350" label="posts the fresh public key" lx={255} ly={290} {...p} />
            <Edge id="e4" d="M464 350 C 720 350 860 330 958 241" label="scan with your viewing key" lx={766} ly={329} {...p} />
            <Edge id="e5" d="M756 210 H946" sig label="sweep" lx={851} ly={210} {...p} />
            <Edge id="e6" d="M845 104 V208" gas {...p} />
            <Node id="sender" x={90} y={210} r={44} t="Sender" sub="pays you" {...p} />
            <Node id="registry" x={420} y={70} r={44} t="Registry" sub="ERC-6538" {...p} />
            <Node id="announcer" x={420} y={350} r={44} t="Announcer" sub="ERC-5564" {...p} />
            <Node id="ot" x={700} y={210} r={56} t="One-time address" sub={fresh} ot {...p} />
            <Node id="wallet" x={990} y={210} r={44} t="You" sub="hold the keys" {...p} />
            <Node id="gas" x={845} y={70} r={34} t="Gas source" at="above" {...p} />
          </svg>
        </div>
        <HowPath />
        <div>
          <ol className="hm-steps">
            {STEPS.map(([b, text], i) => (
              <li key={b} className={!still && i === s - 1 ? 'on' : ''}>
                <button type="button" onClick={() => go(i + 1)} aria-current={!still && i === s - 1 ? 'step' : undefined}>
                  <img className="step-art" src={pic(['registry', 'ot', 'announcer', 'wallet', 'gas'][i])} alt="" width="56" height="56" /><i aria-hidden="true">{i + 1}</i><b>{b}</b><span>{text}</span>
                </button>
              </li>
            ))}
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
        <span className="pv-row" style={{ '--j': 0 } as CSSProperties}><i>Holdings</i><mark>14,820 USDC</mark></span>
        <span className="pv-row" style={{ '--j': 1 } as CSSProperties}><i>First funded by</i><mark>exchange hot wallet</mark></span>
      </span>
    </div>
  ),
  approvals: (
    <div className="pv pv-appr" aria-hidden="true">
      <span className="pv-h">Can move your tokens</span>
      <span className="pv-row" style={{ '--j': 0 } as CSSProperties}><i>USDC to 0x5b1e…7c02</i><mark>Unlimited</mark></span>
      <span className="pv-row" style={{ '--j': 1 } as CSSProperties}><i>WBNB to 0x8a44…19fd</i><b>0.5 WBNB</b></span>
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
            <li key={to} style={{ '--i': i } as CSSProperties} onPointerMove={dotLight}>
              <Link to={to} className="pg-card pg-big">
                <ToolArt name={ic} className="pg-art" />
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
            <li key={to} style={{ '--i': i + 3 } as CSSProperties} onPointerMove={dotLight}>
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
              <tr><th scope="row">Transaction hash and amount</th><td data-h="Reused">Public</td><td data-h="One-time">Public</td></tr>
              <tr><th scope="row">Payer address</th><td data-h="Reused">Public</td><td data-h="One-time">Public</td></tr>
              <tr><th scope="row">Your token approvals</th><td data-h="Reused">Public<small>until you revoke them</small></td><td data-h="One-time">Public<small>until you revoke them</small></td></tr>
              <tr><th scope="row">Your history before today</th><td data-h="Reused">Stays public</td><td data-h="One-time">Stays public</td></tr>
              <tr><th scope="row">A first transfer from a wallet that knows you</th><td data-h="Reused">Links</td><td data-h="One-time">Links</td></tr>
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
const TESTED: [string, string][] = [
  ['Receiving', 'Stealth address derivation, pay links and handles, account scan and sweep, Key Vault shares, portfolio totals and agent receive over MCP.'],
  ['Sending', 'Payroll runs, encrypted contacts and backups, and address poisoning checks.'],
  ['Exposure', 'Exposure fixes and compare, token concentration, and approvals and revoke.'],
  ['Plumbing', 'API and HTTP handlers, and what happens when the RPC fails.'],
]

function Addr({ name, value, job, art }: { name: string; value: string; job: string; art: string }) {
  const [done, setDone] = useState(false)
  return (
    <div>
      <img className="hm-addr-art" src={`/art/${art}.webp`} alt="" width="192" height="192" loading="lazy" />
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

/* Read live from this site's own public API, so anyone can repeat it with curl. */
type Stats = { block: number; blockTime: number; tokenList: number; volumeUsd24h: number }

function Live() {
  const [d, setD] = useState<Stats | null>(null)
  const [down, setDown] = useState(false)
  useEffect(() => {
    let stop = false
    const read = () => {
      if (document.hidden) return
      fetch('/stats').then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((j: Stats) => { if (!stop) { setD(j); setDown(false) } }).catch(() => { if (!stop) setDown(true) })
    }
    read()
    const t = window.setInterval(read, 6000)
    return () => { stop = true; clearInterval(t) }
  }, [])
  // the newest block and the five before it: a new read pushes the chain along
  const chain = d ? [5, 4, 3, 2, 1, 0].map((i) => d.block - i) : [0, 1, 2, 3, 4, 5]
  return (
    <div className="live">
      <div className="live-head">
        <h3><img className="live-logo" src="/bnb.svg" alt="" width="40" height="40" /><i className={down ? 'off' : ''} aria-hidden="true" />{down ? 'The chain could not be read' : 'BNB Chain, right now'}</h3>
        
      </div>
      <p className="live-big">{d ? <span key={d.block}>{d.block.toLocaleString('en-US')}</span> : <span className="live-wait" />}<small>latest block</small></p>
      <ol className="live-chain" aria-hidden="true">
        {chain.map((n, i) => <li key={n} style={ix(i)}>{d ? String(n).slice(-4) : ''}</li>)}
      </ol>
      <div className="live-foot">
        <span><b>{d ? d.tokenList : '...'}</b> tokens listed</span>
        <span>chain <b>56</b></span>
        <code className="live-cmd">curl https://veilmere.xyz/stats</code>
        <a className="btn ghost sm" href="https://github.com/veilmerexyz/veilmere" target="_blank" rel="noreferrer">Read the source</a>
      </div>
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
            <Addr name="Announcer, ERC-5564" value={ANNOUNCER} job="Emits the announcement the receiver scans for." art="ico-beacon" />
            <Addr name="Registry, ERC-6538" value={REGISTRY} job="Stores each receiver's public meta-address." art="ico-index" />
          </div>
        </div>
        <div className="hm-tests">
          <h3>Covered by the test suite</h3>
          <dl>{TESTED.map(([area, what]) => <div key={area}><dt>{area}</dt><dd>{what}</dd></div>)}</dl>
        </div>
      </div>
      <div className="wrap"><Live /></div>
    </section>
  )
}

/* ------------------------------------------------------------------ 8. developers */
const API_ROWS: [string, string, string][] = [
  ['GET', '/reveal/{address}', 'what one address exposes'],
  ['GET', '/approvals/{address}', 'active allowances'],
  ['GET', '/holders/{token}', 'largest holders'],
  ['GET', '/stats', 'chain and service stats'],
  ['GET', '/tokens', 'tokens and prices'],
  ['GET', '/market', 'prices and 24h volume'],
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
  ['', 'list_tokens', 'tokens on the chain'],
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
          <img className="hm-dev-scene" src="/art/scene-dev.webp" alt="" width="1100" height="825" loading="lazy" />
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
const STAGE_ART: Record<string, string> = { 'Swap into a one-time address': 'swap', Prove: 'prove', 'Bridge into a one-time address': 'bridge', 'Recurring payments': 'recur', 'Private Transfer': 'hidden' }
// same order as the icon sheet: live-0.webp is the first name
const LIVE_ART = ['Reveal', 'Receive, Account, Send', 'Pay pages', 'View key', 'Track', 'Approvals', 'Payroll and Contacts', 'Portfolio, Key Vault, Agents', 'Pre-send check', 'Free API and MCP']
const STAGES = [['Live', 'Live now'], ['In build', 'In build'], ['Planned', 'Planned'], ['In research', 'In research']] as const
function Research() {
  const [tab, setTab] = useState<string>('Live')
  const [ref, st] = useReveal<HTMLElement>()
  return (
    <section ref={ref} className={`hm-sec alt ${st}`} id="research" aria-labelledby="hm-res">
      <div className="wrap">
        <h2 className="hm-h2" id="hm-res">Building the privacy layer</h2>
        <p className="hm-lede">Built, being built, planned and still being studied. No dates.</p>
        <div className="hm-road-art" data-tab={tab}>
          <div className="pic" aria-hidden="true">
            <img src="/art/road-chain.webp" alt="" width="2000" height="420" loading="lazy" />
            <i className="spot" />
            {STAGES.map(([k]) => <button type="button" tabIndex={-1} key={k} data-g={k} onClick={() => setTab(k)} />)}
                      </div>
          <div className="lbl">
            {STAGES.map(([k, label]) => <button type="button" key={k} data-g={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</button>)}
          </div>
        </div>
        <div className="hm-rd">
          {STAGES.filter(([k]) => k === tab).map(([k, label], i) => {
            const rows = ROADMAP.filter((x) => x.status === k)
            return (
              <section key={k} data-s={k} style={ix(i)}>
                <h3><i data-k={k} aria-hidden="true" />{label}</h3>
                <ul>
                  {rows.map((x, j) => (
                    <li key={x.name} style={ix(j)}>
                      {STAGE_ART[x.name] && <img className="rd-art" src={`/art/ico-${STAGE_ART[x.name]}.webp`} alt="" width="192" height="192" loading="lazy" />}
                      {x.to ? <Link to={x.to}>{LIVE_ART.includes(x.name) && <picture><source media="(max-width: 760px)" srcSet={`/art/live-${LIVE_ART.indexOf(x.name)}-hp.webp`} /><img className="live-art" src={`/art/live-${LIVE_ART.indexOf(x.name)}.webp`} alt="" width="319" height="278" /></picture>}<b>{x.name}</b></Link> : <b>{x.name}</b>}
                      {(k === 'In build' || k === 'In research') && <p>{x.line}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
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
  ['Does anyone see which addresses I check?', 'Yes. Lookups go through this site\'s server or the public BNB Chain RPC, and both see your IP address and the addresses you check. A mode that uses your own RPC is planned.'],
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

function Close() {
  const [ref, st] = useReveal<HTMLElement>(0.25)
  return (
    <section ref={ref} className={`hm-close ${st}`} aria-labelledby="hm-close">
      <picture className="hm-close-bg"><source media="(max-width: 700px)" srcSet="/art/scene-close-hp.webp" width="896" height="1120" /><img className="hm-close-scene" src="/art/scene-close.webp" alt="One pay link leads to five separate one-time addresses" width="1500" height="643" loading="lazy" /></picture><div className="wrap hm-close-g">
        <div>
          <h2 id="hm-close">Start with what your wallet shows today.</h2>
          <div className="hm-acts">
            <Link to="/reveal" className="btn lg">Check a wallet</Link>
            <Link to="/receive" className="btn lg ghost">Create a pay link</Link>
          </div>
        </div>
        
      </div>
      
    </section>
  )
}

export function Home() {
  // phones give :active only once something listens for touch; browsers without scroll timelines get the rise from an observer
  useEffect(() => {
    const touch = () => {}
    document.addEventListener('touchstart', touch, { passive: true })
    const off = () => document.removeEventListener('touchstart', touch)
    if (window.CSS?.supports?.('animation-timeline: view()') || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return off
    const io = new IntersectionObserver((list) => {
      for (const x of list) if (x.isIntersecting) { x.target.classList.add('io-in'); io.unobserve(x.target) }
    }, { rootMargin: '0px 0px -8% 0px' })
    for (const e of document.querySelectorAll('.hm-sec .hm-h2, .hm-rd > *, .hm-faq details, .hm-file li, .pg-big .pg-art, .hm-close h2')) {
      e.classList.add('io-rise')
      io.observe(e)
    }
    return () => { off(); io.disconnect() }
  }, [])
  useEffect(() => {
    const end = document.querySelector('.hm-close'), dock = document.querySelector('.m-dock')
    if (!end || !dock || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([x]) => dock.classList.toggle('away', x.isIntersecting))
    io.observe(end)
    return () => io.disconnect()
  }, [])
  return (
    <div className="home">
      <Hero />
      <nav className="m-dock" aria-label="Main actions"><Link to="/reveal">Check</Link><Link to="/receive">Receive</Link><Link to="/send">Send</Link></nav>
      <Exposes />
      <Matters />
      <Products />
      <Visibility />
      <How />
      <TryIt />
      <Proof />
      <Developers />
      <Research />
      <Questions />
      <Close />
    </div>
  )
}
