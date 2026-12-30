import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import HeroWater from './pages/HeroWater.tsx'
import { APP_HOST, GITHUB_URL, VME_CA, NPM_URL, X_URL } from './site.ts'
const AccessPanel = lazy(() => import('./access.tsx').then((m) => ({ default: m.AccessPanel })))
import { Mark } from './Logo.tsx'
import { routeFor } from './routes.ts'
import { ICONS } from './icons.tsx'
import { api, num } from './lib.ts'

export type Status = 'Live' | 'Live (beta)' | 'In build' | 'In development' | 'In research'

/** Status is shown only when a page is not working yet. Live and beta pages carry their limits in About this tool. */
export const Tag = ({ s }: { s: Status }) => (s.startsWith('Live') ? null : <span className="tag">{s}</span>)

export { Card as Win } from './kit.tsx'

// header pictures, one per tool group.
const BANNER: Record<string, string> = { Exposure: 'exposure', Receiving: 'receiving', Permissions: 'permissions', Data: 'data', Build: 'data' }
// pages with a picture of their own
const OWN: Record<string, string> = { compare: 'compare', batch: 'batch', track: 'track', share: 'share', fixes: 'fixes', dossier: 'dossier', link: 'dossier', tools: 'tools', send: 'send', payroll: 'payroll', account: 'case', portfolio: 'portfolio', vault: 'vault', view: 'view', tokens: 'tokens', whales: 'whale', roadmap: 'path', changelog: 'changelog', reveal: 'reveal', receive: 'receive', approvals: 'approvals', agents: 'agents', access: 'access', docs: 'docs', handle: 'handle' }

export const Page = ({ title, lede, status, children }: { title: string; lede: string; status: Status; children: ReactNode }) => {
  const r = routeFor(typeof location === 'undefined' ? '' : location.pathname.replace(/\/$/, ''))
  const banner = r ? OWN[r.path.slice(1)] ?? BANNER[r.group] ?? '' : title === 'Page not found' ? 'lost' : ''
  return (
    <>
      {r && <nav className="crumb" aria-label="Breadcrumb"><span>{r.group === 'Build' ? 'Developers' : r.group}</span><span aria-hidden="true">/</span><span aria-current="page">{r.name}</span></nav>}
      <header className={`pg-head dots ${banner ? `has-banner banner-${banner}` : ''}`}>
        <div className="pg-title">
          {r && ICONS[r.path.slice(1)] && <span className="pg-ico ph-ico">{ICONS[r.path.slice(1)]}</span>}
          <h1>{title}</h1>
          <Tag s={status} />
        </div>
        <p className="lede">{lede}</p>
        {banner ? <picture><source media="(max-width: 760px)" srcSet={`/art/head-${banner}-hp.webp`} /><img className="pg-banner" src={`/art/head-${banner}.webp`} alt="" width="1600" height="533" /></picture> : <HeroWater />}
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
  tokenList: number
  volumeUsd24h: number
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

/** Address goes to Reveal, a token symbol goes to its token page. Press / anywhere to focus. */
/* VME contract address: shortened in the header, full on copy */
function CaCopy({ wide = false }: { wide?: boolean }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = window.setTimeout(() => setDone(false), 1600)
    return () => clearTimeout(t)
  }, [done])
  const copy = () => { void navigator.clipboard.writeText(VME_CA).then(() => setDone(true)) }
  return (
    <button type="button" className={`ca-copy ${wide ? 'wide' : ''}`} onClick={copy} aria-label={`Copy VME contract address ${VME_CA}`}>
      <span className="ca-k">VME</span>
      <span className="ca-v" aria-live="polite">{done ? 'Copied' : wide ? VME_CA : `${VME_CA.slice(0, 6)}…${VME_CA.slice(-4)}`}</span>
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
      <input ref={ref} value={v} onChange={(e) => setV(e.target.value)} placeholder="Wallet, token" aria-label="Search a wallet address or a token symbol" spellCheck={false} />
      <kbd>/</kbd>
    </form>
  )
}

