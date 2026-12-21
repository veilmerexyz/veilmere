import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { claimMessage, cleanLabel, normalizeHandle } from '../../core/handles.ts'
import { loginMessage } from '../../core/access.ts'
import type { StealthKeys } from '../../core/stealth.ts'
import { api } from '../lib.ts'
import { Link, Page, go } from '../ui.tsx'
import { PayPage } from './Pay.tsx'
import { Illo } from '../illos.tsx'
import type { connectWallet } from '../wallet.ts'

type Wallet = Awaited<ReturnType<typeof connectWallet>>
interface Pub {
  handle: string
  meta: string
  label: string | null
  claimedAt: number
}
interface Check {
  handle: string
  available: boolean
  reason: string | null
}

/** Live availability check, shared by the hero box and the dashboard. */
export function useAvailability(raw: string) {
  const [c, setC] = useState<Check | null>(null)
  const h = normalizeHandle(raw)
  useEffect(() => {
    setC(null)
    if (!h) return
    const t = setTimeout(() => {
      api<Check>(`/handle/check/${encodeURIComponent(h)}`).then(setC).catch(() => setC({ handle: h, available: false, reason: 'Could not check right now. Try again.' }))
    }, 250)
    return () => clearTimeout(t)
  }, [h])
  return { h, c }
}

export const handleUrl = (h: string) => `${location.origin}/@${h}`

/** Home hero: type a handle, see at once if it is free, then go and claim it. */
export function ClaimBox() {
  const [v, setV] = useState('')
  const { h, c } = useAvailability(v)
  const msg = !h ? 'Letters, numbers, underscore and hyphen. 3 to 24 characters.' : !c ? 'Checking' : c.available ? `@${h} is free.` : (c.reason ?? '')
  return (
    <form
      className="claimbox"
      onSubmit={(e) => {
        e.preventDefault()
        if (c?.available) go(`/shield?handle=${h}`)
      }}
    >
      <div className="claimrow">
        <span className="at">@</span>
        <input value={v} onChange={(e) => setV(e.target.value)} placeholder="yourname" spellCheck={false} autoCapitalize="none" aria-label="Handle to claim" maxLength={25} />
        <button type="submit" disabled={!c?.available}>Claim @{h || 'handle'}</button>
      </div>
      <p className={`claimmsg ${c && !c.available ? 'bad' : ''}`}>{msg}</p>
    </form>
  )
}

