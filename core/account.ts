// Stealth account: one identity, many one-time addresses. Scans the announcer in resumable steps, adds up balances,
// and sweeps every funded address. Pure functions over the same helpers as shield.ts, so tests and the browser share them.
import type { Chain, PublicClient, Transport } from 'viem'
import { recoverStealth, type StealthKeys } from './stealth.ts'
import { NeedGas, scanAnnouncements, stealthBalances, sweep, type Found, type Holding } from './shield.ts'

export type Logs = Parameters<typeof scanAnnouncements>[0]['logs']

export interface ScanProgress {
  done: bigint // blocks covered so far
  total: bigint
  cursor: bigint // next block to scan
  found: Found[]
  retries: number
}

const RANGE_ERR = /range|exceed|too large|10000|query returned|limit.*block/i
const RATE_ERR = /429|rate|too many requests|timeout|timed out|fetch failed/i
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
export const foundKey = (f: Found) => `${f.tx}:${f.stealthAddress}`

/**
 * Scan [from, head] in chunks. A rate-limit error (429) is retried with backoff. A range error halves the chunk.
 * `onProgress` fires after every chunk, so a caller can store `cursor` and resume there after a reload.
 */
export async function scanAccount(p: {
  logs: Logs
  from: bigint
  head: bigint
  viewPrivateKey: string
  spendPublicKey: string
  known?: Found[]
  chunk?: bigint
  maxRetries?: number
  sleep?: (ms: number) => Promise<void>
  onProgress?: (s: ScanProgress) => void
  signal?: { aborted: boolean }
}): Promise<ScanProgress> {
  const sleep = p.sleep ?? wait
  const maxRetries = p.maxRetries ?? 6
  const found = new Map((p.known ?? []).map((f) => [foundKey(f), f]))
  let chunk = p.chunk ?? 2_000_000n
  let cursor = p.from
  let retries = 0
  const total = p.head >= p.from ? p.head - p.from + 1n : 0n
  const state = (): ScanProgress => ({ done: cursor - p.from, total, cursor, found: [...found.values()].sort((a, b) => a.block - b.block), retries })
  let attempt = 0
  while (cursor <= p.head && !p.signal?.aborted) {
    const to = cursor + chunk - 1n > p.head ? p.head : cursor + chunk - 1n
    try {
      const list = await scanAnnouncements({ logs: p.logs, fromBlock: cursor, toBlock: to, viewPrivateKey: p.viewPrivateKey, spendPublicKey: p.spendPublicKey, chunk: to - cursor + 1n })
      for (const f of list) found.set(foundKey(f), f)
      cursor = to + 1n
      attempt = 0
      p.onProgress?.(state())
    } catch (e) {
      const msg = (e as Error).message ?? ''
      if (!RATE_ERR.test(msg) && RANGE_ERR.test(msg) && chunk > 10_000n) {
        chunk = chunk / 2n
        continue
      }
      if (++attempt > maxRetries) throw e
      retries++
      await sleep(Math.min(8000, 400 * 2 ** attempt))
    }
  }
  return state()
}

export interface Owned {
  found: Found
  holdings: Holding[]
}
export interface Total {
  token: string | null
  symbol: string
  decimals: number
  balance: bigint
  addresses: number
}

/** Current balance of every one-time address in the list. A failed read keeps the row with `error`. */
export async function readAccount(client: PublicClient, found: Found[], opts: { concurrency?: number } = {}): Promise<(Owned & { error?: string })[]> {
  const out: (Owned & { error?: string })[] = new Array(found.length)
  let i = 0
  const worker = async () => {
    for (; i < found.length; ) {
      const k = i++
      try {
        out[k] = { found: found[k], holdings: await stealthBalances(client, found[k].stealthAddress, [found[k].token]) }
      } catch (e) {
        out[k] = { found: found[k], holdings: [], error: (e as Error).message.slice(0, 120) }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(opts.concurrency ?? 3, Math.max(1, found.length)) }, worker))
  return out
}

/** One balance per asset across all one-time addresses. Empty balances are dropped. */
export function totals(rows: Owned[]): Total[] {
  const m = new Map<string, Total>()
  for (const r of rows) {
    const seen = new Set<string>()
    for (const h of r.holdings) {
      if (h.balance === 0n) continue
      const k = (h.token ?? 'eth').toLowerCase()
      const t = m.get(k) ?? { token: h.token, symbol: h.symbol, decimals: h.decimals, balance: 0n, addresses: 0 }
      t.balance += h.balance
      if (!seen.has(k)) t.addresses++
      seen.add(k)
      m.set(k, t)
    }
  }
  return [...m.values()].sort((a, b) => (a.token === null ? -1 : b.token === null ? 1 : a.symbol.localeCompare(b.symbol)))
}

export interface SweepOutcome {
  address: string
  token: string | null
  hash?: string
  needGas?: bigint
  error?: string
}

/** Sweep each funded asset of each address to `to`. A one-time address with no gas is reported, never funded from here. */
export async function sweepAll(p: {
  client: PublicClient
  transport: Transport
  chain: Chain
  keys: StealthKeys
  rows: Owned[]
  to: string
  onStep?: (o: SweepOutcome) => void
}): Promise<SweepOutcome[]> {
  const out: SweepOutcome[] = []
  for (const r of p.rows) {
    const rec = recoverStealth(r.found.ephemeralPublicKey, p.keys.viewPrivateKey, p.keys.spendPrivateKey)
    // tokens first: the ETH sweep takes the gas balance with it
    const funded = r.holdings.filter((h) => h.balance > 0n).sort((a, b) => (a.token === null ? 1 : 0) - (b.token === null ? 1 : 0))
    for (const h of funded) {
      let o: SweepOutcome = { address: r.found.stealthAddress, token: h.token }
      try {
        o = { ...o, hash: await sweep({ publicClient: p.client, transport: p.transport, chain: p.chain, stealthPrivateKey: rec.stealthPrivateKey, to: p.to, token: h.token }) }
      } catch (e) {
        o = e instanceof NeedGas ? { ...o, needGas: e.need } : { ...o, error: (e as Error).message.slice(0, 160) }
      }
      out.push(o)
      p.onStep?.(o)
    }
  }
  return out
}
