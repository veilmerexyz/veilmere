import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { APP_HOST, GITHUB_URL, MERE_CA, X_URL } from './site.ts'
const AccessPanel = lazy(() => import('./access.tsx').then((m) => ({ default: m.AccessPanel })))
import { Mark } from './Logo.tsx'
import { routeFor } from './routes.ts'
import { ICONS } from './icons.tsx'
import { api, num } from './lib.ts'

export type Status = 'Live' | 'Live (beta)' | 'In build' | 'In development' | 'In research'

/** Status is shown only when a page is not working yet. Live and beta pages carry their limits in About this tool. */
export const Tag = ({ s }: { s: Status }) => (s.startsWith('Live') ? null : <span className="tag">{s}</span>)

export { Card as Win } from './kit.tsx'

export const Page = ({ title, lede, status, children }: { title: string; lede: string; status: Status; children: ReactNode }) => {
  const r = routeFor(typeof location === 'undefined' ? '' : location.pathname.replace(/\/$/, ''))
  return (
    <>
      {r && <nav className="crumb" aria-label="Breadcrumb"><span>{r.group === 'Build' ? 'Developers' : r.group}</span><span aria-hidden="true">/</span><span aria-current="page">{r.name}</span></nav>}
      <header className="pg-head dots">
        <div className="pg-title">
          {r && ICONS[r.path.slice(1)] && <span className="pg-ico ph-ico">{ICONS[r.path.slice(1)]}</span>}
          <h1>{title}</h1>
          <Tag s={status} />
        </div>
        <p className="lede">{lede}</p>
      </header>
      <div className="tool">{children}</div>
    </>
  )
}

/** Pages that belong to the project site. Everything else is a tool and lives under /app. */
const SITE_PATHS = ['/', '/docs', '/roadmap', '/changelog']
export const isSitePath = (p: string) => SITE_PATHS.includes(p) || p.startsWith('/@') || /^\/pay\/0x/i.test(p)

/** Turns an internal path (such as /reveal?a=0x..) into the address the browser should use. */
export function appHref(path: string): string {
  return APP_HOST && !/^https?:/.test(path) && !isSitePath(path.split(/[?#]/)[0] || '/') && location.hostname !== APP_HOST ? `https://${APP_HOST}${path}` : path
}

export function go(path: string) {
  const to = appHref(path)
  if (/^https?:/.test(to)) return void location.assign(to)
  history.pushState(null, '', to)
  window.dispatchEvent(new PopStateEvent('popstate'))
  if (!to.includes('#')) window.scrollTo(0, 0)
}

export const Link = ({ to, children, className, current }: { to: string; children: ReactNode; className?: string; current?: boolean }) => (
  <a
    href={appHref(to)}
    className={className}
    aria-current={current ? 'page' : undefined}
    onClick={(e) => {
      if (e.metaKey || e.ctrlKey) return
      e.preventDefault()
      go(to)
    }}
  >
    {children}
  </a>
)

export interface Stats {
  block: number
  blockTime: number
  stockTokens: number
  mintBurnUsd24h: number
}

/** Shows the last good value at once (localStorage), refreshes in the background. */
export function useCached<T>(key: string, path: string, every = 30_000) {
  const [state, setState] = useState<{ data: T | null; at: number }>(() => {
    try {
      const raw = localStorage.getItem('vm:' + key)
      return raw ? (JSON.parse(raw) as { data: T; at: number }) : { data: null, at: 0 }
    } catch {
      return { data: null, at: 0 }
    }
  })
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let off = false
    const load = () =>
      api<T>(path)
        .then((data) => {
          if (off) return
          const v = { data, at: Date.now() }
          setState(v)
          setFailed(false)
          try {
            localStorage.setItem('vm:' + key, JSON.stringify(v))
          } catch {
            /* storage full */
          }
        })
        .catch(() => !off && setFailed(true))
    void load()
    const t = setInterval(load, every)
    return () => {
      off = true
      clearInterval(t)
    }
  }, [key, path, every])
  return { data: state.data, at: state.at, failed }
}

export const ago = (ms: number) => {
  if (!ms) return ''
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000))
  return s < 90 ? `${s}s ago` : `${Math.round(s / 60)}m ago`
}

export const useStats = () => useCached<Stats>('stats', '/stats').data

interface MenuItem {
  to: string
  label: string
  line: string
  flag?: string
}
const item = (p: string): MenuItem => {
  const r = routeFor(p)!
  return { to: p, label: r.name, line: r.line.split('.')[0], flag: r.status === 'In build' ? 'In build' : undefined }
}
const MENUS: [string, MenuItem[]][] = [
  ['Exposure', ['/reveal', '/compare', '/batch', '/fixes', '/share', '/track'].map(item)],
  ['Receiving', ['/receive', '/account', '/view', '/send', '/payroll', '/contacts', '/portfolio', '/vault'].map(item)],
  ['Permissions', ['/approvals'].map(item)],
  ['Data', ['/tokens', '/whales'].map(item)],
  ['Developers', ['/api', '/agents', '/access', '/changelog'].map(item)],
]

