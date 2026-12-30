import { useRef, useState } from 'react'
import type { RevealResult } from '../../core/reveal.ts'
import { fixesFor } from '../../core/fixes.ts'
import examples from '../examples.json'
import { api, isAddr, num, short, usd } from '../lib.ts'
import { SITE_URL } from '../site.ts'
import { go, Link, Pasteable } from '../ui.tsx'
import { RevealView } from './RevealView.tsx'
import { scoreCardCanvas } from './share.ts'

export function HeroReveal() {
  const [v, setV] = useState('')
  const [res, setRes] = useState<RevealResult | null>(null)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const run = useRef(0)

  async function submit(addr: string) {
    const a = addr.trim()
    if (!isAddr(a)) return setErr('Enter a full 0x address (42 characters).')
    const id = ++run.current
    setErr('')
    setBusy(true)
    setRes(null)
    setMore(false)
    try {
      const quick = await api<RevealResult>(`/reveal/${a}?mode=fast`)
      if (id !== run.current) return
      setRes(quick)
      setBusy(false)
      setMore(true)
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
  const tryOne = (a: string) => {
    setV(a)
    void submit(a)
  }
  const download = () => {
    if (!res) return
    const a = document.createElement('a')
    a.download = 'veilmere-score.png'
    a.href = scoreCardCanvas(res, SITE_URL).toDataURL('image/png')
    a.click()
  }
  const tweet = () => {
    if (!res) return
    const text = `My wallet is ${res.score.value}/100 exposed. Check yours:`
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(SITE_URL)}`, '_blank', 'noopener')
  }
  const fixes = res ? fixesFor(res.score.factors).slice(0, 2) : []
  return (
    <>
      <form className="bigask" onSubmit={(e) => { e.preventDefault(); void submit(v) }}>
        <Pasteable set={setV}><input value={v} onChange={(e) => setV(e.target.value)} placeholder="Paste any wallet address" spellCheck={false} aria-label="Wallet address" /></Pasteable>
        <button disabled={busy}>{busy ? 'Reading' : 'See everything'}</button>
      </form>
      <div className="chips">
        <span className="label">Try an example</span>
        {examples.map((a) => (
          <button key={a} className="chip" onClick={() => tryOne(a)}>{short(a)}</button>
        ))}
      </div>
      {err && <p className="err" style={{ marginTop: 10 }}>{err}</p>}
      {res && (
        <section className="result">
          <div className="scoreline">
            <div>
              <span className="bigscore">{res.score.value}</span>
              <span className="of">/ 100 exposed</span>
            </div>
            <div className="kpis">
              <span><span className="label">Token value</span><b>{usd(res.tokenValueUsd, 0)}</b></span>
              <span><span className="label">Tokens</span><b>{num(res.holdings.length, 0)}</b></span>
              <span><span className="label">First source</span><b>{res.firstSource ? short(res.firstSource.from) : more ? 'loading' : 'not found'}</b></span>
            </div>
            <div className="btnrow">
              <button onClick={tweet}>Share to X</button>
              <button className="ghost" onClick={download}>Download image</button>
              <button className="ghost" onClick={() => go(`/reveal?a=${res.address}`)}>Open full Reveal</button>
            </div>
          </div>
          <p className="note">The score measures how much public chain data reveals about this address. It is not a risk rating. {more && 'First source and links are still loading, up to 60 seconds.'}</p>
          <RevealView r={res} />
          <div className="closeit">
            <div>
              <h3>Close it</h3>
              {fixes.length > 0 ? (
                <ol className="steps">
                  {fixes.map((f) => (
                    <li key={f.factor}><b>{f.step}</b> <span className="dim">{f.limit}</span></li>
                  ))}
                </ol>
              ) : (
                <p className="note">Nothing readable here to close.</p>
              )}
            </div>
            <Link to="/receive" className="btn">Create a pay link</Link>
          </div>
        </section>
      )}
    </>
  )
}
