import { setBlockscoutKey, setAlchemyKey, setRpc, type Env } from './config.ts'
import { limit } from './ratelimit.ts'
import { approvalsFor } from './approvals.ts'
import { blockscoutEnabled } from './blockscout.ts'
import { ACCESS, AccessError, login, makeNonce, readSession, type Tier } from './access.ts'
import { VME_CA } from '../src/site.ts'
import { BadInput } from './reveal.ts'
import { NoSnapshot } from './holders.ts'
import { holdersCached, revealCached, stats } from './service.ts'
import { baseTokens } from './tokens.ts'
import { market, latestTransfers } from './market.ts'
import { cached } from './service.ts'
import { handleMcp } from './mcp.ts'
import { claim, claimAllowed, handleOf, handleProblem, HandleError, MemoryKV, normalizeHandle, publicView, resolveHandle, type KV } from './handles.ts'
import { loginMessage, nonceValid } from './access.ts'
import { getAddress, isAddress, verifyMessage } from 'viem'
import { BodyError, isObject, readJson, str } from './http.ts'
import { proxyLogs } from './logproxy.ts'

const fallbackKv = new MemoryKV()
/** A JSON object body with a size cap. Anything else is a 400. */
const body = async (req: Request): Promise<Record<string, unknown>> => {
  const v = await readJson(req)
  if (!isObject(v)) throw new BodyError(400, 'The request body must be a JSON object.')
  return v
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization, mcp-session-id, mcp-protocol-version, accept',
}

export const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-veilmere-api': API_VERSION, 'x-content-type-options': 'nosniff', ...CORS, ...extra },
  })

export const API_VERSION = '1'
const MAX_BODY = 16_384

export const API_PATH = /^\/(health$|ready$|reveal\/0x|holders\/0x|tokens$|stats$|market$|transfers$|batch-reveal$|approvals\/0x|handle\/|mcp$|logs$|access\/(nonce|login|me)$)/i

