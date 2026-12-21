import { ACCESS, type Tier } from '../../core/access.ts'
import { MERE_CA } from '../site.ts'
import { Page, Win } from '../ui.tsx'

const tiers: [Tier, string][] = [['public', 'Public'], ['holder', 'Holder'], ['core', 'Core']]
const L = ACCESS.limits
const th = ACCESS.thresholds
const rows: [string, (t: Tier) => string][] = [
  ['Needs MERE', (t) => (t === 'public' ? 'none' : `${th[t]}% of supply or more`)],
  ['API requests per minute', (t) => String(L[t].perMinute)],
  ['API requests per day', (t) => String(L[t].perDay)],
  ['Batch Reveal addresses', (t) => String(L[t].batchReveal)],
  ['Watched addresses', (t) => String(L[t].watch)],
  ['MCP requests per minute', (t) => String(L[t].mcpPerMinute)],
  ['Whale feed minimum', (t) => `$${L[t].whaleMinUsd.toLocaleString('en-US')}`],
  ['Whale feed history', (t) => `${L[t].whaleHistory} hours`],
  ['Full CSV and JSON export', (t) => (L[t].fullExport ? 'yes' : 'first 25 rows')],
]

export function TokenAccess() {
  return (
    <Page title="Holder access" status="In development" lede="Holding MERE raises rate limits and list sizes. It grants nothing else.">
      {!MERE_CA && <p className="callout">Holder access opens when MERE is live. The numbers below are the plan, not yet enforced.</p>}
      <Win title="Tiers" right="share of total supply">
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th />
                {tiers.map(([, n]) => <th key={n} className="r">{n}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, f]) => (
                <tr key={label}>
                  <td>{label}</td>
                  {tiers.map(([t]) => <td key={t} className="r">{f(t)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Win>
      <h2>How it is checked</h2>
      <ol className="steps">
        <li>You sign a short message with your wallet. It costs no gas and sends no transaction.</li>
        <li>The server verifies the signature, then reads your MERE balance and the total supply on Robinhood Chain.</li>
        <li>It issues a session token that lasts one hour. Limits are enforced on the server, per wallet.</li>
      </ol>
      <h2>What it does not do</h2>
      <ul className="plain">
        <li>It does not hold, lock or stake your tokens. Balance is read, never moved.</li>
        <li>It does not promise a price, income, revenue share or burns.</li>
        <li>It does not store your keys. Sessions are signed tokens, not accounts.</li>
        <li>If your balance drops below a threshold, the next sign-in puts you in a lower tier.</li>
      </ul>
    </Page>
  )
}
