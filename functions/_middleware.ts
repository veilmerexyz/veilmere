import { handleApi } from '../core/handler.ts'
import type { Env } from '../core/config.ts'
import { routeFor } from '../src/routes.ts'
import { handleProblem, resolveHandle, MemoryKV, type KV } from '../core/handles.ts'

const fallback = new MemoryKV()
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// Cloudflare Pages Functions entry. API paths are answered here, everything else is the static site.
// /@handle pages get their own title and description so a link in a bio previews properly. No address is ever included.
export const onRequest = async (ctx: { request: Request; env: Env; next: () => Promise<Response> }) => {
  const api = await handleApi(ctx.request, ctx.env)
  if (api) return api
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
    return new Response(html0, { status: 200, headers: res0.headers })
  }
  if (/^\/pay\/0x[0-9a-f]{40}$/i.test(pathname)) {
    // A wallet's pay page. The preview names no address: the page itself reads the registry in the browser.
    const r = await ctx.next()
    if (!(r.headers.get('content-type') ?? '').includes('text/html')) return r
    const t = 'Pay privately on Robinhood Chain'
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
  if (!m || handleProblem(m[1].toLowerCase()) || !(res.headers.get('content-type') ?? '').includes('text/html')) return res
  const kv: KV = ctx.env.HANDLES ?? fallback
  const rec = await resolveHandle(kv, m[1]).catch(() => null)
  if (!rec) return res
  const title = `Pay @${rec.handle} privately`
  const desc = 'Send a payment to a new one-time address on Robinhood Chain. Nothing on chain ties it to the recipient\'s main wallet. Independent, not affiliated with Robinhood.'
  const html = (await res.text())
    .replace(/<title>.*?<\/title>/, `<title>${esc(title)} | Veilmere</title>`)
    .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${esc(title)}"`)
    .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${esc(desc)}"`)
  return new Response(html, { status: 200, headers: res.headers })
}