export function Shell({ path, children }: { path: string; children: ReactNode }) {
  const mnav = useRef<HTMLDetailsElement>(null)
  // wide tables: name each cell after its column, so phones can lay a row out as a block (.stack-m in styles.css)
  useEffect(() => {
    const main = document.querySelector('main')
    if (!main) return
    const label = () => main.querySelectorAll('.win table').forEach((table) => {
      const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent?.trim() ?? '')
      if (heads.length < 5) return
      table.classList.add('stack-m')
      table.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (heads[i]) td.setAttribute('data-label', heads[i]) }))
    })
    label()
    const mo = new MutationObserver(label)
    mo.observe(main, { childList: true, subtree: true })
    return () => mo.disconnect()
  }, [])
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
            {VME_CA ? <CaCopy /> : s && s.block > 0 && <span className="blockno" title="Latest BNB Chain block this site has read">Block {num(s.block, 0)}</span>}
            {VME_CA && <Suspense fallback={null}><AccessPanel /></Suspense>}
            {path !== '/reveal' && <Link to="/reveal" className="btn topcta">Check a wallet</Link>}
            <details className="mnav" ref={mnav}>
              <summary><span className="m-o">Menu</span><span className="m-c">Close</span></summary>
              <div>
                <div className="m-feat">
                  {([['reveal', 'Reveal'], ['receive', 'Receive'], ['approvals', 'Approvals']] as const).map(([k, label]) => (
                    <Link key={k} to={`/${k}`} current={path === `/${k}`}><img src={`/art/${k}.webp`} alt="" width="320" height="320" /><span>{label}</span></Link>
                  ))}
                </div>
                {VME_CA && <CaCopy wide />}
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
                  <a href={NPM_URL} rel="noopener">npm</a>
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
        <div className="ft-mere" aria-hidden="true"><span className="ft-word">Veilmere</span><HeroWater centered /></div>
        <div className="wrap">
          <div className="fcols">
            <div className="fbrand">
              <span className="brand"><Mark size={22} /><span>Veilmere</span></span>
              <p>Privacy control for BNB Chain.</p>
              <div className="fsocial">
                {X_URL && <a href={X_URL} rel="noopener" aria-label="Veilmere on X"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M18.9 2h3.3l-7.2 8.3L23.500 22h-6.600l-5.2-6.8L5.700 22H2.400l7.7-8.8L2 2h6.800l4.7 6.200zm-1.2 18h1.800L7.800 3.9H5.900z" /></svg></a>}
                <a href={GITHUB_URL} rel="noopener" aria-label="Veilmere on GitHub"><svg viewBox="0 0 16 16" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" /></svg></a>
                <a href={NPM_URL} rel="noopener" aria-label="Veilmere on npm"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M2 2h20v20H2zM5 5v14h7V8h4v11h3V5z" /></svg></a>
              </div>
            </div>
            {MENUS.slice(0, 2).map(([n, items]) => <div key={n}><h4>{n}</h4>{items.map((i) => <Link key={i.to} to={i.to}>{i.label}</Link>)}</div>)}
            <div className="fres"><h4>Resources</h4><Link to="/docs">Docs</Link><Link to="/api">API and MCP</Link><Link to="/agents">Agents</Link><Link to="/tokens">Token pages</Link><Link to="/whales">Whale feed</Link><Link to="/access">Holder access</Link><Link to="/changelog">Changelog</Link><Link to="/roadmap">Roadmap</Link></div>
          </div>
        </div>
      </footer>
    </>
  )
}

/** Phones: one tap to drop a copied address into the field. On desktop the wrapper takes no part in layout. */
export const Pasteable = ({ set, children }: { set: (v: string) => void; children: ReactNode }) => (
  <span className="paste-wrap">
    {children}
    <button type="button" className="paste" onClick={(e) => {
      const field = e.currentTarget.parentElement?.querySelector<HTMLElement>('input')
      navigator.clipboard?.readText().then((t) => { if (t.trim()) set(t.trim()) }).catch(() => field?.focus())
    }}>Paste</button>
  </span>
)

