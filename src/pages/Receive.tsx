import { useState } from 'react'
import { useKeys } from '../keystore.ts'
import { short } from '../lib.ts'
import { Page } from '../ui.tsx'
import { Section } from '../kit.tsx'
import { connectWallet, hasWallet } from '../wallet.ts'
import { KeysTab } from './Shield.tsx'

export function ReceivePage() {
  const [keys, setKeys] = useKeys()
  const [wallet, setWallet] = useState<Awaited<ReturnType<typeof connectWallet>> | null>(null)
  return (
    <Page title="Receive" status="Live (beta)" lede="Create your keys and an invoice link. Each payment lands on its own one-time address, so your payments are not listed under your main wallet until you sweep them to it. Keys stay in your browser.">
      <Section title="Keys and invoice link">
        <KeysTab keys={keys} setKeys={setKeys} wallet={wallet} />
      </Section>
      <div className="statusrow">
        <span>Wallet</span>
        {wallet ? <span className="mono">{short(wallet.account)}</span> : <span className="dim">{hasWallet() ? 'Not connected. Connect one to publish a meta-address.' : 'No browser wallet found.'}</span>}
        {!wallet && hasWallet() && <button className="ghost" onClick={() => void connectWallet().then(setWallet).catch(() => {})}>Connect a wallet</button>}
      </div>
      <p className="note">Keys stay in this browser. Back them up before you share the link: if the spending key is lost, the funds sent to your one-time addresses cannot be recovered.</p>
    </Page>
  )
}
