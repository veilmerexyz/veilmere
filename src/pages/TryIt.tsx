import { useEffect, useRef, useState } from 'react'
import type { StealthKeys } from '../../core/stealth.ts'

type Paid = { n: number; address: string }

/* A live demo of one pay link: every press derives a real ERC-5564 one-time address in this browser,
   from a throwaway key made on the spot. Nothing is sent and the key is never stored. */
export default function TryIt() {
  const keys = useRef<StealthKeys | null>(null)
  const count = useRef(0)
  const [link, setLink] = useState('')
  const [paid, setPaid] = useState<Paid[]>([])

  const pay = async () => {
    const { generateKeys, deriveStealth } = await import('../../core/stealth.ts')
    keys.current ??= generateKeys()
    const meta = keys.current.metaAddress
    setLink(`${meta.slice(0, 14)}…${meta.slice(-6)}`)
    const n = ++count.current
    const address = deriveStealth(meta).stealthAddress
    setPaid((p) => [{ n, address }, ...p].slice(0, 4))
  }

  // Three sample payments arrive by themselves when the box is first seen; the button adds the next one.
  const box = useRef<HTMLDivElement>(null)
  const payRef = useRef(pay)
  payRef.current = pay
  useEffect(() => {
    const e = box.current
    if (!e || !('IntersectionObserver' in window)) return
    const timers: number[] = []
    const io = new IntersectionObserver(([x]) => {
      if (!x.isIntersecting) return
      io.disconnect()
      if (count.current === 0) [200, 900, 1600].forEach((ms) => timers.push(window.setTimeout(() => void payRef.current(), ms)))
    }, { threshold: 0.4 })
    io.observe(e)
    return () => { io.disconnect(); timers.forEach(clearTimeout) }
  }, [])

  return (
    <section className="hm-sec try" aria-labelledby="try-h">
      <div className="wrap try-g">
        <div>
          <h2 className="hm-h2" id="try-h">One link. Never the same address.</h2>
          <p className="hm-lede">Press the button as if you were paying. Each press makes a real one-time address in your browser. Nothing is sent. The key is thrown away, so never send funds to these.</p>
          <button type="button" className="btn lg" onClick={pay}>Pay this link</button>
        </div>
        <div className="try-box" ref={box}>
          <div className="try-link"><span>Demo pay link</span><code>{link || 'made on your first press'}</code></div>
          <ol aria-live="polite">
            {paid.map((p) => <li key={p.n}><span>Payment {p.n}</span><code>{p.address}</code></li>)}
            {Array.from({ length: 4 - paid.length }, (_, i) => <li key={`e${i}`} className="empty"><span>Payment {paid.length + i + 1}</span><i /></li>)}
          </ol>
        </div>
      </div>
    </section>
  )
}
