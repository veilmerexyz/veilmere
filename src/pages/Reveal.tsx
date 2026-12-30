import { useEffect, useRef, useState } from 'react'
import { LinkageGraph } from './Ledger.tsx'
import type { RevealResult } from '../../core/reveal.ts'
import { api, apiUrl, isAddr } from '../lib.ts'
import { download, toCsv } from '../download.ts'
import { addWatch, isWatched, removeWatch, useAlerts, useWatch, WATCH_LIMIT_PUBLIC } from '../watch.ts'
import { ago, go, Page, Win, Pasteable } from '../ui.tsx'
import { num, usd } from '../lib.ts'
import examples from '../examples.json'
import { RevealView } from './RevealView.tsx'
import { shareImage } from './share.ts'

export function RevealPage() {
  const [veil, setVeil] = useState(false)
  const initial = new URLSearchParams(location.search).get('a') ?? examples[0]
  const [value, setValue] = useState(initial)
  const [res, setRes] = useState<RevealResult | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(() => isAddr(initial.trim()))
  const [more, setMore] = useState(false)
  const run = useRef(0)
  const watch = useWatch()
  const [alerts, setAlerts] = useState(() => localStorage.getItem('vm:alerts') === '1' && 'Notification' in window && Notification.permission === 'granted')
  useAlerts(alerts)
  async function toggleAlerts() {
    if (alerts) {
      localStorage.setItem('vm:alerts', '0')
      return setAlerts(false)
    }
    if (!('Notification' in window)) return
    if ((await Notification.requestPermission()) === 'granted') {
      localStorage.setItem('vm:alerts', '1')
      setAlerts(true)
    }
  }

  async function submit(raw: string) {
    const a = raw.trim()
    if (!isAddr(a)) {
      setErr('Enter a full 0x address (42 characters).')
      return
    }
    const id = ++run.current
    setBusy(true)
    setErr('')
    setRes(null)
    history.replaceState(null, '', `/reveal?a=${a}`)
    try {
      const quick = await api<RevealResult>(`/reveal/${a}?mode=fast`)
      if (id === run.current) {
        setRes(quick)
        setBusy(false)
        setMore(true)
      }
      const full = await api<RevealResult>(`/reveal/${a}`)
      if (id === run.current) setRes(full)
    } catch (e) {
      if (id === run.current) setErr((e as Error).message)
    } finally {
      if (id === run.current) {
        setBusy(false)
        setMore(false)
      }
    }
  }
  useEffect(() => {
    if (initial) void submit(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sections below the result stay out of the layout while it loads, so nothing visible jumps when data arrives.
  useEffect(() => {
    document.documentElement.toggleAttribute('data-loading', busy)
    return () => document.documentElement.removeAttribute('data-loading')
  }, [busy])

  return (
    <Page title="Reveal" status="Live" lede="Paste a wallet and see what the public can learn about it: holdings, where its first funds came from, and an exposure score.">
      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault()
          void submit(value)
        }}
      >
        <Pasteable set={setValue}><input value={value} onChange={(e) => setValue(e.target.value)} placeholder="0x address" spellCheck={false} autoFocus aria-label="Address" /></Pasteable>
        <button disabled={busy}>{busy ? 'Reading' : 'Reveal'}</button>
      </form>
      {err && <p className="err" style={{ marginTop: 10 }}>{err}</p>}
      {busy && <p className="note" style={{ marginTop: 10 }}>Reading the chain. This can take up to 30 seconds on the public RPC.</p>}
      {busy && <div className="skel tall" aria-hidden="true"><i /><i /><i /></div>}
      {res && (
        <div style={{ marginTop: 14 }}>
          <div className="rv-actions">
            <button className="ghost" onClick={() => shareImage(res)}>Share as image</button>
            <details className="xmenu">
              <summary>Export</summary>
              <div>
                <button className="ghost xitem" onClick={() => void navigator.clipboard.writeText(apiUrl(`/reveal/${res.address}`))}>Copy API link</button>
                <button className="ghost xitem" onClick={() => download(`reveal-${res.address}.json`, 'application/json', JSON.stringify(res, null, 2))}>Export JSON</button>
                <button className="ghost xitem" onClick={() => download(`reveal-${res.address}.csv`, 'text/csv', revealCsv(res))}>Export CSV</button>
                <button className="ghost xitem" disabled={!isWatched(res.address) && watch.length >= WATCH_LIMIT_PUBLIC} title={watch.length >= WATCH_LIMIT_PUBLIC ? `Limit is ${WATCH_LIMIT_PUBLIC} addresses` : ''} onClick={() => addWatch(res)}>{isWatched(res.address) ? 'Update watch' : 'Watch'}</button>
                <button className="ghost xitem" onClick={() => go('/api')}>API and MCP</button>
              </div>
            </details>
          </div>
          {more && <p className="note mono">Loading first source and links in the background, up to 60 seconds.</p>}
          <div className="vt">
            <div className="seg" role="radiogroup" aria-label="View the result as" data-v={veil ? 'veiled' : 'traceable'} onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setVeil(!veil) } }}>
              <i aria-hidden="true" />
              <button type="button" role="radio" aria-checked={!veil} tabIndex={veil ? -1 : 0} onClick={() => setVeil(false)}>Traceable</button>
              <button type="button" role="radio" aria-checked={veil} tabIndex={veil ? 0 : -1} onClick={() => setVeil(true)}>Veiled</button>
            </div>
            <span className="note">{veil ? 'Illustration. Addresses and amounts are covered to show what a stranger would not see if payments went to one-time addresses. The real result is in Traceable.' : 'What anyone can read about this wallet from public data.'}</span>
          </div>
          <div className={veil ? 'vw veiled' : 'vw'}><RevealView r={res} /></div>
        </div>
      )}
      {res && <LinkageGraph data={res} ready={!busy && !more} heading="Linkage graph" />}
      {watch.length > 0 && (
        <Win title="Watched addresses" right={<span>saved in this browser only <button className="ghost" onClick={() => void toggleAlerts()}>{alerts ? 'Alerts on' : 'Turn on alerts'}</button></span>}>
          <div className="tw">
            <table>
              <thead><tr><th>Address</th><th className="r">Score</th><th className="r">Tokens</th><th className="r">Token value</th><th className="r">Last Reveal</th><th /></tr></thead>
              <tbody>
                {watch.map((w) => (
                  <tr key={w.address}>
                    <td className="m"><a href={`/reveal?a=${w.address}`} onClick={(e) => { e.preventDefault(); setValue(w.address); void submit(w.address) }}>{w.address}</a></td>
                    <td className="r acc">{w.score}</td>
                    <td className="r">{w.tokens}</td>
                    <td className="r">{usd(w.tokenValueUsd)}</td>
                    <td className="r dim">{ago(w.at)} at block {num(w.block, 0)}</td>
                    <td className="r"><button className="ghost" onClick={() => removeWatch(w.address)}>Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="note" style={{ padding: "8px 12px", margin: 0 }}>Alerts run only while this tab is open. Every 2 minutes the address is read again and you are told when a token balance changes. No server, no account. The limit is {WATCH_LIMIT_PUBLIC} addresses, enforced in this browser only.</p>
          </div>
        </Win>
      )}
      {!res && !busy && (
        <Win title="What you get" pad>
          <p className="note" style={{ margin: 0 }}>
            Holdings with value, first observed source, links to addresses on the free label list, and an exposure score with every point explained. Only facts the chain can prove. See Docs for limits.
          </p>
        </Win>
      )}
    </Page>
  )
}

function revealCsv(r: RevealResult) {
  return toCsv([
    ['address', r.address, 'block', r.block, 'score', r.score.value],
    [],
    ['symbol', 'name', 'token', 'balance', 'price_usd', 'value_usd'],
    ...r.holdings.map((h) => [h.symbol, h.name, h.token, h.balance, h.price, h.valueUsd?.toFixed(2)]),
    [],
    ['first_source_from', 'kind', 'label', 'block', 'tx'],
    ...r.sources.map((s) => [s.from, s.kind, s.label, s.block, s.tx]),
    [],
    ['score_factor', 'points', 'evidence'],
    ...r.score.factors.map((f) => [f.label, f.points, f.evidence]),
  ])
}
