import { useEffect, useRef, useState } from 'react'
import type { RevealResult } from '../../core/reveal.ts'
import { fixesFor } from '../../core/fixes.ts'
import examples from '../examples.json'
import { api, isAddr, short } from '../lib.ts'
import { SITE_URL } from '../site.ts'
import { go, Link, Page, useCached, Pasteable } from '../ui.tsx'
import { routeFor } from '../routes.ts'
import { Feed, TokenTable } from './Market.tsx'
import { scoreCardCanvas } from './share.ts'

const line = (p: string) => routeFor(p)?.line ?? ''

export const TokensPage = () => (
  <Page title="Token pages" status="Live" lede={line('/tokens')}>
    <TokenTable height={640} onPick={(r) => go(`/token/${r.symbol}`)} />
  </Page>
)

export const WhalesPage = () => (
  <Page title="Whale feed" status="Live" lede={line('/whales')}>
    <Feed height={640} />
  </Page>
)

/** Reads one wallet. Starts on an example so the page is filled when it opens. */
function useWallet(initial: string) {
  const [addr, setAddr] = useState(initial)
  const [res, setRes] = useState<RevealResult | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const id = useRef(0)
  async function read(a: string) {
    if (!isAddr(a)) return setErr('Enter a full 0x address, 42 characters.')
    const n = ++id.current
    setBusy(true)
    setErr('')
    try {
      const q = await api<RevealResult>(`/reveal/${a.trim()}?mode=fast`)
      if (n === id.current) setRes(q)
      const r = await api<RevealResult>(`/reveal/${a.trim()}`)
      if (n === id.current) setRes(r)
    } catch (e) {
      if (n === id.current) setErr((e as Error).message)
    } finally {
      if (n === id.current) setBusy(false)
    }
  }
  useEffect(() => {
    void read(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return { addr, setAddr, res, err, busy, read }
}

const AddressBar = ({ w, label }: { w: ReturnType<typeof useWallet>; label: string }) => (
  <form className="btnrow" onSubmit={(e) => { e.preventDefault(); void w.read(w.addr) }}>
    <Pasteable set={w.setAddr}><input className="filter wide" value={w.addr} onChange={(e) => w.setAddr(e.target.value)} spellCheck={false} aria-label="Wallet address" /></Pasteable>
    <button disabled={w.busy}>{w.busy ? 'Reading' : label}</button>
  </form>
)

export function FixesPage() {
  const w = useWallet(new URLSearchParams(location.search).get('a') ?? examples[0])
  const fixes = w.res ? fixesFor(w.res.score.factors) : []
  return (
    <Page title="Exposure fixes" status="Live" lede={line('/fixes')}>
      <AddressBar w={w} label="Show fixes" />
      {w.err && <p className="err">{w.err}</p>}
      {w.res && (
        <>
          <p className="note">{w.addr === examples[0] ? 'Example: a real wallet, read just now. ' : ''}Score {w.res.score.value} of 100 for {short(w.res.address)}. <Link to={`/reveal?a=${w.res.address}`}>Open the full read</Link></p>
          <div className="trows">
            {fixes.map((f) => (
              <div key={f.factor} className="fixrow">
                <b>{f.factor}</b><span className="fp">+{f.points}</span>
                <p>{f.step}</p>
                <p className="dim">{f.limit}</p>
              </div>
            ))}
            {fixes.length === 0 && <p className="note">Nothing readable adds to the score, so there is no step to suggest.</p>}
          </div>
        </>
      )}
    </Page>
  )
}

export function SharePage() {
  const w = useWallet(examples[0])
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (w.res) setUrl(scoreCardCanvas(w.res, SITE_URL).toDataURL('image/png'))
  }, [w.res])
  return (
    <Page title="Share card" status="Live" lede={line('/share')}>
      <AddressBar w={w} label="Make card" />
      {w.err && <p className="err">{w.err}</p>}
      {url && w.res && (
        <div className="sharebox">
          <img src={url} alt={`Score card: ${w.res.score.value} of 100 exposed`} width={600} height={315} />
          <div className="btnrow">
            {'share' in navigator && <button onClick={async () => {
              const file = new File([await (await fetch(url)).blob()], 'veilmere-score.png', { type: 'image/png' })
              const text = `My wallet is ${w.res!.score.value}/100 exposed. Check yours: ${SITE_URL}`
              await navigator.share(navigator.canShare?.({ files: [file] }) ? { files: [file], text } : { text }).catch(() => {})
            }}>Share</button>}
            <a className="btn" href={url} download="veilmere-score.png">Download image</a>
            <button className="ghost" onClick={() => window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(`My wallet is ${w.res!.score.value}/100 exposed. Check yours:`)}&url=${encodeURIComponent(SITE_URL)}`, '_blank', 'noopener')}>Post on X</button>
          </div>
          <p className="note">{w.addr === examples[0] ? 'Example: a real wallet, read just now. ' : ''}The card holds the score and two factor names. It holds no address and no balances.</p>
        </div>
      )}
    </Page>
  )
}

/** Pay links home. With a # link it is the payer page, which App renders instead. */

export function InBuildPage({ path }: { path: string }) {
  const r = routeFor(path)!
  const { data } = useCached<{ open: boolean }>('access-me', '/access/me', 60_000)
  return (
    <Page title={r.name} status="In build" lede={r.line}>
      <div className="inb">
        <svg className="inb-art" viewBox="0 0 160 96" aria-hidden="true">
          <rect x="22" y="18" width="116" height="60" rx="10" />
          <path d="M22 36h116M40 52h56M40 62h36" />
          <circle cx="34" cy="27" r="2.5" /><circle cx="44" cy="27" r="2.5" /><circle cx="54" cy="27" r="2.5" />
        </svg>
        <div>
          <h2>Not open yet</h2>
          <p>This tool is in build. Nothing here runs today.{path === '/access' && data && !data.open ? ' It opens when the VME contract address is set.' : ''} The section below says how it is planned and what it will not do.</p>
          <div className="btnrow"><Link to="/tools" className="btn">See the tools that work today</Link><Link to="/roadmap" className="btn ghost">Roadmap</Link></div>
        </div>
      </div>
    </Page>
  )
}
