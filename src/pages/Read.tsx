import { useEffect, useState } from 'react'
import type { HoldersResult } from '../../core/holders.ts'
import { EXPLORER } from '../site.ts'
import { api, apiUrl, num, short, usd } from '../lib.ts'
import { Link, Tag, useCached, Win } from '../ui.tsx'
import type { MarketRow } from '../../core/market.ts'
import { Feed, TokenTable } from './Market.tsx'

export function Read() {
  const [sel, setSel] = useState(new URLSearchParams(location.search).get('t') ?? '')
  const { data: mk } = useCached<{ rows: MarketRow[] }>('market', '/market', 30_000)
  useEffect(() => {
    if (sel || !mk) return
    const best = [...mk.rows].filter((x) => x.holders !== null).sort((a, b) => (b.holders ?? 0) - (a.holders ?? 0))[0]
    if (best) setSel(best.address)
  }, [sel, mk])
  const [data, setData] = useState<HoldersResult | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!sel) return
    let off = false
    setBusy(true)
    setErr('')
    api<HoldersResult>(`/holders/${sel}?limit=50`)
      .then((r) => !off && setData(r))
      .catch((e: Error) => {
        if (!off) {
          setData(null)
          setErr(e.message)
        }
      })
      .finally(() => !off && setBusy(false))
    return () => {
      off = true
    }
  }, [sel])

  return (
    <>
      <div className="hero dots">
        <h1>Read the chain</h1>
        <Tag s="Live" />
        <span className="dim">Holders and transfers of Robinhood stock tokens, read from the chain. Pick a token, then open an address in Reveal.</span>
      </div>
      <div className="grid2" style={{ gridTemplateColumns: '1fr 1.3fr' }}>
        <TokenTable height={640} onPick={(r) => setSel(r.address)} />
        <div>
          <Win
            title={data ? `${data.token.symbol} top holders` : 'Top holders'}
            right={data ? `${num(data.holderCount, 0)} holders at block ${num(data.asOfSnapshotBlock, 0)}` : busy ? 'reading' : ''}
          >
            <div className="scroll" style={{ maxHeight: 640 }}>
              {err && <p className="err" style={{ padding: 10, margin: 0 }}>{err}</p>}
              {data && (
                <table>
                  <thead>
                    <tr><th>#</th><th>Address</th><th>Label</th><th className="r">Balance</th><th className="r">Value</th><th className="r">Top 300</th></tr>
                  </thead>
                  <tbody>
                    {data.top.map((h) => (
                      <tr key={h.address}>
                        <td className="dim">{h.rank}</td>
                        <td className="m"><Link to={`/reveal?a=${h.address}`}>{short(h.address)}</Link> <a href={`${EXPLORER}/address/${h.address}`} className="dim">chain</a></td>
                        <td className="dim">{h.label ?? ''}</td>
                        <td className="r">{num(h.balance, 4)}</td>
                        <td className="r acc">{usd(h.valueUsd, 0)}</td>
                        <td className="r">{h.share === null ? 'n/a' : `${h.share}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Win>
          {data && data.coverage.map((c) => <p key={c} className="note">{c}</p>)}
          <p className="note">API: <span className="mono">{apiUrl('/holders/{token}')}</span></p>
        </div>
      </div>
      <div style={{ marginTop: 10 }}>
        <Feed height={360} />
      </div>
    </>
  )
}
