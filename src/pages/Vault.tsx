import { useState } from 'react'
import QRCode from 'qrcode'
import { recoverKeys, splitKeys } from '../../core/vault.ts'
import { download } from '../download.ts'
import { setKeys, useKeys } from '../keystore.ts'
import { Link, Page } from '../ui.tsx'
import { Button, Card as Win, Field } from '../kit.tsx'
import { Illo } from '../illos.tsx'

function ShareCard({ i, n, text }: { i: number; n: number; text: string }) {
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  return (
    <div className="vault-share">
      <div><b>Share {i} of {n}</b><code>{text.slice(0, 22)}...{text.slice(-8)}</code></div>
      <div className="btnrow">
        <Button variant="ghost" onClick={() => { void navigator.clipboard.writeText(text); setCopied(true) }}>{copied ? 'Copied' : 'Copy'}</Button>
        <Button variant="ghost" onClick={() => download(`veilmere-share-${i}-of-${n}.txt`, 'text/plain', text + '\n')}>Download</Button>
        <Button variant="ghost" onClick={() => void QRCode.toDataURL(text, { margin: 1, width: 220, errorCorrectionLevel: 'L', color: { dark: '#0a0a0b', light: '#ededea' } }).then(setQr)}>QR</Button>
      </div>
      {qr && <img src={qr} alt={`QR code for share ${i}`} width={220} height={220} />}
    </div>
  )
}

export function VaultPage() {
  const [keys] = useKeys()
  const [n, setN] = useState(5)
  const [k, setK] = useState(3)
  const [shares, setShares] = useState<string[]>([])
  const [paste, setPaste] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  return (
    <Page title="Key Vault" status="Live (beta)" lede="Split your stealth keys into shares. Any few of them restore the keys, and fewer than that reveal nothing. Everything runs in this browser.">
      <Win title="Split your keys" right={keys ? 'keys loaded' : 'no keys in this tab'}>
        <div className="pad form">
          {!keys ? (
            <div className="empty"><Illo k="keys" /><h2>No keys in this tab</h2><p>Load your encrypted backup on <Link to="/account">Account</Link>, or create keys on <Link to="/receive">Receive</Link>, then come back.</p></div>
          ) : (
            <>
              <div className="btnrow">
                <Field label="Total shares"><input className="filter" type="number" min={2} max={10} value={n} onChange={(e) => setN(Number(e.target.value))} /></Field>
                <Field label="Needed to restore"><input className="filter" type="number" min={2} max={10} value={k} onChange={(e) => setK(Number(e.target.value))} /></Field>
              </div>
              <div className="btnrow"><Button onClick={async () => { setErr(''); try { setShares(await splitKeys(keys, n, k)) } catch (e) { setErr((e as Error).message) } }}>Create {n} shares</Button></div>
              {err && <p className="err">{err}</p>}
              {shares.length > 0 && (
                <>
                  <div className="callout err"><span><b>Store each share in a different place.</b> Anyone holding {k} shares holds your spending key, and with it your funds. Do not keep several in one cloud folder, one email thread or one device. Fewer than {k} shares reveal nothing. Lose more than {n - k} and the keys cannot be restored from shares. These shares are shown once on this page and are not saved.</span></div>
                  <div className="vault-grid">{shares.map((s, i) => <ShareCard key={s} i={i + 1} n={n} text={s} />)}</div>
                </>
              )}
            </>
          )}
        </div>
      </Win>
      <Win title="Restore from shares" right="paste at least the threshold">
        <div className="pad form">
          <textarea className="filter wide" rows={5} value={paste} onChange={(e) => { setPaste(e.target.value); setMsg(''); setErr('') }} placeholder="One share per line: vmshare1..." spellCheck={false} aria-label="Shares" />
          <div className="btnrow"><Button disabled={!paste.trim()} onClick={async () => { setErr(''); setMsg(''); try { setKeys(await recoverKeys(paste.split(/\s+/).filter(Boolean))); setMsg('Keys restored in this tab. Open Account to see your payments, and make a new encrypted backup on Receive.') } catch (e) { setErr((e as Error).message) } }}>Restore keys</Button></div>
          {msg && <p className="callout">{msg}</p>}
          {err && <p className="err">{err}</p>}
        </div>
      </Win>
      <p className="note">A share is not encrypted: protect it like the key itself. Restoring puts the keys in this tab’s memory only.</p>
    </Page>
  )
}
