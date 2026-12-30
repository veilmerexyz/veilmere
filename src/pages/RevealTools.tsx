import { useState } from 'react'
import type { RevealResult } from '../../core/reveal.ts'
import { compare } from '../../core/compare.ts'
import { ACCESS } from '../../core/access.ts'
import { authHeader } from '../access.tsx'
import { download, toCsv } from '../download.ts'
import { api, isAddr, num, short, usd } from '../lib.ts'
import examples from '../examples.json'
import { Link, Page, Win, Pasteable } from '../ui.tsx'


async function full(a: string): Promise<RevealResult> {
  return api<RevealResult>(`/reveal/${a}`)
}

export function ComparePage() {
  const [a, setA] = useState(examples[0])
  const [b, setB] = useState(examples[1])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [out, setOut] = useState<{ ra: RevealResult; rb: RevealResult } | null>(null)
  async function run() {
    setErr('')
    setOut(null)
    if (!isAddr(a.trim()) || !isAddr(b.trim())) return setErr('Both fields need a full 0x address.')
    setBusy(true)
    try {
      const [ra, rb] = await Promise.all([full(a.trim()), full(b.trim())])
      setOut({ ra, rb })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const c = out ? compare(out.ra, out.rb) : null
  return (
    <Page title="Compare" status="Live" lede="Put two wallets side by side to see what they share: tokens, first funding source and known counterparties.">
      <div className="btnrow">
        <Pasteable set={setA}><input className="filter wide" value={a} onChange={(e) => setA(e.target.value)} placeholder="Address A 0x..." spellCheck={false} /></Pasteable>
        <Pasteable set={setB}><input className="filter wide" value={b} onChange={(e) => setB(e.target.value)} placeholder="Address B 0x..." spellCheck={false} /></Pasteable>
        <button disabled={busy} onClick={() => void run()}>{busy ? 'Reading, up to 60 s' : 'Compare'}</button>
      </div>
      {err && <p className="err">{err}</p>}
      {out && c && (
        <>
          <div className="grid2s" style={{ marginTop: 14 }}>
            {[out.ra, out.rb].map((r) => (
              <Win key={r.address} title={short(r.address)} right={`${r.type}, score ${r.score.value}`}>
                <div className="pad">
                  <div className="kv2"><span>Token value</span><b>{usd(r.tokenValueUsd, 0)}</b></div>
                  <div className="kv2"><span>Tokens</span><b>{r.holdings.map((h) => h.symbol).join(' ') || 'none'}</b></div>
                  <div className="kv2"><span>First source</span><b>{r.firstSource ? short(r.firstSource.from) : 'not found'}</b></div>
                </div>
              </Win>
            ))}
          </div>
          <Win title="In common" right="from public chain data">
            <div className="pad">
              <div className="kv2"><span>Shared tokens</span><b>{c.sharedTokens.map((t) => t.symbol).join(' ') || 'none'}</b></div>
              <div className="kv2"><span>Only A</span><b>{c.onlyA.join(' ') || 'none'}</b></div>
              <div className="kv2"><span>Only B</span><b>{c.onlyB.join(' ') || 'none'}</b></div>
              <div className="kv2"><span>Same first source</span><b>{c.sameFirstSource ? `${short(c.sameFirstSource.from)}${c.sameFirstSource.label ? ' ' + c.sameFirstSource.label : ''}` : 'no'}</b></div>
              <div className="kv2"><span>Shared known counterparties</span><b>{c.sharedLinks.map((l) => l.label).join(', ') || 'none'}</b></div>
              <div className="kv2"><span>Direct link between them</span><b>{c.directLink ? 'yes' : 'not seen'}</b></div>
              <p className="note">Holding the same token is common and proves nothing alone. A shared first source or a direct link is stronger. Source and links cover only what the RPC returned in time; see each Reveal for its coverage notes.</p>
            </div>
          </Win>
        </>
      )}
    </Page>
  )
}

interface Row {
  address: string
  ok: boolean
  tokens?: number
  tokenValueUsd?: number
  score?: number
  type?: string
  error?: string
}

export function BatchPage() {
  const [text, setText] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [max, setMax] = useState<number>(ACCESS.limits.public.batchReveal)
  const [sort, setSort] = useState<'value' | 'score' | 'tokens'>('value')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const list = [...new Set(text.split(/[\s,;]+/).filter(Boolean))]
  async function run() {
    setErr('')
    setBusy(true)
    try {
      const r = await fetch(`/batch-reveal?a=${list.join(',')}`, { headers: authHeader() })
      const j = (await r.json()) as { rows?: Row[]; max?: number; message?: string }
      if (!r.ok) throw new Error(j.message ?? 'Request failed')
      setRows(j.rows ?? [])
      if (j.max) setMax(j.max)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const shown = rows && [...rows].sort((x, y) => (sort === 'value' ? (y.tokenValueUsd ?? -1) - (x.tokenValueUsd ?? -1) : sort === 'score' ? (y.score ?? -1) - (x.score ?? -1) : (y.tokens ?? -1) - (x.tokens ?? -1)))
  return (
    <Page title="Batch Reveal" status="Live" lede={`Scores up to ${max} addresses in one table. Quick mode reads holdings and value only, so the score covers holdings factors.`}>
      <textarea aria-label="Addresses, one per line" className="filter wide" rows={6} style={{ width: '100%', font: '12px var(--mono)' }} value={text} onChange={(e) => setText(e.target.value)} placeholder="0x...&#10;0x..." spellCheck={false} />
      <div className="btnrow" style={{ marginTop: 8 }}>
        <button disabled={busy || list.length === 0} onClick={() => void run()}>{busy ? 'Reading' : `Read ${list.length} address${list.length === 1 ? '' : 'es'}`}</button>
        {list.length > max && <span className="err">Over the limit of {max}. Holder access raises it.</span>}
      </div>
      {err && <p className="err">{err}</p>}
      {shown && (
        <Win
          title="Results"
          right={
            <span>
              <select className="filter" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort by">
                <option value="value" style={{ background: '#232326' }}>Sort by value</option>
                <option value="score" style={{ background: '#232326' }}>Sort by score</option>
                <option value="tokens" style={{ background: '#232326' }}>Sort by tokens</option>
              </select>{' '}
              <button className="ghost" onClick={() => download('veilmere-batch.csv', 'text/csv', toCsv([['address', 'type', 'tokens', 'token_value_usd', 'score'], ...shown.map((r) => [r.address, r.type, r.tokens, r.tokenValueUsd?.toFixed(2), r.score])]))}>CSV</button>
            </span>
          }
        >
          <div className="tw">
            <table>
              <thead><tr><th>Address</th><th>Type</th><th className="r">Tokens</th><th className="r">Token value</th><th className="r">Score</th><th /></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.address}>
                    <td className="m">{r.ok ? short(r.address) : r.address}</td>
                    <td className="dim">{r.ok ? r.type : ''}</td>
                    <td className="r">{r.ok ? num(r.tokens ?? 0, 0) : <span className="err">{r.error}</span>}</td>
                    <td className="r">{r.ok ? usd(r.tokenValueUsd ?? 0, 0) : ''}</td>
                    <td className="r">{r.ok ? r.score : ''}</td>
                    <td className="r">{r.ok && <Link to={`/reveal?a=${r.address}`} className="btn ghost">Full</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Win>
      )}
    </Page>
  )
}