function Menu({ name, items, path }: { name: string; items: MenuItem[]; path: string }) {
  const on = items.some((i) => i.to === path)
  if (items.length === 1) return <Link to={items[0].to} className={on ? 'on' : ''} current={on}>{name}</Link>
  return (
    <div className={`menu ${on ? 'on' : ''}`}>
      <button className="mbtn" aria-haspopup="true">{name}</button>
      <div className="mpanel" role="menu">
        {items.map((i, n) => (
          <div key={i.to} className="mitem" style={{ '--i': n } as CSSProperties}><Link to={i.to} current={i.to === path}><b>{i.label}{i.flag && <em>{i.flag}</em>}</b><span>{i.line}</span></Link></div>
        ))}
      </div>
    </div>
  )
}

/** Address goes to Reveal, a stock symbol goes to its token page. Press / anywhere to focus. */
/* MERE contract address: shortened in the header, full on copy */
function CaCopy({ wide = false }: { wide?: boolean }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = window.setTimeout(() => setDone(false), 1600)
    return () => clearTimeout(t)
  }, [done])
  const copy = () => { void navigator.clipboard.writeText(MERE_CA).then(() => setDone(true)) }
  return (
    <button type="button" className={`ca-copy ${wide ? 'wide' : ''}`} onClick={copy} aria-label={`Copy MERE contract address ${MERE_CA}`}>
      <span className="ca-k">MERE</span>
      <span className="ca-v" aria-live="polite">{done ? 'Copied' : wide ? MERE_CA : `${MERE_CA.slice(0, 6)}…${MERE_CA.slice(-4)}`}</span>
      {wide && <span className="ca-s">{done ? '' : 'Copy'}</span>}
    </button>
  )
}

function Search() {
  const [v, setV] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(el.tagName)) {
        e.preventDefault()
        ref.current?.focus()
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
  return (
    <form
      className="search"
      onSubmit={(e) => {
        e.preventDefault()
        const q = v.trim()
        if (!q) return
        go(/^0x[0-9a-fA-F]{40}$/.test(q) ? `/reveal?a=${q}` : `/token/${q.toUpperCase()}`)
        setV('')
        ref.current?.blur()
      }}
    >
      <input ref={ref} value={v} onChange={(e) => setV(e.target.value)} placeholder="Wallet or token" aria-label="Search a wallet address or a stock token symbol" spellCheck={false} />
      <kbd>/</kbd>
    </form>
  )
}

export function Shell({ path, children }: { path: string; children: ReactNode }) {
  const mnav = useRef<HTMLDetailsElement>(null)
  // close the phone menu after a link in it is followed
  useEffect(() => { if (mnav.current) mnav.current.open = false }, [path])
  const s = useStats()
  return (
    <>
      <header className="top">
        <div className="wrap">
          <Link to="/" className="brand">
            <Mark size={26} />
            <span>Veilmere</span>
          </Link>
          <nav className="nav" aria-label="Main">
            {MENUS.map(([n, items]) => <Menu key={n} name={n} items={items} path={path} />)}
            <Link to="/docs" className={path === '/docs' ? 'on' : ''} current={path === '/docs'}>Docs</Link>
          </nav>
          <div className="right">
            <Search />
            {MERE_CA ? <CaCopy /> : s && s.block > 0 && <span className="blockno" title="Latest Robinhood Chain block this site has read">Block {num(s.block, 0)}</span>}
            {MERE_CA && <Suspense fallback={null}><AccessPanel /></Suspense>}
            {path !== '/reveal' && <Link to="/reveal" className="btn topcta">Check a wallet</Link>}
            <details className="mnav" ref={mnav}>
              <summary><span className="m-o">Menu</span><span className="m-c">Close</span></summary>
              <div>
                {MERE_CA && <CaCopy wide />}
                {MENUS.map(([n, items]) => (
                  <div key={n}>
                    <h5>{n}</h5>
                    {items.map((i) => <Link key={i.to} to={i.to} current={i.to === path}>{i.label}</Link>)}
                  </div>
                ))}
                <div>
                  <h5>Site</h5>
                  <Link to="/docs">Docs</Link>
                  <Link to="/roadmap">Roadmap</Link>
                  <a href={GITHUB_URL} rel="noopener">GitHub</a>
                  {X_URL && <a href={X_URL} rel="noopener">X</a>}
                </div>
              </div>
            </details>
          </div>
        </div>
      </header>
      <main>
        {path === '/' ? children : <div className="wrap">{children}</div>}
      </main>
      <footer className="site">
        <div className="wrap">
          <div className="fcols">
            <div className="fbrand">
              <span className="brand"><Mark size={22} /><span>Veilmere</span></span>
              <p>Privacy control for Robinhood Chain.</p>
            </div>
            {MENUS.slice(0, 2).map(([n, items]) => <div key={n}><h4>{n}</h4>{items.map((i) => <Link key={i.to} to={i.to}>{i.label}</Link>)}</div>)}
            <div><h4>Resources</h4><Link to="/docs">Docs</Link><Link to="/api">API and MCP</Link><Link to="/agents">Agents</Link><Link to="/tokens">Token pages</Link><Link to="/whales">Whale feed</Link><Link to="/access">Holder access</Link><Link to="/changelog">Changelog</Link><Link to="/roadmap">Roadmap</Link><a href={GITHUB_URL} rel="noopener">GitHub</a>{X_URL && <a href={X_URL} rel="noopener">X</a>}</div>
          </div>
        </div>
      </footer>
    </>
  )
}
