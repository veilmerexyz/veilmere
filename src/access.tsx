import { useEffect, useRef, useState } from 'react'
import { MERE_CA } from './site.ts'
import { connectWallet } from './wallet.ts'
import { loginMessage, type Tier, type TierLimits } from '../core/access.ts'
import { Link } from './ui.tsx'

interface Me {
  tier: Tier
  address: string
  sharePct?: number
  limits: TierLimits
}
const KEY = 'vm:session'
const stored = (): { token: string; me: Me } | null => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { token: string; me: Me } | null
  } catch {
    return null
  }
}
/** Authorization header for API calls, when signed in. */
export const authHeader = (): Record<string, string> => {
  const s = stored()
  return s ? { authorization: `Bearer ${s.token}` } : {}
}

/** Navbar panel. Renders nothing until MERE_CA is set. */
export function AccessPanel() {
  const [s, setS] = useState(stored)
  const [open, setOpen] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [open])
  if (!MERE_CA) return null

  async function connect() {
    setBusy(true)
    setErr('')
    try {
      const w = await connectWallet()
      const n = (await fetch('/access/nonce').then((r) => r.json())) as { nonce?: string; message?: string }
      if (!n.nonce) throw new Error(n.message ?? 'No nonce')
      const signature = await w.walletClient.signMessage({ message: loginMessage(w.account, n.nonce) })
      const r = await fetch('/access/login', { method: 'POST', body: JSON.stringify({ address: w.account, nonce: n.nonce, signature }) })
      const j = (await r.json()) as Me & { token: string; message?: string }
      if (!r.ok) throw new Error(j.message ?? 'Sign-in failed')
      const next = { token: j.token, me: j }
      sessionStorage.setItem(KEY, JSON.stringify(next))
      setS(next)
    } catch (e) {
      setErr((e as Error).message.slice(0, 140))
    } finally {
      setBusy(false)
    }
  }
  const signOut = () => {
    sessionStorage.setItem(KEY, 'null')
    setS(null)
  }
  return (
    <span className="acct" ref={box}>
      <button className="chip" aria-expanded={open} onClick={() => setOpen(!open)}>
        {s ? `${s.me.tier} ${s.me.address.slice(0, 6)}` : 'Holder access'}
      </button>
      {open && (
        <div className="pop acct-pop">
          {!s ? (
            <>
              <h4>Holder access</h4>
              <p>Holding MERE raises your API and batch limits. Sign one message to show the wallet is yours. It costs no gas and moves nothing.</p>
              <button disabled={busy} onClick={() => void connect()}>{busy ? 'Waiting for wallet' : 'Connect and sign'}</button>
              {err && <p className="err">{err}</p>}
              <Link to="/access" className="acct-more">What each tier gets</Link>
            </>
          ) : (
            <>
              <div className="kv2"><span>Tier</span><b>{s.me.tier}</b></div>
              <div className="kv2"><span>MERE share of supply</span><b>{(s.me.sharePct ?? 0).toFixed(4)}%</b></div>
              <div className="kv2"><span>API per minute</span><b>{s.me.limits.perMinute}</b></div>
              <div className="kv2"><span>Batch Reveal</span><b>{s.me.limits.batchReveal} addresses</b></div>
              <div className="kv2"><span>Watch</span><b>{s.me.limits.watch} addresses</b></div>
              <p className="note"><Link to="/access">What each tier gets</Link></p>
              <button className="ghost" onClick={signOut}>Sign out</button>
            </>
          )}
        </div>
      )}
    </span>
  )
}
