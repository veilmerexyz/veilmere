import { lazy, Suspense, useEffect, useState } from 'react'
import { Shell } from './ui.tsx'
import { Home } from './pages/Home.tsx'
import { PageInfo } from './pages/PageInfo.tsx'
import { REDIRECTS, ROUTES, SITE_ORIGIN, isPage, routeFor } from './routes.ts'

const MotionPage = lazy(() => import('./pages/Motion.tsx').then((m) => ({ default: m.MotionPage })))
const RevealPage = lazy(() => import('./pages/Reveal.tsx').then((m) => ({ default: m.RevealPage })))
const ReceivePage = lazy(() => import('./pages/Receive.tsx').then((m) => ({ default: m.ReceivePage })))
const AccountPage = lazy(() => import('./pages/Account.tsx').then((m) => ({ default: m.AccountPage })))
const PayrollPage = lazy(() => import('./pages/Payroll.tsx').then((m) => ({ default: m.PayrollPage })))
const ContactsPage = lazy(() => import('./pages/Contacts.tsx').then((m) => ({ default: m.ContactsPage })))
const PortfolioPage = lazy(() => import('./pages/Portfolio.tsx').then((m) => ({ default: m.PortfolioPage })))
const VaultPage = lazy(() => import('./pages/Vault.tsx').then((m) => ({ default: m.VaultPage })))
const AgentsPage = lazy(() => import('./pages/Agents.tsx').then((m) => ({ default: m.AgentsPage })))
const SendPage = lazy(() => import('./pages/Send.tsx').then((m) => ({ default: m.SendPage })))
const Build = lazy(() => import('./pages/Build.tsx').then((m) => ({ default: m.Build })))
const Changelog = lazy(() => import('./pages/Changelog.tsx').then((m) => ({ default: m.Changelog })))
const PayPage = lazy(() => import('./pages/Pay.tsx').then((m) => ({ default: m.PayPage })))
const Track = lazy(() => import('./pages/Track.tsx').then((m) => ({ default: m.Track })))
const ApprovalsPage = lazy(() => import('./pages/Approvals.tsx').then((m) => ({ default: m.ApprovalsPage })))
const Docs = lazy(() => import('./pages/Docs.tsx').then((m) => ({ default: m.Docs })))
const TokenPage = lazy(() => import('./pages/Token.tsx').then((m) => ({ default: m.TokenPage })))
const Roadmap = lazy(() => import('./pages/Roadmap.tsx').then((m) => ({ default: m.Roadmap })))
const PublicPayPage = lazy(() => import('./pages/PublicPay.tsx').then((m) => ({ default: m.PublicPayPage })))
const ViewKeyPage = lazy(() => import('./pages/ViewKey.tsx').then((m) => ({ default: m.ViewKeyPage })))
const HandlePage = lazy(() => import('./pages/Handle.tsx').then((m) => ({ default: m.HandlePage })))
const ToolsPage = lazy(() => import('./pages/Tools.tsx').then((m) => ({ default: m.ToolsPage })))
const FixesPage = lazy(() => import('./pages/Features.tsx').then((m) => ({ default: m.FixesPage })))
const SharePage = lazy(() => import('./pages/Features.tsx').then((m) => ({ default: m.SharePage })))
const TokensPage = lazy(() => import('./pages/Features.tsx').then((m) => ({ default: m.TokensPage })))
const WhalesPage = lazy(() => import('./pages/Features.tsx').then((m) => ({ default: m.WhalesPage })))
const InBuildPage = lazy(() => import('./pages/Features.tsx').then((m) => ({ default: m.InBuildPage })))
const TokenAccess = lazy(() => import('./pages/TokenAccess.tsx').then((m) => ({ default: m.TokenAccess })))
const BatchPage = lazy(() => import('./pages/RevealTools.tsx').then((m) => ({ default: m.BatchPage })))
const NotFoundPage = lazy(() => import('./pages/NotFound.tsx').then((m) => ({ default: m.NotFoundPage })))
const ComparePage = lazy(() => import('./pages/RevealTools.tsx').then((m) => ({ default: m.ComparePage })))

const clean = () => {
  if (/^\/app(\/|$)/.test(location.pathname)) history.replaceState(null, '', (location.pathname.replace(/^\/app/, '') || '/reveal') + location.search + location.hash)
  const p = location.pathname.replace(/^\/app(?=\/|$)/, '').replace(/^$/, '/reveal').replace(/\/$/, '') || '/'
  const to = REDIRECTS[p] ?? (p === '/pay' && location.hash.length < 2 ? '/receive' : undefined)
  if (to) history.replaceState(null, '', to + location.search + location.hash)
  return to ?? p
}

function setMeta(sel: string, attr: string, key: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(sel)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = value
}

