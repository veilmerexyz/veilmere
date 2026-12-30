import { ICONS } from '../icons.tsx'
import { routeFor } from '../routes.ts'
import { Link } from '../ui.tsx'

/** The same three blocks under every tool page: how it works, honest limits, related tools. */
export function PageInfo({ path }: { path: string }) {
  const r = routeFor(path)
  if (!r || (r.how.length === 0 && r.limits.length === 0 && r.related.length === 0)) return null
  return (
    <details className="pinfo about" open>
      <summary>
        <b>About this tool</b>
        {r.limits[0] && <span className="lim"><i className="dot" aria-hidden="true" />{r.limits[0]}</span>}
      </summary>
      <div className="pcols">
      {r.how.length > 0 && (
        <div className="how">
          <h2>How it works</h2>
          <ol>{r.how.map((h) => <li key={h}>{h}</li>)}</ol>
        </div>
      )}
      {r.limits.length > 0 && (
        <div className="lims">
          <h2>Limits</h2>
          <ul>{r.limits.map((h) => <li key={h}>{h}</li>)}</ul>
        </div>
      )}
      {r.related.length > 0 && (
        <div className="more">
          <h2>Related</h2>
          <ul className="rel">
            {r.related.map((p) => {
              const x = routeFor(p)
              return x ? <li key={p}>{ICONS[p.slice(1)] ?? ICONS[p === '/link' ? 'compare' : 'reveal']}<Link to={p}>{x.name}</Link><span>{x.line}</span></li> : null
            })}
          </ul>
        </div>
      )}
    </div>
    </details>
  )
}
