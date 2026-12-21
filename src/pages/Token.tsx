import { useEffect, useState } from 'react'
import type { HoldersResult } from '../../core/holders.ts'
import type { MarketRow, TransferRow } from '../../core/market.ts'
import { concentration } from '../../core/concentration.ts'
import { download, toCsv } from '../download.ts'
import { EXPLORER } from '../site.ts'
import { api, num, short, usd } from '../lib.ts'
import { Link, Tag, useCached, Win } from '../ui.tsx'

export function TokenPage({ symbol }: { symbol: string }) {
  const { data: mk } = useCached<{ rows: MarketRow[] }>('market', '/market', 30_000)
  const row = mk?.rows.find((r) => r.symbol.toLowerCase() === symbol.toLowerCase())
  const [h, setH] = useState<HoldersResult | null>(null)
  const [herr, setHerr] = useState('')
  const [tx, setTx] = useState<TransferRow[] | null>(null)
  const [txErr, setTxErr] = useState('')
  const addr = row?.address

  useEffect(() => {
    if (!addr) return
    let off = false
    setH(null)
    setHerr('')
    setTx(null)
    setTxErr('')
    api<HoldersResult>(`/holders/${addr}?limit=50`).then((r) => !off && setH(r)).catch((e: Error) => !off && setHerr(e.message))
    api<{ transfers: TransferRow[] }>(`/transfers?token=${addr}`).then((r) => !off && setTx(r.transfers)).catch((e: Error) => !off && setTxErr(e.message))
    return () => {
      off = true
    }
  }, [addr])

  if (mk && !row) return <p className="err">No stock token with symbol {symbol}. <Link to="/whales">Back to the list</Link></p>
  return (
    <>
      <div className="hero tok-h dots">
        <h1>{row ? `${row.symbol}` : symbol}</h1>
        <Tag s="Live" />
        <span className="dim">{row?.name}</span>
        {row && <a href={`${EXPLORER}/token/${row.address}`} className="mono dim">{short(row.address)}</a>}
      </div>
      <div className="strip tok-s">
        <span>Price <b>{row ? usd(row.price) : 'loading'}</b></span>
        <span>Day low - high <b>{row?.low && row.high ? `${num(row.low, 2)} - ${num(row.high, 2)}` : 'n/a'}</b></span>
        <span>Mint and burn 24h <b>{row ? usd(row.mintBurnUsd24h, 0) : 'loading'}</b></span>
        <span>Holders <b>{h ? num(h.holderCount, 0) : row?.holders != null ? num(row.holders, 0) : 'n/a'}</b>{h ? ` at block ${num(h.asOfSnapshotBlock, 0)}` : ''}</span>
      </div>
      {h && (() => {
        const c = concentration(h.top)
        return c ? (
          <div className="strip tok-s">
            <span>Top holder <b>{c.top1.toFixed(2)}%</b></span>
            <span>Top 10 <b>{c.top10.toFixed(2)}%</b></span>
            <span>Top 10 without labeled addresses <b>{c.top10Unlabeled.toFixed(2)}%</b></span>
            <span>Concentration index <b>{Math.round(c.hhi)}</b> of 10000</span>
            <span className="dim">Share of supply, from the {c.listed} holders listed. The index is a lower bound.</span>
          </div>
        ) : null
      })()}
      <div className="grid2" style={{ gridTemplateColumns: '1.2fr 1fr' }}>
        <Win
          title="Top holders"
          right={h ? <button className="ghost" onClick={() => download(`${symbol}-holders.csv`, 'text/csv', toCsv([['rank', 'address', 'label', 'balance', 'value_usd'], ...h.top.map((x) => [x.rank, x.address, x.label, x.balance, x.valueUsd?.toFixed(2)])]))}>CSV</button> : ''}
        >
          <div className="scroll" style={{ maxHeight: 600 }}>
            {herr && <p className="note" style={{ padding: 12, margin: 0 }}>{herr}. Holder lists are built per token from chain logs and some are still queued.</p>}
            {!h && !herr && <p className="note" style={{ padding: 10 }}>Reading holders...</p>}
            {h && (
              <table>
                <thead><tr><th>#</th><th>Address</th><th>Label</th><th className="r">Balance</th><th className="r">Value</th><th /></tr></thead>
                <tbody>
                  {h.top.map((x) => (
                    <tr key={x.address}>
                      <td className="dim">{x.rank}</td>
                      <td className="m"><a href={`${EXPLORER}/address/${x.address}`}>{short(x.address)}</a></td>
                      <td className="dim">{x.label ?? ''}</td>
                      <td className="r">{num(x.balance, 4)}</td>
                      <td className="r acc">{usd(x.valueUsd, 0)}</td>
                      <td className="r"><Link to={`/reveal?a=${x.address}`} className="btn ghost" >Reveal</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Win>
        <Win title={`Latest ${symbol} transfers`} right="from chain logs">
          <div className="scroll" style={{ maxHeight: 600 }}>
            {txErr && <p className="note" style={{ padding: 10 }}>{txErr}. Recent transfers are read from chain logs, which can lag for a moment.</p>}
            {!tx && !txErr && <p className="note" style={{ padding: 10 }}>Reading logs...</p>}
            {tx && tx.length === 0 && <p className="note" style={{ padding: 10 }}>No transfers found in the recent window.</p>}
            {tx && tx.length > 0 && (
              <table>
                <thead><tr><th>Time</th><th className="r">Amount</th><th>From</th><th>To</th><th /></tr></thead>
                <tbody>
                  {tx.map((t, i) => (
                    <tr key={i + t.tx}>
                      <td className="m dim">{t.time ? new Date(t.time * 1000).toISOString().slice(5, 19).replace('T', ' ') : ''}</td>
                      <td className="r">{num(t.amount, 4)}{t.kind !== 'transfer' ? <span className="dim"> {t.kind}</span> : null}</td>
                      <td className="m"><Link to={`/reveal?a=${t.from}`}>{short(t.from)}</Link></td>
                      <td className="m"><Link to={`/reveal?a=${t.to}`}>{short(t.to)}</Link></td>
                      <td className="m"><a href={`${EXPLORER}/tx/${t.tx}`}>tx</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Win>
      </div>
      {h && h.coverage.map((c) => <p key={c} className="note">{c}</p>)}
    </>
  )
}
