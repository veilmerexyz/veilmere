import { useEffect, useState } from 'react'
import { formatUnits } from 'viem'
import { readAccount, type Owned } from '../../core/account.ts'
import { buildPortfolio } from '../../core/portfolio.ts'
import type { MarketRow } from '../../core/market.ts'
import { USDC, WBNB } from '../../core/config.ts'
import { load } from '../accountCache.ts'
import { useKeys } from '../keystore.ts'
import { api, short } from '../lib.ts'
import { EXPLORER } from '../site.ts'
import { Link, Page } from '../ui.tsx'
import { Badge, Card as Win, Stat, StatRow, Table } from '../kit.tsx'
import { publicClient } from '../wallet.ts'
import { Illo } from '../illos.tsx'

const amt = (v: bigint, d: number) => {
  const [i, f = ''] = formatUnits(v, d).split('.')
  return f ? `${i}.${f.slice(0, 6).replace(/0+$/, '') || '0'}` : i
}
const usd = (v: number | null) => (v === null ? 'No price' : v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }))

export function PortfolioPage() {
  const [keys] = useKeys()
  const [rows, setRows] = useState<Owned[] | null>(null)
  const [prices, setPrices] = useState<Record<string, number> | null>(null)
  const [err, setErr] = useState('')
  const cache = keys ? load(keys.metaAddress) : null

  useEffect(() => {
    if (!cache) return
    let live = true
    setErr('')
    readAccount(publicClient, cache.found).then((r) => live && setRows(r)).catch((e: Error) => live && setErr(e.message.split('\n')[0].slice(0, 140)))
    api<{ rows: MarketRow[]; bnbPrice: number | null }>('/market').then((m) => live && setPrices(Object.fromEntries([...m.rows.filter((r) => r.price !== null).map((r) => [r.address.toLowerCase(), r.price as number]), ...(m.bnbPrice ? [['eth', m.bnbPrice], [WBNB.toLowerCase(), m.bnbPrice]] : []), [USDC.toLowerCase(), 1]]))).catch(() => live && setPrices({}))
    return () => { live = false }
  }, [keys?.metaAddress]) // eslint-disable-line react-hooks/exhaustive-deps

  const lede = 'Every one-time address you own, added up. Values use DEX prices. Everything is calculated in this browser.'
  if (!keys) return <Page title="Portfolio" status="Live (beta)" lede={lede}><Win title="Keys needed" right="not loaded"><div className="pad empty"><Illo k="keys" /><h2>No keys in this tab</h2><p>Portfolio adds up the addresses Account has found with your viewing key. Load your backup on <Link to="/account">Account</Link> first.</p></div></Win></Page>
  if (!cache) return <Page title="Portfolio" status="Live (beta)" lede={lede}><Win title="Nothing scanned yet" right="no payments"><div className="pad empty"><h2>Scan your account first</h2><p>Portfolio reads the payments Account has already found. Open <Link to="/account">Account</Link> and let the scan finish.</p></div></Win></Page>
  const p = rows && prices ? buildPortfolio(rows, prices) : null

  return (
    <Page title="Portfolio" status="Live (beta)" lede={lede}>
      <StatRow cols="1fr 1fr 1fr">
        <Stat wide label="Total value" value={p ? usd(p.totalUsd) : 'Reading'} sub={p ? (p.unpricedAssets.length ? `Priced assets only. No price for ${p.unpricedAssets.join(', ')}.` : 'All assets priced') : 'Reading'} />
        <Stat label="Assets" value={p ? p.assets.length : 'Reading'} />
        <Stat label="Funded addresses" value={p ? p.addresses.length : 'Reading'} sub={`${cache.found.length} payments found`} />
      </StatRow>
      {err && <div className="callout err"><span>Could not read balances: {err}</span></div>}
      <Win title="By asset" right="price source: DexScreener">
        {p && p.assets.length === 0 ? <div className="pad empty"><h2>No funded addresses</h2><p>Every one-time address found so far is empty. Check for new payments on <Link to="/account">Account</Link>.</p></div> : (
          <Table head={[{ label: 'Asset', w: '16%' }, { label: 'Balance', right: true, w: '26%' }, { label: 'Price', right: true, w: '20%' }, { label: 'Value', right: true, w: '22%' }, { label: 'Addresses', right: true, w: '16%' }]}>
            {(p?.assets ?? []).map((a) => (
              <tr key={a.token ?? 'eth'}>
                <td data-l="Asset" className="m">{a.symbol}</td>
                <td data-l="Balance" className="r m">{amt(a.balance, a.decimals)}</td>
                <td data-l="Price" className="r m">{a.priceUsd === null ? <span className="dim">No price</span> : usd(a.priceUsd)}</td>
                <td data-l="Value" className="r m">{a.valueUsd === null ? <Badge>No price</Badge> : usd(a.valueUsd)}</td>
                <td data-l="Addresses" className="r m">{a.addresses}</td>
              </tr>
            ))}
          </Table>
        )}
      </Win>
      <Win title="By address" right={p ? `${p.addresses.length} funded` : 'reading'}>
        <Table head={[{ label: 'One-time address', w: '28%' }, { label: 'Holds', w: '44%' }, { label: 'Value', right: true, w: '28%' }]}>
          {(p?.addresses ?? []).map((a) => (
            <tr key={a.address}>
              <td data-l="Address" className="m"><a href={`${EXPLORER}/address/${a.address}`}>{short(a.address)}</a></td>
              <td data-l="Holds" className="m">{a.holdings.map((h) => `${amt(h.balance, h.decimals)} ${h.symbol}`).join(', ')}</td>
              <td data-l="Value" className="r m">{a.valueUsd === null ? <span className="dim">No price</span> : usd(a.valueUsd)}{a.unpriced > 0 && a.valueUsd !== null && <span className="dim"> plus {a.unpriced} unpriced</span>}</td>
            </tr>
          ))}
        </Table>
      </Win>
      <p className="note">Prices are indicative and come from DexScreener. USDC is counted at one dollar. An asset without a price shows its balance and is left out of the total.</p>
    </Page>
  )
}
