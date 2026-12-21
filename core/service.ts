import { blockNumber } from './rpc.ts'
import { quotes, stockTokens } from './tokens.ts'
import { holders } from './holders.ts'
import { reveal } from './reveal.ts'

const cache = new Map<string, { at: number; value: unknown }>()
export async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T
  const value = await fn()
  if (cache.size > 500) cache.clear()
  cache.set(key, { at: Date.now(), value })
  return value
}

export const revealCached = (a: string, fast = false) =>
  fast ? cached(`rf:${a.toLowerCase()}`, 60_000, () => reveal(a, { fast: true })) : cached(`r:${a.toLowerCase()}`, 120_000, () => reveal(a, { budgetMs: 60_000 }))
export const holdersCached = (t: string, origin: string, limit: number) =>
  cached(`h:${t.toLowerCase()}:${limit}`, 120_000, () => holders(t, origin, limit))

let lastStats: Awaited<ReturnType<typeof statsLive>> | null = null
export async function stats() {
  try {
    lastStats = await statsLive()
  } catch (e) {
    if (!lastStats) throw e
  }
  return lastStats
}

async function statsLive() {
  const [head, q, tokens] = await Promise.all([blockNumber(), quotes(), stockTokens()])
  let vol = 0
  for (const v of q.values()) vol += v.mintBurnUsd24h
  const blk = await fetchBlockTime(head)
  return {
    block: head,
    blockTime: blk,
    stockTokens: tokens.length,
    mintBurnUsd24h: vol,
  }
}

async function fetchBlockTime(head: number) {
  const { rpc, hex } = await import('./rpc.ts')
  const b = await rpc<{ timestamp: string }>('eth_getBlockByNumber', [hex(head), false])
  return parseInt(b.timestamp, 16)
}
