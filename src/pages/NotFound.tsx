import { useEffect } from 'react'
import { Link, Page } from '../ui.tsx'
import { ROUTES } from '../routes.ts'

/** A path that no page answers. Suggests a page whose name or path is close to what was typed. */
export function NotFoundPage({ path }: { path: string }) {
  // Loads after App sets the title for the path, so this title stands. Search engines are told not to index it.
  useEffect(() => {
    document.title = 'Page not found | Veilmere'
    const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex'; document.head.appendChild(m)
    return () => m.remove()
  }, [path])
  const seg = path.split('/').filter(Boolean)[0]?.toLowerCase() ?? ''
  const near = seg.length >= 3
    ? ROUTES.find((r) => { const p = r.path.slice(1); return p.startsWith(seg.slice(0, 3)) || seg.startsWith(p) || r.name.toLowerCase().startsWith(seg.slice(0, 3)) })
    : undefined
  return (
    <Page title="Page not found" status="Live" lede="No page lives at this address. The link may be mistyped or out of date.">
      <div className="pad empty hm-none nf-page">
        <h2><code>{decodeURIComponent(path)}</code> does not exist</h2>
        {near && <p>Did you mean <Link to={near.path}>{near.name}</Link>? {near.line}</p>}
        <div className="btnrow">
          <Link to="/" className="btn">Go to the home page</Link>
          <Link to="/tools" className="btn ghost">See all tools</Link>
        </div>
      </div>
    </Page>
  )
}
