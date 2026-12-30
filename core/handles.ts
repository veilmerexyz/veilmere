// Public handles: a name that points to a PUBLIC meta-address. The server stores no keys and no funds.
// A claim is a wallet signature (EIP-191, no gas) over the exact handle, meta-address and a server nonce.
import { getAddress, isAddress, verifyMessage } from 'viem'
import { nonceValid } from './access.ts'
import { parseMeta } from './stealth.ts'

/** Minimal key-value interface. Cloudflare KV satisfies it as is; dev uses a JSON file. */
export interface KV {
  get(key: string): Promise<string | null>
  put(key: string, value: string): Promise<void>
}

export class MemoryKV implements KV {
  private m = new Map<string, string>()
  async get(k: string) {
    return this.m.get(k) ?? null
  }
  async put(k: string, v: string) {
    this.m.set(k, v)
  }
}

export interface HandleRecord {
  handle: string
  meta: string
  label: string | null
  signer: string
  claimedAt: number
  updatedAt: number
}

export class HandleError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export const HANDLE_RE = /^[a-z0-9_-]{3,24}$/
const RESERVED = new Set([
  'veilmere', 'admin', 'administrator', 'support', 'help', 'root', 'system', 'official', 'team', 'staff', 'security', 'mod',
  'base', 'basechain', 'bnb', 'bnbchain', 'binance', 'bsc', 'flap', 'coinbase', 'mere', 'vme', 'pons', 'api', 'docs', 'mcp', 'me', 'pay', 'shield', 'reveal', 'track',
  'approvals', 'compare', 'batch', 'token', 'build', 'roadmap', 'changelog', 'dossier', 'link', 'null', 'undefined', 'www',
])

export const normalizeHandle = (h: string) => h.trim().replace(/^[@＠]/, '').toLowerCase()

/** Returns an error message, or null when the handle is allowed to be claimed. */
export function handleProblem(h: string): string | null {
  if (!HANDLE_RE.test(h)) return 'Use 3 to 24 characters: a to z, 0 to 9, underscore or hyphen.'
  if (/^[-_]|[-_]$/.test(h)) return 'A handle cannot start or end with a hyphen or underscore.'
  if (RESERVED.has(h) || /veilmere|coinbase/.test(h)) return 'This handle is reserved.'
  return null
}

export const cleanLabel = (l: string | undefined | null) => {
  const t = [...(l ?? '')].filter((ch) => ch.charCodeAt(0) > 31 && ch.charCodeAt(0) !== 127 && ch !== '<' && ch !== '>').join('').trim().slice(0, 40)
  return t || null
}

/** The exact text the wallet signs. The server rebuilds it, so any changed field breaks the signature. */
export const claimMessage = (p: { handle: string; meta: string; label: string | null; signer: string; nonce: string }) =>
  `Veilmere handle\nSet @${p.handle} to this meta-address. It costs no gas and moves no funds.\nSigner: ${p.signer}\nMeta: ${p.meta}\nLabel: ${p.label ?? ''}\nNonce: ${p.nonce}`

const hkey = (h: string) => `h:${h}`
const skey = (a: string) => `s:${a.toLowerCase()}`

export async function resolveHandle(kv: KV, handle: string): Promise<HandleRecord | null> {
  const raw = await kv.get(hkey(normalizeHandle(handle)))
  return raw ? (JSON.parse(raw) as HandleRecord) : null
}
export async function handleOf(kv: KV, signer: string): Promise<HandleRecord | null> {
  const h = await kv.get(skey(signer))
  return h ? resolveHandle(kv, h) : null
}

export interface ClaimInput {
  secret?: string
  kv: KV
  handle: string
  meta: string
  label?: string
  signer: string
  nonce: string
  signature: string
  now?: number
}

/**
 * Claim a free handle, or update the meta-address and label of one the same signer already owns.
 * One handle per signer. A handle can only be changed by the wallet that claimed it.
 */
export async function claim(p: ClaimInput): Promise<HandleRecord> {
  if (!p.secret) throw new HandleError('Handles are not configured on this server', 503)
  const handle = normalizeHandle(p.handle)
  const problem = handleProblem(handle)
  if (problem) throw new HandleError(problem)
  if (!isAddress(p.signer)) throw new HandleError('Bad signer address')
  try {
    parseMeta(p.meta)
  } catch {
    throw new HandleError('That is not a valid meta-address')
  }
  const now = p.now ?? Date.now()
  if (!(await nonceValid(p.secret, p.nonce, now))) throw new HandleError('Nonce expired. Request a new one.', 401)
  const signer = getAddress(p.signer)
  const label = cleanLabel(p.label)
  let ok = false
  try {
    ok = await verifyMessage({ address: signer, message: claimMessage({ handle, meta: p.meta, label, signer, nonce: p.nonce }), signature: p.signature as `0x${string}` })
  } catch {
    ok = false
  }
  if (!ok) throw new HandleError('Signature does not match this wallet and these values', 401)

  const existing = await resolveHandle(p.kv, handle)
  if (existing && existing.signer.toLowerCase() !== signer.toLowerCase()) throw new HandleError('This handle is taken', 409)
  const owned = await handleOf(p.kv, signer)
  if (owned && owned.handle !== handle) throw new HandleError(`This wallet already owns @${owned.handle}`, 409)

  const rec: HandleRecord = { handle, meta: p.meta, label, signer, claimedAt: existing?.claimedAt ?? now, updatedAt: now }
  await p.kv.put(hkey(handle), JSON.stringify(rec))
  await p.kv.put(skey(signer), handle)
  return rec
}

/** Public view: never includes the signer address. */
export const publicView = (r: HandleRecord) => ({ handle: r.handle, meta: r.meta, label: r.label, claimedAt: r.claimedAt })

/** Claims per IP per hour. In memory per instance, which is enough to slow scripted squatting. */
const claims = new Map<string, number[]>()
export function claimAllowed(ip: string, now = Date.now(), max = 6): boolean {
  const list = (claims.get(ip) ?? []).filter((t) => now - t < 3_600_000)
  if (list.length >= max) {
    claims.set(ip, list)
    return false
  }
  list.push(now)
  claims.set(ip, list)
  return true
}
