import type { RevealResult } from '../../core/reveal.ts'
import { EXPLORER } from '../site.ts'
import { num, short, usd } from '../lib.ts'
import { Link, Win } from '../ui.tsx'
import { Ring } from './Ledger.tsx'
import { Num } from './Home.tsx'
import { fixesFor } from '../../core/fixes.ts'

const KIND: Record<string, string> = { mint: 'Mint', known: 'Known address', contract: 'Contract', wallet: 'Wallet' }

export function RevealView({ r, sample }: { r: RevealResult; sample?: boolean }) {
  return (
    <>
      <div className="cols rv-top">
        <div className="rv-score">
          <span className="lg-cap">Exposure score</span>
          <div className="lg-ringbox"><Ring value={r.score.value} size={168} stroke={10} /><b><Num v={r.score.value} f={String} /></b></div>
          <span className="rv-of">out of {r.score.max}</span>
          <p>Higher means more can be read from public data. It is not a risk rating and not a judgment of the owner.</p>
        </div>
        <Win title="Score factors" right={`${r.score.factors.length} found`}>
          <div className="tw">
            <table className="stag">
              <thead>
                <tr><th>Factor</th><th>Evidence</th><th className="r">Points</th></tr>
              </thead>
              <tbody>
                {r.score.factors.length === 0 && <tr><td colSpan={3} className="dim">Nothing readable found.</td></tr>}
                {r.score.factors.map((f) => (
                  <tr key={f.label}><td>{f.label}</td><td className="dim">{f.evidence}</td><td className="r acc">+{f.points}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Win>
      </div>

      <Win title="Fix list" right="what you can do from here">
        <div className="tw">
          <table className="stag fixtab">
            <thead><tr><th>Problem</th><th>Step</th><th>Does not fix</th><th /></tr></thead>
            <tbody>
              {[...fixesFor(r.score.factors), { factor: 'Token approvals', points: 0, step: 'Revoke unlimited approvals and approvals to spenders you do not recognize, so no contract can move your tokens without you.', limit: 'An approval that was already used cannot be undone.', action: { label: 'Check approvals', to: `/approvals?a=${r.address}` } }].map((f) => (
                <tr key={f.factor}>
                  <td style={{ fontWeight: 500 }}>{f.factor}{f.points > 0 && <span className="dim"> +{f.points}</span>}</td>
                  <td data-l="Step" style={{ whiteSpace: 'normal' }}>{f.step}</td>
                  <td data-l="Does not fix" className="dim" style={{ whiteSpace: 'normal' }}>{f.limit}</td>
                  <td className="r">{f.action && <Link to={f.action.to} className="btn ghost">{f.action.label}</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note" style={{ padding: '0 16px 14px' }}>None of these steps remove history. Old transactions and public transaction hashes stay public.</p>
      </Win>

      <Win title="Assets held" right={<>{r.type} {sample ? '' : short(r.address)} at block {num(r.block, 0)}</>}>
        <div className="tw">
          <table>
            <thead>
              <tr><th>Token</th><th>Name</th><th className="r">Balance</th><th className="r">Price</th><th className="r">Value</th></tr>
            </thead>
            <tbody>
              {r.holdings.length === 0 && <tr><td colSpan={5} className="dim">No stock tokens held at this address.</td></tr>}
              {r.holdings.map((h) => (
                <tr key={h.token}>
                  <td className="m">{h.symbol}</td>
                  <td className="dim">{h.name}</td>
                  <td className="r">{num(h.balance, 6)}</td>
                  <td className="r">{usd(h.price)}</td>
                  <td className="r acc">{usd(h.valueUsd)}</td>
                </tr>
              ))}
              {r.holdings.length > 0 && (
                <tr><td colSpan={4} className="dim">Stock total</td><td className="r acc">{usd(r.stockValueUsd)}</td></tr>
              )}
              <tr><td className="m">USDG</td><td className="dim">Global Dollar</td><td className="r">{num(r.usdg, 2)}</td><td className="r">$1.00</td><td className="r">{usd(Number(r.usdg))}</td></tr>
              <tr><td className="m">ETH</td><td className="dim">Native balance</td><td className="r">{num(r.eth, 6)}</td><td className="r" /><td className="r" /></tr>
              {(r.otherTokens ?? []).map((t) => (
                <tr key={t.token}><td className="m">{t.symbol}</td><td className="dim"><a href={`${EXPLORER}/token/${t.token}`}>{short(t.token)}</a> {t.priceUsd ? t.name : 'unpriced'}</td><td className="r">{num(t.balance, 4)}</td><td className="r">{t.priceUsd ? usd(t.priceUsd) : ''}</td><td className="r">{t.priceUsd ? usd(t.priceUsd * Number(t.balance)) : ''}</td></tr>
              ))}
              {Number(r.weth) > 0 && <tr><td className="m">WETH</td><td className="dim">Wrapped ETH</td><td className="r">{num(r.weth, 6)}</td><td className="r" /><td className="r" /></tr>}
            </tbody>
          </table>
        </div>
      </Win>

      <div className="cols">
        <Win title="First source" right="first inbound transfer seen">
          <div className="tw">
            <table>
              <thead><tr><th>From</th><th>Type</th><th className="r">Block</th></tr></thead>
              <tbody>
                {r.sources.length === 0 && <tr><td colSpan={3} className="dim">No inbound token transfer found for the tokens checked.</td></tr>}
                {r.sources.map((s) => (
                  <tr key={s.token + s.tx}>
                    <td className="m"><a href={`${EXPLORER}/address/${s.from}`}>{short(s.from)}</a>{s.label ? <span className="dim"> {s.label}</span> : null}</td>
                    <td>{KIND[s.kind]}</td>
                    <td className="r"><a href={`${EXPLORER}/tx/${s.tx}`}>{num(s.block, 0)}</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Win>
        <Win title="Links to known addresses" right="free label list only">
          <div className="tw">
            <table>
              <thead><tr><th>Address</th><th>Label</th><th>Relation</th></tr></thead>
              <tbody>
                {r.links.length === 0 && <tr><td colSpan={3} className="dim">No counterparty found.</td></tr>}
                {r.links.map((l) => (
                  <tr key={l.address}>
                    <td className="m"><a href={`${EXPLORER}/address/${l.address}`}>{short(l.address)}</a></td>
                    <td className={l.label.startsWith('Unlabeled') ? 'dim' : ''}>{l.label}</td>
                    <td className="dim">{l.relation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Win>
      </div>
      <aside className="rv-next">
        <div><b>Receive without showing this wallet</b><span>The holdings and first source above are public. A one-time address for each payment keeps new payments from being listed under it. Payer, amount and hashes stay public.</span></div>
        <Link to="/receive" className="lg-link">Create a receiving link</Link>
      </aside>
      <div style={{ margin: '6px 0 0' }}>
        {r.coverage.map((c) => (
          <p key={c} className="note">{c}</p>
        ))}
      </div>
    </>
  )
}
