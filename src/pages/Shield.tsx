import { useEffect, useState, type ReactNode } from 'react'
import { decryptKeys, encryptKeys, type EncryptedBackup } from '../../core/backup.ts'
import { deriveStealth, generateKeys, recoverStealth, type StealthKeys } from '../../core/stealth.ts'
import { lookupMeta, registerMeta } from '../../core/shield.ts'
import QRCode from 'qrcode'
import { buildPayLink } from '../../core/paylink.ts'
import { download } from '../download.ts'
import { api, short } from '../lib.ts'
import { connectWallet, publicClient, robinhood } from '../wallet.ts'
import { Win } from '../ui.tsx'
import { Field, Hex as HexValue } from '../kit.tsx'
import type { StockToken } from '../../core/tokens.ts'

type Wallet = Awaited<ReturnType<typeof connectWallet>>
const EXPLORER = robinhood.blockExplorers.default.url

const Row = ({ label, value, secret }: { label: string; value: string; secret?: boolean }) => {
  const [show, setShow] = useState(!secret)
  return (
    <div className="kv">
      <span className="k">{label}</span>
      <span className="v mono">{show ? value : '•'.repeat(14)}</span>
      <span className="a">
        {secret && <button className="ghost" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>}
        <button className="ghost" onClick={() => void navigator.clipboard.writeText(value)}>Copy</button>
      </span>
    </div>
  )
}
export const Note = ({ children, tone }: { children: ReactNode; tone?: 'warn' }) => <p className={`callout ${tone ?? ''}`}>{children}</p>

export function KeysTab({ keys, setKeys, wallet }: { keys: StealthKeys | null; setKeys: (k: StealthKeys | null) => void; wallet: Wallet | null }) {
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  const [reg, setReg] = useState('')
  const [file, setFile] = useState<EncryptedBackup | null>(null)
  return (
    <div className="stack">
      <Win title="Your stealth keys" right={keys ? 'in memory only' : 'none loaded'}>
        <div className="pad">
          <div className="btnrow">
            <button onClick={() => { setKeys(generateKeys()); setMsg('') }}>{keys ? 'Generate new keys' : 'Generate keys'}</button>
            <label className="btn ghost filebtn">Import backup<input type="file" accept="application/json" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { try { setFile(JSON.parse(await f.text()) as EncryptedBackup); setMsg('File read. Enter its password and press Unlock.') } catch { setMsg('Not a valid backup file') } } }} /></label>
          </div>
          {file && (
            <div className="btnrow" style={{ marginTop: 10 }}>
              <input className="filter wide" type="password" placeholder="Backup password" aria-label="Backup password" value={pw} onChange={(e) => setPw(e.target.value)} />
              <button onClick={async () => { try { setKeys(await decryptKeys(file, pw)); setFile(null); setPw(''); setMsg('Keys loaded.') } catch (e) { setMsg((e as Error).message) } }}>Unlock</button>
            </div>
          )}
          {msg && <p className="note">{msg}</p>}
        </div>
        {keys && (
          <div className="rows">
            <div className="kv"><span className="k">Meta-address</span><span className="v"><HexValue value={keys.metaAddress.replace('st:eth:','')} head={8} tail={4} /></span><span className="a" /></div>
            <Row label="Viewing key" value={keys.viewPrivateKey} secret />
            <Row label="Spending key" value={keys.spendPrivateKey} secret />
          </div>
        )}
      </Win>
      {keys && (
        <Win title="Back up" right="encrypted with your password">
          <div className="pad">
            <Note tone="warn">Back up before you share the meta-address. Lose the spending key and funds at your one-time addresses cannot be recovered. Anyone who holds it controls them. There is no reset and no copy on any server.</Note>
            <div className="btnrow">
              <input className="filter wide" type="password" placeholder="New password, 8+ characters" aria-label="New password, 8+ characters" value={pw} onChange={(e) => setPw(e.target.value)} />
              <button onClick={async () => { try { download('veilmere-keys.encrypted.json', 'application/json', JSON.stringify(await encryptKeys(keys, pw), null, 2)); setMsg('Backup downloaded. Keep the password somewhere safe.') } catch (e) { setMsg((e as Error).message) } }}>Download encrypted backup</button>
            </div>
          </div>
        </Win>
      )}
      {keys && <PayLinkCard keys={keys} />}
      {keys && (
        <Win title="Publish your meta-address" right="optional, ERC-6538 registry">
          <div className="pad">
            <p className="note" style={{ marginTop: 0 }}>Registering lets people pay your wallet address and find your meta-address by lookup. The registry entry is public and links your registering wallet to this meta-address. Skip it if that wallet should stay unrelated.</p>
            <button disabled={!wallet} onClick={async () => { try { const h = await registerMeta(wallet!.walletClient, keys.metaAddress); setReg(h) } catch (e) { setReg('Failed: ' + (e as Error).message.slice(0, 120)) } }}>{wallet ? 'Register on chain' : 'Connect a wallet first'}</button>
            {reg && <p className="note mono">{reg.startsWith('0x') ? <a href={`${EXPLORER}/tx/${reg}`}>tx {short(reg)}</a> : reg}</p>}
            {wallet && <PayPageLink wallet={wallet.account} meta={keys.metaAddress} tick={reg} />}
          </div>
        </Win>
      )}
      <Tools keys={keys} />
    </div>
  )
}