/** Tool pages: header, panels and notes ease in once as they arrive. Skipped for reduced motion. */
function rvPage(path: string) {
  const m = document.querySelector('main')
  if (m) { m.classList.remove('swap'); void m.offsetWidth; m.classList.add('swap') }
  const root = document.documentElement
  // Home runs its own reveals. Leaving a tool page for Home must not keep the tool-page rule that hides .rv.
  if (path === '/' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { root.classList.remove('rv-on'); return () => {} }
  const t = window.setTimeout(() => {
    const els = [...document.querySelectorAll<HTMLElement>('main .pg-head, main .win, main .acct-stat, main .callout, main .note, main .pinfo, main details')]
    els.forEach((e, i) => { e.style.setProperty('--i', String(Math.min(i, 5))); e.classList.add('rv') })
    root.classList.add('rv-on')
    const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target) } }), { threshold: 0.05 })
    els.forEach((e) => io.observe(e))
  }, 250)
  return () => window.clearTimeout(t)
}

export function App() {
  const [path, setPath] = useState(clean)
  useEffect(() => rvPage(path), [path])
  // The app has drawn: show it (boot.js hid the static copy while the app started).
  useEffect(() => { document.documentElement.classList.remove('js') }, [])
  useEffect(() => {
    const on = () => setPath(clean())
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])
  useEffect(() => {
    const r = routeFor(path)
    const isTok = path.startsWith('/token/')
    const title = isTok ? `${decodeURIComponent(path.slice(7))} price and holders | Veilmere` : r ? `${r.name} | Veilmere` : /^\/@/.test(path) ? `Pay ${path.slice(1)} | Veilmere` : /^\/pay\/0x/i.test(path) ? `Pay ${path.slice(5, 11)}…${path.slice(-4)} | Veilmere` : 'Veilmere: Privacy control for BNB Chain'
    const desc = isTok ? 'Price, top holders and concentration for a listed BNB Chain token.' : r ? r.line : "Wallet privacy tooling for BNB Chain: one-time receiving addresses, approval management and exposure analysis."
    document.title = title
    setMeta('meta[name="description"]', 'name', 'description', desc)
    setMeta('meta[property="og:title"]', 'property', 'og:title', title)
    setMeta('meta[property="og:description"]', 'property', 'og:description', desc)
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!isPage(path)) { link?.remove(); return }
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link) }
    link.href = SITE_ORIGIN + path
    document.head.querySelector('meta[property="og:url"]')?.setAttribute('content', link.href)
  }, [path])
  const hashPay = path === '/pay' && location.hash.length > 1
  const inBuild = ROUTES.find((r) => r.path === path && r.status === 'In build' && r.path !== '/access')
  const page =
    /^\/pay\/[^/]+$/.test(path) ? <PublicPayPage who={decodeURIComponent(path.slice(5))} /> :
    /^\/@[^/]+$/.test(path) ? <HandlePage handle={decodeURIComponent(path.slice(2)).toLowerCase()} /> :
    inBuild ? <InBuildPage path={path} /> :
    path === '/tools' ? <ToolsPage /> :
    path === '/reveal' ? <RevealPage /> :
    path === '/receive' ? <ReceivePage /> :
    path === '/account' ? <AccountPage /> :
    path === '/view' ? <ViewKeyPage /> :
    path === '/send' ? <SendPage /> :
    path === '/portfolio' ? <PortfolioPage /> :
    path === '/vault' ? <VaultPage /> :
    path === '/agents' ? <AgentsPage /> :
    path === '/payroll' ? <PayrollPage /> :
    path === '/contacts' ? <ContactsPage /> :
    path === '/whales' ? <WhalesPage /> :
    path === '/tokens' ? <TokensPage /> :
    path === '/fixes' ? <FixesPage /> :
    path === '/share' ? <SharePage /> :
    path === '/access' ? <TokenAccess /> :
    path === '/api' ? <Build /> :
    path === '/docs' ? <Docs /> :
    path === '/motion' ? <MotionPage /> :
    path === '/compare' ? <ComparePage /> :
    path === '/batch' ? <BatchPage /> :
    path === '/changelog' ? <Changelog /> :
    path === '/pay' ? <PayPage /> :
    path === '/track' ? <Track /> :
    path === '/approvals' ? <ApprovalsPage /> :
    path === '/roadmap' ? <Roadmap /> :
    path.startsWith('/token/') ? <TokenPage symbol={decodeURIComponent(path.slice(7))} /> :
    path === '/' ? <Home /> :
    <NotFoundPage path={path} />
  const fallback = <div className="pageload" aria-busy="true" />
  return (
    <Shell path={path}>
      <Suspense fallback={fallback}>{page}{!hashPay && <PageInfo path={path} />}</Suspense>
    </Shell>
  )
}
