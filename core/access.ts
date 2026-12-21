// Holder access: sign a message with your wallet, the server reads your MERE balance and sets a tier.
// No deposit, no staking, no funds held. Sessions are HMAC-signed tokens, nothing is stored.
import { getAddress, isAddress, verifyMessage } from 'viem'
import { balances } from './chain.ts'
import { rpc } from './rpc.ts'

export type Tier = 'public' | 'holder' | 'core'

export interface TierLimits {
  perMinute: number
  perDay: number
  batchReveal: number
  watch: number
  mcpPerMinute: number
  whaleMinUsd: number
  whaleHistory: number // hours
  fullExport: boolean
}

/** All numbers in one place. Thresholds are percent of total supply. */
export const ACCESS = {
  thresholds: { holder: 0.05, core: 0.5 },
  earlyAccess: { shield_mainnet: false, prove: false } as Record<string, boolean>,
  limits: {
    public: { perMinute: 20, perDay: 500, batchReveal: 20, watch: 5, mcpPerMinute: 20, whaleMinUsd: 50_000, whaleHistory: 24, fullExport: false },
    holder: { perMinute: 200, perDay: 5000, batchReveal: 200, watch: 25, mcpPerMinute: 200, whaleMinUsd: 10_000, whaleHistory: 72, fullExport: true },
    core: { perMinute: 600, perDay: 20000, batchReveal: 200, watch: 100, mcpPerMinute: 600, whaleMinUsd: 5_000, whaleHistory: 168, fullExport: true },
  } as Record<Tier, TierLimits>,
}

export interface AccessConfig {
  mereCa: string
  thresholds: { holder: number; core: number }
}

/** Tier from a raw balance and the raw total supply. Exactly on a threshold counts as reaching it. */
export function tierFor(balance: bigint, supply: bigint, th = ACCESS.thresholds): Tier {
  if (supply <= 0n || balance <= 0n) return 'public'
  // share in basis points of a percent: balance/supply*100 >= th  <=>  balance*100*1e6 >= th*1e6*supply
  const scaled = (t: number) => BigInt(Math.round(t * 1_000_000)) * supply
  const lhs = balance * 100_000_000n
  if (lhs >= scaled(th.core)) return 'core'
  if (lhs >= scaled(th.holder)) return 'holder'
  return 'public'
}

// ---- signed values ---------------------------------------------------------------------

const enc = new TextEncoder()
const b64u = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

async function hmac(secret: string, data: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64u(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data))))
}
const same = (a: string, b: string) => {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

const NONCE_TTL = 5 * 60_000
export const SESSION_TTL = 60 * 60_000

export async function makeNonce(secret: string, now = Date.now()): Promise<string> {
  const ts = String(now)
  return `${ts}.${await hmac(secret, 'n:' + ts)}`
}
export async function nonceValid(secret: string, nonce: string, now = Date.now()): Promise<boolean> {
  const [ts, mac] = nonce.split('.')
  if (!ts || !mac || !/^\d+$/.test(ts)) return false
  const age = now - Number(ts)
  if (age < 0 || age > NONCE_TTL) return false
  return same(mac, await hmac(secret, 'n:' + ts))
}

export const loginMessage = (address: string, nonce: string) =>
  `Veilmere sign-in\nThis proves you control ${address}. It costs no gas and moves no funds.\nNonce: ${nonce}`

export interface Session {
  address: string
  tier: Tier
  exp: number
}
export async function makeSession(secret: string, s: Omit<Session, 'exp'>, now = Date.now()): Promise<string> {
  const body = b64u(enc.encode(JSON.stringify({ ...s, exp: now + SESSION_TTL })))
  return `${body}.${await hmac(secret, 's:' + body)}`
}
export async function readSession(secret: string, token: string | null | undefined, now = Date.now()): Promise<Session | null> {
  if (!token) return null
  const [body, mac] = token.split('.')
  if (!body || !mac || !same(mac, await hmac(secret, 's:' + body))) return null
  try {
    const s = JSON.parse(new TextDecoder().decode(unb64u(body))) as Session
    return s.exp > now ? s : null
  } catch {
    return null
  }
}

// ---- login -----------------------------------------------------------------------------

export class AccessError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export interface Reader {
  /** raw MERE balance of owner and raw total supply */
  read: (mere: string, owner: string) => Promise<{ balance: bigint; supply: bigint }>
}
export const chainReader: Reader = {
  async read(mere, owner) {
    const [bal] = await balances([{ token: mere, owner }])
    const supply = BigInt(await rpc<string>('eth_call', [{ to: mere, data: '0x18160ddd' }, 'latest']))
    if (bal === null) throw new AccessError('Could not read the MERE balance. Try again.', 502)
    return { balance: bal, supply }
  },
}

export async function login(p: {
  secret?: string
  mereCa?: string
  address: string
  nonce: string
  signature: string
  reader?: Reader
  now?: number
}): Promise<{ token: string; address: string; tier: Tier; balance: string; supply: string; sharePct: number }> {
  if (!p.secret) throw new AccessError('Sign-in is not configured on this server', 503)
  if (!p.mereCa || !isAddress(p.mereCa)) throw new AccessError('Holder access opens when MERE is live', 503)
  if (!isAddress(p.address)) throw new AccessError('Bad address')
  const now = p.now ?? Date.now()
  if (!(await nonceValid(p.secret, p.nonce, now))) throw new AccessError('Nonce expired. Request a new one.', 401)
  const address = getAddress(p.address)
  let ok = false
  try {
    ok = await verifyMessage({ address, message: loginMessage(address, p.nonce), signature: p.signature as `0x${string}` })
  } catch {
    ok = false
  }
  if (!ok) throw new AccessError('Signature does not match this address', 401)
  const { balance, supply } = await (p.reader ?? chainReader).read(p.mereCa, address)
  const tier = tierFor(balance, supply)
  return {
    token: await makeSession(p.secret, { address, tier }, now),
    address,
    tier,
    balance: balance.toString(),
    supply: supply.toString(),
    sharePct: supply > 0n ? Number((balance * 10_000_000n) / supply) / 100_000 : 0,
  }
}
