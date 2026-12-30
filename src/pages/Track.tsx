import { useState } from 'react'
import { download } from '../download.ts'
import { isAddr, short, usd } from '../lib.ts'
import { addWatchAddress, exportWatch, importWatch, removeWatch, useAlerts, useWatch, WATCH_LIMIT_PUBLIC } from '../watch.ts'
import { EXPLORER } from '../site.ts'
import { ago, Link, Page, Win, Pasteable } from '../ui.tsx'

export function Track() {
  const list = useWatch()
  const [v, setV] = useState('')
  const [err, setErr] = useState('')
  const [alerts, setAlerts] = useState(() => localStorage.getItem('vm:alerts') === '1' && 'Notification' in window && Notification.permission === 'granted')
  const [kick, setKick] = useState(0)
  useAlerts(true, kick) // reads balances while this page is open; notifications only if allowed

  const add = () => {
    setErr('')
    if (!isAddr(v)) return setErr('Enter a full 0x address.')
    if (list.length >= WATCH_LIMIT_PUBLIC && !list.some((w) => w.address.toLowerCase() === v.trim().toLowerCase())) return setErr(`The limit is ${WATCH_LIMIT_PUBLIC} addresses. Holder access raises it.`)
    addWatchAddress(v.trim())
    setV('')
    setKick((k) => k + 1)
  }
  async function toggleAlerts() {
    if (alerts) {
      localStorage.setItem('vm:alerts', '0')
      return setAlerts(false)
    }
    if (!('Notification' in window)) return setErr('This browser has no notifications.')
    if ((await Notification.requestPermission()) === 'granted') {
      localStorage.setItem('vm:alerts', '1')
      setAlerts(true)
    }
  }
  return (
    <Page title="Track" status="Live" lede="Keep a list of wallets in this browser and get a notice when a balance changes while the page is open.">
      <div className="btnrow">
        <Pasteable set={setV}><input className="filter wide" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Add a wallet address 0x..." spellCheck={false} /></Pasteable>
        <button onClick={add}>Add</button>
        <button className="ghost" onClick={() => void toggleAlerts()}>{alerts ? 'Notifications on' : 'Turn on notifications'}</button>
        <button className="ghost" disabled={list.length === 0} onClick={() => download('veilmere-track.json', 'application/json', exportWatch())}>Export</button>
        <label className="btn ghost filebtn">
          Import
          <input type="file" accept="application/json" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { try { importWatch(await f.text()); setKick((k) => k + 1) } catch { setErr('Not a valid list') } } }} />
        </label>
      </div>
      {err && <p className="err">{err}</p>}
      <Win title="Wallets" right={`${list.length} of ${WATCH_LIMIT_PUBLIC}, saved in this browser only`}>
        <div className="tw">
          <table>
            <thead><tr><th>Address</th><th className="r">Token value</th><th className="r">Tokens</th><th className="r">Score</th><th>Latest change</th><th className="r">Read</th><th /></tr></thead>
            <tbody>
              {list.length === 0 && <tr><td colSpan={7} className="dim">No wallets yet. Add one above, or press Watch on a Reveal result.</td></tr>}
              {list.map((w) => (
                <tr key={w.address}>
                  <td className="m"><Link to={`/reveal?a=${w.address}`}>{short(w.address)}</Link> <a className="dim" href={`${EXPLORER}/address/${w.address}`}>explorer</a></td>
                  <td className="r">{w.at ? usd(w.tokenValueUsd, 0) : '...'}</td>
                  <td className="r">{w.at ? w.tokens : '...'}</td>
                  <td className="r">{w.at ? w.score : '...'}</td>
                  <td className="dim" style={{ whiteSpace: 'normal' }}>{w.log?.[0] ? `${w.log[0].text} (${ago(w.log[0].at)})` : 'none seen'}</td>
                  <td className="r dim">{w.at ? ago(w.at) : 'queued'}</td>
                  <td className="r"><button className="ghost" onClick={() => removeWatch(w.address)}>Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Win>
      <p className="note">Wallets are read again every 2 minutes while this page is open. Changes are detected by comparing token balances, so a transfer that nets to zero between two reads is not seen. Nothing runs when the tab is closed. No server, no account. The score here uses holdings only.</p>
    </Page>
  )
}
