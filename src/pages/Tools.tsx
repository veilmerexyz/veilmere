import type { CSSProperties } from 'react'
import { ROUTES } from '../routes.ts'
import { Link, Page } from '../ui.tsx'
import { ICONS } from '../icons.tsx'

const HIDDEN = ['/dossier', '/link', '/close', '/handle']
const GROUPS = ['Exposure', 'Receiving', 'Permissions', 'Data', 'Build'] as const
/* Most used first: the pay flow, then the tools around it. */
const ORDER = ['/receive', '/send', '/account', '/payroll', '/approvals', '/contacts', '/portfolio', '/vault', '/track']
const rank = (p: string) => { const i = ORDER.indexOf(p); return i < 0 ? ORDER.length : i }
const LEDE: Record<(typeof GROUPS)[number], string> = {
  Exposure: 'See what the public can read about any address.',
  Receiving: 'Receive and pay without listing payments under your wallet.',
  Permissions: 'See who can move your tokens, and take that away.',
  Data: 'Robinhood stock tokens, read from the chain.',
  Build: 'Use Veilmere from your own code or agent.',
}

export function ToolsPage() {
  return (
    <Page title="Tools" status="Live" lede="Every tool and its status. Each reads public chain data, and keys stay in your browser.">
      {GROUPS.map((g) => (
        <section key={g} className="tgroup tl" aria-labelledby={`tg-${g}`}>
          <div className="tl-h">
            <h2 id={`tg-${g}`}>{g}</h2>
            <p>{LEDE[g]}</p>
          </div>
          <ul className="tl-grid">
            {ROUTES.filter((r) => r.group === g && !HIDDEN.includes(r.path)).sort((a, b) => rank(a.path) - rank(b.path)).map((t, i) => (
              <li key={t.path} style={{ '--i': i } as CSSProperties}>
                <Link to={t.path} className="pg-card">
                  <span className="pg-ico">{ICONS[t.path.slice(1)] ?? ICONS.all}</span>
                  <b className="pg-n">{t.name}</b>
                  <span className="pg-d">{t.line}</span>
                  {t.status !== 'Live' && <span className="tl-s">{t.status}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="note">Tools without a mark are live. Beta tools work today and list their limits on their own page. In build is not ready yet.</p>
    </Page>
  )
}
