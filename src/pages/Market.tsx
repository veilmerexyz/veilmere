import { useMemo, useState } from 'react'
import type { MarketRow, TransferRow } from '../../core/market.ts'
import { EXPLORER } from '../site.ts'
import { num, short, usd } from '../lib.ts'
import { ago, Link, useCached, Win } from '../ui.tsx'

type Key = 'symbol' | 'price' | 'range' | 'mint' | 'holders'

export function TokenTable({ height = 560, onPick }: { height?: number; onPick?: (r: MarketRow) => void }) {
  const { data, at, failed } = useCached<{ rows: MarketRow[]; holdersBlock: number | null }>('market', '/market', 30_000)
  const [key, setKey] = useState<Key>('mint')
  const [asc, setAsc] = useState(false)
  const [q, setQ] = useState('')
  const rows = useMemo(() => {
    const val = (r: MarketRow): number | string =>
      key === 'symbol' ? r.symbol : key === 'price' ? (r.price ?? -1) : key === 'range' ? (r.price && r.low && r.high ? (r.high - r.low) / r.price : -1) : key === 'mint' ? r.mintBurnUsd24h : (r.holders ?? -1)
    const list = (data?.rows ?? []).filter((r) => !q || (r.symbol + r.name).toLowerCase().includes(q.toLowerCase()))
    return list.sort((a, b) => {
      const x = val(a)
      const y = val(b)
      const d = typeof x === 'string' ? x.localeCompare(y as string) : (x as number) - (y as number)
      return asc ? d : -d
    })
  }, [data, key, asc, q])
  const th = (k: Key, label: string, right = true) => (
    <th
      className={`s ${right ? 'r' : ''} ${key === k ? 'on' : ''}`}
      onClick={() => (key === k ? setAsc(!asc) : (setKey(k), setAsc(k === 'symbol')))}
    >
      {label}
      {key === k ? (asc ? ' ↑' : ' ↓') : ''}
    </th>
  )
  return (
    <Win
      title={`Stock tokens ${data ? data.rows.length : ''}`}
      right={
        <>
          <input className="filter" placeholder="filter" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter tokens" />{' '}
          {failed ? 'offline, showing ' : ''}
          {at ? ago(at) : 'loading'}
        </>
      }
    >
      <div className="scroll" style={{ maxHeight: height }}>
        <table>
          <thead>
            <tr>
              {th('symbol', 'Token', false)}
              {th('price', 'Price')}
              {th('range', 'Day low - high')}
              {th('mint', 'Mint/burn 24h')}
              {th('holders', 'Holders')}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.address}>
                <td className="m">
                  {onPick ? <a href="#" onClick={(e) => { e.preventDefault(); onPick(r) }}>{r.symbol}</a> : <Link to={`/token/${r.symbol}`}>{r.symbol}</Link>} <span className="dim nm">{r.name}</span>
                </td>
                <td className="r">{usd(r.price)}</td>
                <td className="r dim">{r.low && r.high ? `${num(r.low, 2)} - ${num(r.high, 2)}` : '–'}</td>
                <td className="r acc">{r.mintBurnUsd24h ? usd(r.mintBurnUsd24h, 0) : <span className="dim">0</span>}</td>
                <td className="r">{r.holders === null ? <span className="dim">–</span> : num(r.holders, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Win>
  )
}

const KIND = { mint: 'mint', burn: 'burn', transfer: '' } as const

export function Feed({ height = 560 }: { height?: number }) {
  const { data, at, failed } = useCached<{ block: number; transfers: TransferRow[] }>('transfers', '/transfers', 20_000)
  const { data: mk } = useCached<{ rows: { symbol: string; price: number | null }[] }>('market', '/market', 30_000)
  const [min, setMin] = useState(0)
  const [sym, setSym] = useState('')
  const price = new Map((mk?.rows ?? []).map((r) => [r.symbol, r.price ?? 0]))
  const rows = (data?.transfers ?? []).filter((t) => (!sym || t.symbol.toLowerCase().includes(sym.toLowerCase())) && Number(t.amount) * (price.get(t.symbol) ?? 0) >= min)
  return (
    <Win
      title="Latest transfers"
      right={
        <span>
          <input className="filter" style={{ width: 70 }} placeholder="token" value={sym} onChange={(e) => setSym(e.target.value)} aria-label="Filter by token" />{' '}
          <select className="filter" value={min} onChange={(e) => setMin(Number(e.target.value))} aria-label="Minimum value">
            <option value={0} style={{ background: '#111113' }}>any size</option>
            <option value={1000} style={{ background: '#111113' }}>$1k+</option>
            <option value={10000} style={{ background: '#111113' }}>$10k+</option>
            <option value={50000} style={{ background: '#111113' }}>$50k+</option>
          </select>{' '}
          {at ? `${failed ? 'last read ' : ''}${ago(at)}, block ${num(data?.block ?? 0, 0)}` : failed ? 'not reachable' : 'reading'}
        </span>
      }
    >
      <div className="scroll" style={{ maxHeight: height }}>
        <table>
          <thead>
            <tr><th>Time</th><th>Token</th><th className="r">Amount</th><th>From</th><th>To</th><th /></tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={6} className="feed-empty">
                {!data && failed ? 'The chain data source did not answer. The feed tries again every 20 seconds.'
                  : !data ? 'Reading recent transfers from the chain.'
                  : (data.transfers ?? []).length ? 'No transfer in the recent window matches this filter.'
                  : 'No large transfers in the recent window.'}
              </td></tr>
            )}
            {rows.map((t, i) => (
              <tr key={i + t.tx}>
                <td className="m dim">{t.time ? new Date(t.time * 1000).toISOString().slice(11, 19) : ''}</td>
                <td className="m">{t.symbol}{KIND[t.kind] && <span className="mint"> {KIND[t.kind]}</span>}</td>
                <td className="r">{num(t.amount, 4)}</td>
                <td className="m"><Link to={`/reveal?a=${t.from}`}>{short(t.from)}</Link></td>
                <td className="m"><Link to={`/reveal?a=${t.to}`}>{short(t.to)}</Link></td>
                <td className="m"><a href={`${EXPLORER}/tx/${t.tx}`}>tx</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Win>
  )
}
