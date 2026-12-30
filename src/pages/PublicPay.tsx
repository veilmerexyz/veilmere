import { useEffect, useState } from 'react'
import { getAddress, isAddress } from 'viem'
import { parsePayHash, type PayLink } from '../../core/paylink.ts'
import { lookupMeta, REGISTRY } from '../../core/shield.ts'
import { short } from '../lib.ts'
import { publicClient } from '../wallet.ts'
import { EXPLORER } from '../site.ts'
import { Link, Page, Win } from '../ui.tsx'
import { Hex } from '../kit.tsx'
import { PayPage } from './Pay.tsx'

type State = { k: 'reading' } | { k: 'bad' } | { k: 'none' } | { k: 'error'; msg: string } | { k: 'found'; link: PayLink }

/** The pay address of a wallet: veilmere.xyz/pay/0x... Reads the wallet's meta-address from the ERC-6538 registry in
 *  this browser. No server keeps anything: the registry is the only source. Optional ?amount=&asset=&label= preset the form. */
export function PublicPayPage({ who }: { who: string }) {
  const valid = isAddress(who)
  const addr = valid ? getAddress(who) : who
  const [s, setS] = useState<State>(valid ? { k: 'reading' } : { k: 'bad' })
  const [tries, setTries] = useState(0)

  useEffect(() => {
    if (!valid) return
    let live = true
    setS({ k: 'reading' })
    lookupMeta(publicClient, addr)
      .then((meta) => {
        if (!live) return
        const link = meta ? parsePayHash(meta + location.search) : null
        setS(link ? { k: 'found', link } : { k: 'none' })
      })
      .catch(() => live && setS({ k: 'error', msg: 'The registry could not be read from the public RPC. Nothing was sent.' }))
    return () => { live = false }
  }, [addr, valid, tries])

  if (s.k === 'found') {
    const name = s.link.label ? `Pay ${s.link.label}` : `Pay ${short(addr)}`
    return (
      <PayPage
        preset={s.link}
        recipientMain={addr}
        heading={name}
        sub="This wallet published a meta-address in the ERC-6538 registry. Your payment goes to a new one-time address made for it, not to the wallet itself."
        top={<Recipient addr={addr} labeled={!!s.link.label} />}
      />
    )
  }
  return (
    <Page title={valid ? `Pay ${short(addr)}` : 'Pay'} status="Live (beta)" lede="A pay page reads the recipient's meta-address from the ERC-6538 registry and sends to a new one-time address.">
      <Win title="Recipient" right="ERC-6538 registry">
        <div className="pad pp-state" aria-live="polite">
          {s.k === 'reading' && <p className="dim">Reading the registry for <span className="mono">{short(addr)}</span></p>}
          {s.k === 'bad' && (
            <>
              <p className="err">This link does not end in a wallet address.</p>
              <p className="note">A pay page looks like <span className="mono">veilmere.xyz/pay/0x</span> followed by 40 hex characters. Check the link with the person who sent it.</p>
            </>
          )}
          {s.k === 'none' && (
            <>
              <p><span className="mono">{short(addr)}</span> has not published a meta-address, so it cannot be paid from this page.</p>
              <p className="note">Ask the recipient for a pay link instead. To publish your own, create keys in <Link to="/receive">Receive</Link> and register them.</p>
            </>
          )}
          {s.k === 'error' && (
            <>
              <p className="err">{s.msg}</p>
              <button className="ghost" onClick={() => setTries((n) => n + 1)}>Try again</button>
            </>
          )}
        </div>
      </Win>
    </Page>
  )
}

function Recipient({ addr, labeled }: { addr: string; labeled: boolean }) {
  return (
    <Win title="Recipient" right="checked in this browser">
      <div className="pad pp-rec">
        <div className="pp-row">
          <span className="k">Wallet</span>
          <Hex value={addr} head={8} tail={6} />
        </div>
        <div className="pp-row">
          <span className="k">Registry</span>
          <span>Meta-address published in ERC-6538 at <a className="mono" href={`${EXPLORER}/address/${REGISTRY}`}>{short(REGISTRY)}</a></span>
        </div>
        <div className="pp-row">
          <span className="k">Paid to</span>
          <span><span className="pp-one">A new one-time address</span>, made in this browser when you pay</span>
        </div>
        {labeled && <p className="note">The name above comes from the link, not from the chain. The wallet address is what was checked.</p>}
      </div>
    </Win>
  )
}
