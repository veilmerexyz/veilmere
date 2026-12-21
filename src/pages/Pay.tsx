import { useEffect, useState, type ReactNode } from 'react'
import { parseUnits, type Hex } from 'viem'
import { parsePayHash, type PayLink } from '../../core/paylink.ts'
import { sendToStealth, erc20Abi, type SendResult } from '../../core/shield.ts'
import { USDG } from '../../core/config.ts'
import type { StockToken } from '../../core/tokens.ts'
import { api, short } from '../lib.ts'
import { connectWallet, hasWallet, publicClient } from '../wallet.ts'
import { EXPLORER } from '../site.ts'
import { Link, Page, Win } from '../ui.tsx'
import { PreSend } from './PreSend.tsx'
import { recordSent } from '../sentLog.ts'

type Wallet = Awaited<ReturnType<typeof connectWallet>>
interface Asset {
  id: string
  symbol: string
  decimals: number
}

export function PayPage({ preset, heading, sub, recipientMain, top }: { preset?: PayLink; heading?: string; sub?: string; recipientMain?: string; top?: ReactNode } = {}) {
  const [link, setLink] = useState<PayLink | null | undefined>(preset)
  const [tokens, setTokens] = useState<StockToken[]>([])
  const [asset, setAsset] = useState(preset?.asset ?? 'eth')
  const [amount, setAmount] = useState(preset?.amount ?? '')
  const [wallet, setWallet] = useState<Wallet | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [res, setRes] = useState<SendResult | null>(null)
  const [step, setStep] = useState('')

  useEffect(() => {
    if (preset) return
    const read = () => {
      const p = parsePayHash(location.hash)
      setLink(p)
      if (p?.asset) setAsset(p.asset)
      if (p?.amount) setAmount(p.amount)
    }
    read()
    window.addEventListener('hashchange', read)
    api<{ tokens: StockToken[] }>('/tokens').then((r) => setTokens(r.tokens)).catch(() => {})
    return () => window.removeEventListener('hashchange', read)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (preset) api<{ tokens: StockToken[] }>('/tokens').then((r) => setTokens(r.tokens)).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const assets: Asset[] = [
    { id: 'eth', symbol: 'ETH', decimals: 18 },
    { id: USDG, symbol: 'USDG', decimals: 6 },
    ...tokens.map((t) => ({ id: t.address, symbol: t.symbol, decimals: 18 })),
  ]
  const chosen = assets.find((a) => a.id.toLowerCase() === asset.toLowerCase()) ?? assets[0]

  async function connect() {
    setErr('')
    try {
      setWallet(await connectWallet())
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  async function pay() {
    if (!link || !wallet) return
    setBusy(true)
    setErr('')
    setRes(null)
    try {
      let decimals = chosen.decimals
      if (chosen.id !== 'eth') {
        try {
          decimals = await publicClient.readContract({ address: chosen.id as Hex, abi: erc20Abi, functionName: 'decimals' })
        } catch {
          /* keep the listed value */
        }
      }
      setStep('Sign 1 of 2: transfer to the one-time address')
      setRes(await sendToStealth({ publicClient, walletClient: wallet.walletClient as never, meta: link.meta, token: chosen.id === 'eth' ? null : chosen.id, amount: parseUnits(amount, decimals) }))
      recordSent(link.meta, recipientMain ?? '')
    } catch (e) {
      setErr((e as Error).message.slice(0, 260))
    } finally {
      setBusy(false)
      setStep('')
    }
  }

  if (link === null || link === undefined)
    return (
      <Page title="Pay" status="Live (beta)" lede="This page pays a Veilmere pay link.">
        <p className="err">{link === null ? 'This link does not contain a valid meta-address. Ask the recipient for a new one.' : 'Reading link'}</p>
        <p className="note">Create your own link in <Link to="/receive">Receive</Link>.</p>
      </Page>
    )
  return (
    <Page title={heading ?? (link.label ? `Pay ${link.label}` : 'Pay')} status="Live (beta)" lede={sub ?? "Sends to a one-time address. The address alone does not link the payment to the recipient's main wallet."}>
      {top}
      <div className="grid2s">
        <Win title="Payment" right="Robinhood Chain">
          <div className="pad form">
            {link.note && <p className="callout">{link.note}</p>}
            <label className="field">
              <span>Asset</span>
              <select className="filter wide" value={asset} onChange={(e) => setAsset(e.target.value)}>
                {assets.map((a) => (
                  <option key={a.id} value={a.id} style={{ background: '#111113' }}>{a.symbol}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Amount</span>
              <input className="filter wide" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.0" inputMode="decimal" />
            </label>
            {!wallet ? (
              <button onClick={() => void connect()} disabled={!hasWallet()}>{hasWallet() ? 'Connect wallet' : 'No browser wallet found'}</button>
            ) : (
              <button disabled={busy || !(Number(amount) > 0)} onClick={() => void pay()}>{busy ? step || 'Waiting for wallet' : `Pay ${amount || '0'} ${chosen.symbol}`}</button>
            )}
            {err && <p className="err">{err}</p>}
          </div>
        </Win>
        <Win title="Before you sign" right="what happens">
          <div className="pad">
            <ol className="steps">
              <li><b>Transfer</b> {amount || '0'} {chosen.symbol} to a new one-time address made for this payment.</li>
              <li><b>Announce</b> it on the ERC-5564 announcer so the recipient can find it.</li>
            </ol>
            <p className="note">Your wallet asks twice: the transfer, then the announcement. Pay a small amount first.</p>
            {res && (
              <div className="rows ok-in" style={{ marginTop: 12 }}>
                <div className="kv"><span className="k">One-time</span><span className="v mono">{short(res.stealthAddress)}</span><span /></div>
                <div className="kv"><span className="k">Transfer</span><span className="v mono"><a href={`${EXPLORER}/tx/${res.transferHash}`}>{short(res.transferHash)}</a></span><span /></div>
                <div className="kv"><span className="k">Announce</span><span className="v mono"><a href={`${EXPLORER}/tx/${res.announceHash}`}>{short(res.announceHash)}</a></span><span /></div>
              </div>
            )}
          </div>
        </Win>
      </div>
      {wallet && <PreSend payer={wallet.account} dests={[recipientMain ?? link.meta]} recipientMain={recipientMain} />}
    </Page>
  )
}