/** Recipient dashboard card: claim, change the label or meta-address, copy the bio link. */
export function HandleCard({ keys, wallet, connect }: { keys: StealthKeys | null; wallet: Wallet | null; connect: () => Promise<void> }) {
  const pre = new URLSearchParams(location.search).get('handle') ?? ''
  const [handle, setHandle] = useState(pre)
  const [label, setLabel] = useState('')
  const [mine, setMine] = useState<Pub | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [qr, setQr] = useState('')
  const { h, c } = useAvailability(mine ? '' : handle)
  const url = mine ? handleUrl(mine.handle) : ''
  useEffect(() => {
    if (url) void QRCode.toDataURL(url, { margin: 1, width: 160, color: { dark: '#0a0a0b', light: '#ededea' } }).then(setQr)
  }, [url])

  async function nonce() {
    const n = (await fetch('/access/nonce').then((r) => r.json())) as { nonce?: string; message?: string }
    if (!n.nonce) throw new Error(n.message ?? 'The server could not issue a nonce')
    return n.nonce
  }
  async function find() {
    if (!wallet) return
    setBusy(true)
    setErr('')
    try {
      const n = await nonce()
      const signature = await wallet.walletClient.signMessage({ message: loginMessage(wallet.account, n) })
      const r = await fetch('/handle/mine', { method: 'POST', body: JSON.stringify({ address: wallet.account, nonce: n, signature }) })
      const j = (await r.json()) as { handle: Pub | null; message?: string }
      if (!r.ok) throw new Error(j.message ?? 'Lookup failed')
      if (j.handle) {
        setMine(j.handle)
        setLabel(j.handle.label ?? '')
      } else setErr('This wallet has not claimed a handle yet.')
    } catch (e) {
      setErr((e as Error).message.slice(0, 200))
    } finally {
      setBusy(false)
    }
  }
  async function save() {
    if (!wallet || !keys) return
    const target = mine ? mine.handle : h
    setBusy(true)
    setErr('')
    try {
      const n = await nonce()
      const lab = cleanLabel(label)
      const signature = await wallet.walletClient.signMessage({ message: claimMessage({ handle: target, meta: keys.metaAddress, label: lab, signer: wallet.account, nonce: n }) })
      const r = await fetch('/handle/claim', { method: 'POST', body: JSON.stringify({ handle: target, meta: keys.metaAddress, label: lab ?? '', signer: wallet.account, nonce: n, signature }) })
      const j = (await r.json()) as Pub & { message?: string }
      if (!r.ok) throw new Error(j.message ?? 'Claim failed')
      setMine(j)
    } catch (e) {
      setErr((e as Error).message.slice(0, 200))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="hcard">
      <h3>Your handle</h3>
      {!mine && (
        <>
          <p className="note">A handle is a short link for your bio, like {location.host}/@yourname. The server stores the handle, your public meta-address, an optional label and the wallet that signed. It never holds keys or funds. You sign once, with no gas.</p>
          <div className="claimrow">
            <span className="at">@</span>
            <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="yourname" spellCheck={false} aria-label="Handle" maxLength={25} />
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label shown to payers (optional)" maxLength={40} aria-label="Label" />
          </div>
          <p className={`claimmsg ${c && !c.available ? 'bad' : ''}`}>{!h ? '' : !c ? 'Checking' : c.available ? `@${h} is free.` : c.reason}</p>
          <div className="btnrow">
            {!wallet ? <button onClick={() => void connect()}>Connect wallet to sign</button> : <button disabled={busy || !keys || !c?.available} onClick={() => void save()}>{busy ? 'Waiting for wallet' : `Sign and claim @${h || 'handle'}`}</button>}
            {wallet && <button className="ghost" disabled={busy} onClick={() => void find()}>I already have one</button>}
          </div>
          {!keys && <p className="note">Create or load your keys above first. The handle points to their public meta-address.</p>}
          <p className="note">The server keeps the signing wallet so only it can change this handle. It is never shown to payers. Sign with a wallet you do not mind the server knowing.</p>
        </>
      )}
      {mine && (
        <div className="paylink">
          <div>
            <p className="mono big">@{mine.handle}</p>
            <p className="mono" style={{ wordBreak: 'break-all', fontSize: 13 }}>{url}</p>
            <div className="btnrow">
              <button onClick={() => void navigator.clipboard.writeText(url)}>Copy bio link</button>
              <a className="btn ghost" href={`/@${mine.handle}`}>Open</a>
            </div>
            <div className="claimrow" style={{ marginTop: 14 }}>
              <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label shown to payers" maxLength={40} aria-label="Label" />
              <button disabled={busy || !keys} onClick={() => void save()}>{busy ? 'Waiting for wallet' : keys ? 'Sign and update' : 'Load keys to update'}</button>
            </div>
            <p className="note">Updating also points the handle at the meta-address of the keys loaded above.{keys && keys.metaAddress !== mine.meta ? ' They differ from the saved one.' : ''}</p>
          </div>
          {qr && <img src={qr} alt={`QR code for @${mine.handle}`} width={160} height={160} />}
        </div>
      )}
      {err && <p className="err">{err}</p>}
    </section>
  )
}

/** /@handle: the public page. It resolves the handle, then uses the same Send and announce flow as a pay link. */
export function HandlePage({ handle }: { handle: string }) {
  const [rec, setRec] = useState<Pub | null | undefined>(undefined)
  const [err, setErr] = useState('')
  const [qr, setQr] = useState('')
  useEffect(() => {
    api<Pub>(`/handle/${encodeURIComponent(handle)}`).then(setRec).catch((e: Error) => {
      setRec(null)
      setErr(e.message)
    })
    document.title = `Pay @${handle} privately | Veilmere`
  }, [handle])
  useEffect(() => {
    void QRCode.toDataURL(handleUrl(handle), { margin: 1, width: 140, color: { dark: '#0a0a0b', light: '#ededea' } }).then(setQr)
  }, [handle])
  if (rec === undefined) return <Page title={`@${handle}`} status="Live (beta)" lede="Looking up this handle."><p className="note">Reading</p></Page>
  if (rec === null)
    return (
      <Page title={`@${handle}`} status="Live (beta)" lede="This handle is not claimed.">
        <div className="pad empty hm-none">
          <Illo k="contacts" />
          <h2>{err || 'No one has this handle'}</h2>
          <p>Handles are in build, so names cannot be claimed yet. Check the spelling, or ask the person for their pay link.</p>
          <div className="btnrow"><Link to="/receive" className="btn">Create your own pay link</Link><Link to="/roadmap" className="btn ghost">See the roadmap</Link></div>
        </div>
      </Page>
    )
  return (
    <>
      <PayPage preset={{ meta: rec.meta, label: rec.label ?? undefined }} heading={`Pay @${rec.handle} privately`} sub={rec.label ?? undefined} />
      <section className="hshare">
        <div>
          <p className="note">Each payment goes to a new one-time address.</p>
          <button className="ghost" onClick={() => void navigator.clipboard.writeText(handleUrl(rec.handle))}>Copy link</button>
        </div>
        {qr && <img src={qr} alt={`QR code for @${rec.handle}`} width={140} height={140} />}
      </section>
    </>
  )
}