function Tools({ keys }: { keys: StealthKeys | null }) {
  const [meta, setMeta] = useState('')
  const [out, setOut] = useState('')
  const [eph, setEph] = useState('')
  const [rec, setRec] = useState('')
  return (
    <details className="adv">
      <summary>Advanced: derive an address by hand, recover a key by hand</summary>
      <div className="pad">
        <div className="btnrow">
          <input className="filter wide" value={meta} onChange={(e) => setMeta(e.target.value)} placeholder="Recipient meta-address st:eth:0x..." />
          <button onClick={() => { try { const p = deriveStealth(meta); setOut(`${p.stealthAddress}\n${p.ephemeralPublicKey}\n${p.viewTag}`) } catch (e) { setOut((e as Error).message) } }}>Derive</button>
        </div>
        <pre>{out || 'one-time address, ephemeral public key, view tag'}</pre>
        <div className="btnrow">
          <input className="filter wide" value={eph} onChange={(e) => setEph(e.target.value)} placeholder="Ephemeral public key 0x..." />
          <button disabled={!keys} onClick={() => { try { const r = recoverStealth(eph.trim(), keys!.viewPrivateKey, keys!.spendPrivateKey); setRec(`${r.stealthAddress}\n${r.stealthPrivateKey}`) } catch { setRec('Could not recover') } }}>Recover with loaded keys</button>
        </div>
        <pre>{rec || 'one-time address, its private key (do not share)'}</pre>
      </div>
    </details>
  )
}

/** Once the registry holds this meta-address for the connected wallet, that wallet has a public pay page. */
function PayPageLink({ wallet, meta, tick }: { wallet: string; meta: string; tick: string }) {
  const [on, setOn] = useState<boolean | null>(null)
  useEffect(() => {
    let live = true
    setOn(null)
    const read = () => lookupMeta(publicClient, wallet).then((m) => live && setOn(m?.toLowerCase() === meta.toLowerCase())).catch(() => live && setOn(false))
    void read()
    // A fresh registration needs a block before the registry returns it.
    const t = tick.startsWith('0x') ? setTimeout(read, 6000) : undefined
    return () => { live = false; if (t) clearTimeout(t) }
  }, [wallet, meta, tick])
  const url = `${location.origin}/pay/${wallet}`
  if (on === null) return <p className="note">Checking the registry for {short(wallet)}</p>
  if (!on) return <p className="note">After registering, {short(wallet)} gets a public pay page at <span className="mono">/pay/{short(wallet)}</span>.</p>
  return (
    <div className="pp-share">
      <p className="note" style={{ margin: 0 }}>Your public pay page. Anyone can pay {short(wallet)} here, and each payment lands on a new one-time address.</p>
      <div className="btnrow">
        <span className="mono pp-url">{url}</span>
        <button className="ghost mini" onClick={() => void navigator.clipboard.writeText(url)}>Copy</button>
      </div>
    </div>
  )
}

function PayLinkCard({ keys }: { keys: StealthKeys }) {
  const [label, setLabel] = useState('')
  const [amount, setAmount] = useState('')
  const [asset, setAsset] = useState('eth')
  const [note, setNote] = useState('')
  const [tokens, setTokens] = useState<StockToken[]>([])
  const [qr, setQr] = useState('')
  useEffect(() => { api<{ tokens: StockToken[] }>('/tokens').then((r) => setTokens(r.tokens)).catch(() => {}) }, [])
  const url = buildPayLink(location.origin, { meta: keys.metaAddress, label: label.trim() || undefined, amount: amount.trim() || undefined, asset: amount.trim() ? asset : undefined, note: note.trim() || undefined })
  useEffect(() => {
    void QRCode.toDataURL(url, { margin: 1, width: 180, color: { dark: '#0a0a0b', light: '#ededea' } }).then(setQr)
  }, [url])
  return (
    <Win title="Invoice link" right="share this, not your wallet">
      <div className="pad">
        <div className="inv">
          <Field label="Label"><input className="filter wide" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Shown to the payer" maxLength={40} /></Field>
          <Field label="Asset">
            <select className="filter wide" value={asset} onChange={(e) => setAsset(e.target.value)}>
              <option value="eth" style={{ background: '#111113' }}>ETH</option>
              {tokens.slice(0, 60).map((t) => <option key={t.address} value={t.address} style={{ background: '#111113' }}>{t.symbol}</option>)}
            </select>
          </Field>
          <Field label="Amount"><input className="filter wide" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Open amount" inputMode="decimal" /></Field>
          <Field label="Note"><input className="filter wide" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Shown to the payer, public in the link" maxLength={80} /></Field>
        </div>
        <div className="paylink">
          <div>
            <p style={{ margin: '10px 0' }}><HexValue value={url} head={34} tail={6} /></p>
            <div className="btnrow">
              <button onClick={() => void navigator.clipboard.writeText(url)}>Copy link</button>
              <a className="btn ghost" href={url} target="_blank" rel="noreferrer">Open</a>
            </div>
            <p className="note">The meta-address, label, amount and note sit after the # in the link, so a server never receives them. Anyone with the link can pay you and nobody can spend what they send without your spending key. Each payment goes to a new one-time address. Account lists every payment with a receipt you can download.</p>
          </div>
          {qr && <img src={qr} alt="QR code for the invoice link" width={180} height={180} />}
        </div>
      </div>
    </Win>
  )
}
