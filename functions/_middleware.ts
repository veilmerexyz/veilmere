import { handleApi } from '../core/handler.ts'
import type { Env } from '../core/config.ts'
import { routeFor, isPage, SITE_ORIGIN } from '../src/routes.ts'
import { handleProblem, resolveHandle, MemoryKV, type KV } from '../core/handles.ts'

const fallback = new MemoryKV()
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// Tells search engines which address is the real one for this page.
const canonical = (html: string, path: string) =>
  html.replace('</head>', `<link rel="canonical" href="${esc(SITE_ORIGIN + path)}" /><meta property="og:url" content="${esc(SITE_ORIGIN + path)}" /></head>`)

// Cloudflare Pages Functions entry. API paths are answered here, everything else is the static site.
// /@handle pages get their own title and description so a link in a bio previews properly. No address is ever included.
export const onRequest = async (ctx: { request: Request; env: Env; next: () => Promise<Response> }) => {
  const api = await handleApi(ctx.request, ctx.env)
  if (api) return api
  // A file that is not there yet (mid-deploy) must be a plain 404. The HTML fallback would be cached for a year under the script's name.
  if (new URL(ctx.request.url).pathname.startsWith('/assets/')) {
    const file = await ctx.next()
    return (file.headers.get('content-type') ?? '').includes('text/html') ? new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } }) : file
  }
  const pathname = new URL(ctx.request.url).pathname.replace(/^\/app(?=\/|$)/, '').replace(/\/$/, '') || '/'
  const known = routeFor(pathname)
  if (known) {
    const res0 = await ctx.next()
    if (!(res0.headers.get('content-type') ?? '').includes('text/html')) return res0
    const t = `${known.name} | Veilmere`
    const html0 = (await res0.text())
      .replace(/<title>.*?<\/title>/, `<title>${esc(t)}</title>`)
      .replace(/(<meta name="description" content=")[^"]*"/, `$1${esc(known.line)}"`)
      .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${esc(t)}"`)
      .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${esc(known.line)}"`)
    // The docs page links the Glama listing once the app has drawn. Readers that run no script get the same link.
    const page = pathname === '/docs'
      ? html0.replace('<div id="root">', '<noscript><p><a href="https://glama.ai/mcp/connectors/io.github.veilmerexyz/veilmere">Veilmere on Glama</a></p></noscript><div id="root">')
      : html0
    return new Response(canonical(page, pathname), { status: 200, headers: res0.headers })
  }
  if (/^\/pay\/0x[0-9a-f]{40}$/i.test(pathname)) {
    // A wallet's pay page. The preview names no address: the page itself reads the registry in the browser.
    const r = await ctx.next()
    if (!(r.headers.get('content-type') ?? '').includes('text/html')) return r
    const t = 'Pay privately on BNB Chain'
    const d = 'This wallet takes payments on one-time addresses. Your payment goes to a new address made for it, not to the wallet itself.'
    const h = (await r.text())
      .replace(/<title>.*?<\/title>/, `<title>${esc(t)} | Veilmere</title>`)
      .replace(/(<meta name="description" content=")[^"]*"/, `$1${esc(d)}"`)
      .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${esc(t)}"`)
      .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${esc(d)}"`)
    return new Response(h, { status: 200, headers: r.headers })
  }
  const m = pathname.match(/^\/@([a-z0-9_-]{3,24})$/i)
  const res = await ctx.next()
  const isHtml = res.status === 200 && (res.headers.get('content-type') ?? '').includes('text/html')
  // The app shell answers every path. A path with no page still shows "not found", and now says so to crawlers.
  if (isHtml && !isPage(pathname)) {
    const lost = (await res.text()).replace('</head>', '<meta name="robots" content="noindex" /></head>')
    return new Response(lost, { status: 404, headers: res.headers })
  }
  if (isHtml && pathname === '/') return new Response(canonical(await res.text(), '/'), { status: 200, headers: res.headers })
  if (!m || handleProblem(m[1].toLowerCase()) || !(res.headers.get('content-type') ?? '').includes('text/html')) return res
  const kv: KV = ctx.env.HANDLES ?? fallback
  const rec = await resolveHandle(kv, m[1]).catch(() => null)
  if (!rec) return res
  const title = `Pay @${rec.handle} privately`
  const desc = 'Send a payment to a new one-time address on BNB Chain. Nothing on chain ties it to the recipient\'s main wallet. Independent, not affiliated with BNB Chain or Binance.'
  const html = (await res.text())
    .replace(/<title>.*?<\/title>/, `<title>${esc(title)} | Veilmere</title>`)
    .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${esc(title)}"`)
    .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${esc(desc)}"`)
  return new Response(html, { status: 200, headers: res.headers })
}
