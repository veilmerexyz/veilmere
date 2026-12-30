import { useState } from 'react'
import { parseViewKey, type ViewKeys } from '../../core/viewkey.ts'
import { Link, Page } from '../ui.tsx'
import { Card as Win, Field } from '../kit.tsx'
import { AccountBody } from './Account.tsx'

/** Read-only account view for an accountant or a team. The view key lives in this tab only and is never saved. */
export function ViewKeyPage() {
  const [raw, setRaw] = useState('')
  const [err, setErr] = useState('')
  const [vk, setVk] = useState<ViewKeys | null>(null)
  const open = () => {
    try {
      setVk(parseViewKey(raw))
      setErr('')
      setRaw('')
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <Page title="View key" status="Live (beta)" lede="See the payments and balances of an account with its view key. Read only: nothing here can sign, so nothing here can move funds.">
      {!vk ? (
        <Win title="Open an account" right="read only">
          <div className="pad form vk-open">
            <Field label="View key">
              <input className="filter wide mono" value={raw} onChange={(e) => { setRaw(e.target.value); setErr('') }} onKeyDown={(e) => e.key === 'Enter' && raw.trim() && open()} placeholder="vk:eth:0x..." spellCheck={false} autoComplete="off" aria-invalid={!!err} />
            </Field>
            {err && <p className="err">{err}</p>}
            <button disabled={!raw.trim()} onClick={open}>Open read only</button>
            <p className="note">The account owner makes a view key in <Link to="/account">Account</Link>. It stays in this tab and is gone when you close it. Treat it like a bank statement: anyone holding it sees every payment.</p>
          </div>
        </Win>
      ) : (
        <>
          <div className="statusrow vk-bar">
            <span>Read only</span>
            <span className="dim">This tab can see the account. It cannot sweep or sign.</span>
            <button className="ghost" onClick={() => setVk(null)}>Close this account</button>
          </div>
          <AccountBody scanKeys={vk} />
        </>
      )}
    </Page>
  )
}