/** Returns a Response for API paths, or null when the path is not an API path. */
export async function handleApi(req: Request, env: Env = {}): Promise<Response | null> {
  const url = new URL(req.url)
  if (!API_PATH.test(url.pathname)) return null
  // /tokens is both an API path and a page. A browser navigation gets the page.
  if (url.pathname === '/tokens' && req.headers.get('sec-fetch-dest') === 'document') return null
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (url.pathname === '/health') return json({ ok: true, version: API_VERSION })
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return json({ error: 'too_large', message: 'The request body is too large.' }, 413)
  setRpc(env.BSC_RPC_URL, env.BSC_LOGS_RPC_URL)
  setBlockscoutKey(env.BLOCKSCOUT_API_KEY)
  setAlchemyKey(env.ALCHEMY_KEY)

  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local'
  // A wallet scan is hundreds of small log queries, so they have their own allowance.
  if (url.pathname === '/logs') {
    if (req.method !== 'POST') return json({ error: 'bad_request', message: 'Use POST' }, 405)
    const l = limit('logs:' + ip, Date.now(), { perMinute: 700, perDay: 20_000 })
    if (!l.ok) return json({ error: 'rate_limited', message: 'Too many log requests' }, 429, { 'retry-after': String(l.retryAfter) })
    try {
      return json({ result: await proxyLogs(await body(req)) })
    } catch (e) {
      if (e instanceof BadInput) return json({ error: 'bad_request', message: e.message }, 400)
      if (e instanceof BodyError) return json({ error: 'bad_request', message: e.message }, e.status)
      return json({ error: 'upstream', message: e instanceof Error && /range|rate|too many/i.test(e.message) ? e.message : 'The log source did not answer' }, 502)
    }
  }
  // Cheap cached endpoints used by the site itself do not use the quota.
  const free = req.method === 'GET' && /^\/(health|ready|stats|market|transfers|tokens|access\/(nonce|login|me)|handle\/.*)$/.test(url.pathname)
  const vme = env.VME_CA || VME_CA
  const session = await readSession(env.SERVER_SECRET ?? '', (req.headers.get('authorization') ?? '').replace(/^Bearer /i, ''))
  const tier: Tier = vme && session ? session.tier : 'public'
  // Sessions are keyed by address so a holder's quota follows the wallet; everyone else by IP.
  const caps = ACCESS.limits[tier]
  const v = free ? { ok: true, remaining: caps.perMinute, retryAfter: 0 } : limit(session && vme ? 'w:' + session.address : ip, Date.now(), caps)
  const rl = {
    'x-ratelimit-limit': String(caps.perMinute),
    'x-ratelimit-remaining': String(v.remaining),
    'x-veilmere-tier': tier,
  }
  if (!v.ok) return json({ error: 'rate_limited', message: `Limit is ${caps.perMinute} requests per minute and ${caps.perDay} per day for the ${tier} tier.` }, 429, { ...rl, 'retry-after': String(v.retryAfter) })

  try {
    const path = url.pathname
    if (path === '/access/nonce') {
      if (!env.SERVER_SECRET) return json({ error: 'not_ready', message: 'Sign-in is not configured on this server' }, 503, rl)
      return json({ open: !!vme, nonce: await makeNonce(env.SERVER_SECRET) }, 200, rl)
    }
    if (path === '/access/me') return json({ open: !!vme, blockscout: blockscoutEnabled(), tier, address: session?.address ?? null, exp: session?.exp ?? null, limits: ACCESS.limits[tier], earlyAccess: tier === 'public' ? {} : ACCESS.earlyAccess }, 200, rl)
    if (path === '/access/login') {
      if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, rl)
      const b = await body(req)
      try {
        const r = await login({ secret: env.SERVER_SECRET, vmeCa: vme, address: str(b.address, 64), nonce: str(b.nonce, 400), signature: str(b.signature, 400) })
        return json({ ...r, limits: ACCESS.limits[r.tier] }, 200, rl)
      } catch (e) {
        if (e instanceof AccessError) return json({ error: e.status === 401 ? 'unauthorized' : 'bad_request', message: e.message }, e.status, rl)
        throw e
      }
    }
    if (path.startsWith('/handle/')) {
      const kv: KV = env.HANDLES ?? fallbackKv
      let rest: string
      try {
        rest = decodeURIComponent(path.slice(8))
      } catch {
        return json({ error: 'bad_request', message: 'Malformed handle' }, 400, rl)
      }
      if (rest === 'claim') {
        if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, rl)
        if (!claimAllowed(ip)) return json({ error: 'rate_limited', message: 'Too many claims from this connection. Try again in an hour.' }, 429, rl)
        const b = await body(req)
        try {
          const rec = await claim({ secret: env.SERVER_SECRET, kv, handle: str(b.handle, 64), meta: str(b.meta, 300), label: typeof b.label === 'string' ? b.label.slice(0, 80) : undefined, signer: str(b.signer, 64), nonce: str(b.nonce, 400), signature: str(b.signature, 400) })
          return json(publicView(rec), 200, rl)
        } catch (e) {
          if (e instanceof HandleError) return json({ error: e.status === 409 ? 'conflict' : e.status === 401 ? 'unauthorized' : 'bad_request', message: e.message }, e.status, rl)
          throw e
        }
      }
      if (rest === 'mine') {
        // Which handle does this wallet own? Needs a signature, so nobody can map wallets to handles.
        if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, rl)
        const b = await body(req)
        const addrIn = str(b.address, 64), nonceIn = str(b.nonce, 400)
        if (!env.SERVER_SECRET || !isAddress(addrIn) || !(await nonceValid(env.SERVER_SECRET, nonceIn)))
          return json({ error: 'unauthorized', message: 'Request a new nonce and sign again.' }, 401, rl)
        const addr = getAddress(addrIn)
        const ok = await verifyMessage({ address: addr, message: loginMessage(addr, nonceIn), signature: str(b.signature, 400) as `0x${string}` }).catch(() => false)
        if (!ok) return json({ error: 'unauthorized', message: 'Signature does not match this address' }, 401, rl)
        const rec = await handleOf(kv, addr)
        return json({ handle: rec ? publicView(rec) : null }, 200, rl)
      }
      if (rest.startsWith('check/')) {
        const hd = normalizeHandle(rest.slice(6))
        const problem = handleProblem(hd)
        const taken = problem ? false : !!(await resolveHandle(kv, hd))
        return json({ handle: hd, available: !problem && !taken, reason: problem ?? (taken ? 'This handle is taken.' : null) }, 200, rl)
      }
      const rec = await resolveHandle(kv, rest)
      if (!rec) return json({ error: 'not_found', message: 'No such handle' }, 404, rl)
      return json(publicView(rec), 200, rl)
    }
    if (path === '/batch-reveal') {
      const list = [...new Set((url.searchParams.get('a') ?? '').split(',').map((x) => x.trim()).filter(Boolean))]
      const max = caps.batchReveal
      if (list.length === 0) return json({ error: 'bad_request', message: 'Pass addresses as ?a=0x...,0x...' }, 400, rl)
      if (list.length > max) return json({ error: 'bad_request', message: `The ${tier} tier allows ${max} addresses per batch. You sent ${list.length}.` }, 400, rl)
      const rows = await Promise.all(list.map(async (a) => {
        try {
          const r = await revealCached(a, true)
          return { address: r.address, ok: true as const, tokens: r.holdings.length, tokenValueUsd: r.tokenValueUsd, score: r.score.value, type: r.type }
        } catch (e) {
          return { address: a, ok: false as const, error: e instanceof BadInput ? e.message : 'Could not read this address' }
        }
      }))
      return json({ tier, max, rows, coverage: ['Quick mode: holdings, value and score from holdings only. First source and links are not included.'] }, 200, rl)
    }
    if (path === '/mcp') return await handleMcp(req, url.origin, rl, env.HANDLES ?? fallbackKv)
    if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405, rl)
    if (path === '/ready') {
      const checks = { rpc: false, blockscout: blockscoutEnabled(), secret: !!env.SERVER_SECRET }
      try {
        await cached('stats', 15_000, stats)
        checks.rpc = true
      } catch {
        /* reported below */
      }
      return json({ ready: checks.rpc, checks }, checks.rpc ? 200 : 503, rl)
    }
    if (path === '/stats') return json(await cached('stats', 15_000, stats), 200, rl)
    if (path === '/market') return json(await cached('market', 30_000, () => market()), 200, rl)
    if (path === '/transfers') {
      const t = url.searchParams.get('token')
      if (t) {
        const tok = (await baseTokens()).find((x) => x.address.toLowerCase() === t.toLowerCase())
        if (!tok) return json({ error: 'bad_request', message: 'Not a token' }, 400, rl)
        return json(await cached('transfers:' + tok.address, 20_000, () => latestTransfers(40, tok.address)), 200, rl)
      }
      return json(await cached('transfers', 15_000, () => latestTransfers(40)), 200, rl)
    }
    if (path === '/tokens') return json({ tokens: await baseTokens() }, 200, rl)
    const [, kind, arg] = path.split('/')
    if (kind === 'approvals') {
      const extra = [...new Set((url.searchParams.get('spender') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter((s) => /^0x[0-9a-f]{40}$/.test(s)))].sort().slice(0, 8)
      if (!/^0x[0-9a-fA-F]{40}$/.test(arg ?? '')) throw new BadInput('Not a valid address')
      return json(await cached('ap:' + arg.toLowerCase() + ':' + extra.join(','), 30_000, () => approvalsFor(arg, extra)), 200, rl)
    }
    if (kind === 'reveal') return json(await revealCached(arg, url.searchParams.get('mode') === 'fast'), 200, rl)
    if (kind === 'holders') {
      const limitParam = Math.max(1, Math.min(100, Number(url.searchParams.get('limit')) || 25))
      return json(await holdersCached(arg, url.origin, limitParam), 200, rl)
    }
    return json({ error: 'not_found' }, 404, rl)
  } catch (e) {
    if (e instanceof BodyError) return json({ error: e.status === 413 ? 'too_large' : 'bad_request', message: e.message }, e.status, rl)
    if (e instanceof BadInput) return json({ error: 'bad_request', message: e.message }, 400, rl)
    if (e instanceof NoSnapshot) return json({ error: 'not_ready', message: e.message }, 404, rl)
    // Server log only, with any URL (which can carry an RPC key) cut out.
    console.error('[upstream]', url.pathname, String((e as Error)?.message ?? e).replace(/https?:\/\/\S+/g, '[url]').slice(0, 300))
    return json({ error: 'upstream', message: 'Chain data source failed. Try again shortly.' }, 502, rl)
  }
}
