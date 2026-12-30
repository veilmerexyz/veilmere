import { useState } from 'react'
import { isAddress } from 'viem'
import { parsePayHash } from '../../core/paylink.ts'
import { META_PREFIX } from '../../core/stealth.ts'
import { lookupMeta } from '../../core/shield.ts'
import { Page, Win, Pasteable } from '../ui.tsx'
import { publicClient } from '../wallet.ts'
import { PayPage } from './Pay.tsx'
import { ContactPicker } from './Contacts.tsx'
import type { PayLink } from '../../core/paylink.ts'

/** Pay a pay link, a meta-address, or a wallet address that published a meta-address in the ERC-6538 registry. */
export function SendPage() {
  const [v, setV] = useState('')
  const [link, setLink] = useState<PayLink | null>(null)
  const [main, setMain] = useState<string | undefined>()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function resolve() {
    setErr(''); setBusy(true)
    try {
      const t = v.trim()
      const hash = t.includes('#') ? t.slice(t.indexOf('#')) : t
      let p = t.startsWith(META_PREFIX) || t.includes('#') ? parsePayHash(hash) : null
      if (!p && isAddress(t)) {
        const m = await lookupMeta(publicClient, t)
        if (!m) return setErr('That address has not published a meta-address. Ask for a pay link.')
        p = parsePayHash(m)
        setMain(t)
      } else setMain(undefined)
      if (!p) return setErr('Paste a pay link, a meta-address (st:eth:0x...) or a registered 0x address.')
      setLink(p)
    } catch (e) {
      setErr((e as Error).message.slice(0, 160))
    } finally {
      setBusy(false)
    }
  }
  if (link) return <PayPage preset={link} recipientMain={main} heading="Send" sub="Sends to a new one-time address made for this payment. The address alone does not link it to the recipient's main wallet." />
  return (
    <Page title="Send" status="Live (beta)" lede="Pay a Veilmere link or a meta-address. Your payment goes to a new one-time address made for it.">
      <Win title="Recipient" right="BNB Chain">
        <div className="pad form">
          <label className="field"><span>Pay link, meta-address or registered address</span><Pasteable set={(x) => { setV(x); setErr('') }}><input className="filter wide" value={v} onChange={(e) => { setV(e.target.value); setErr('') }} placeholder="Pay link or 0x address" spellCheck={false} /></Pasteable></label>
          <ContactPicker onPick={(meta) => { setV(meta); setErr('') }} />
          <button disabled={!v.trim() || busy} onClick={() => void resolve()}>{busy ? 'Looking up' : 'Continue'}</button>
          {err && <p className="err">{err}</p>}
          <p className="note">BNB and ERC-20 tokens are supported. Your wallet asks twice: the transfer, then the announcement. Use a small amount first.</p>
        </div>
      </Win>
    </Page>
  )
}
