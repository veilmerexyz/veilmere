import { getAddress } from 'viem'
import { CHAIN_ID, TRANSFER_TOPIC, getLogsRpc } from './config.ts'
import { addrFromTopic, balances } from './chain.ts'
import { labelMap } from './labels.ts'
import { blockNumber, hex, rpcBatch, type Log } from './rpc.ts'
import { quotes, baseTokens } from './tokens.ts'
import { parseAddress, BadInput } from './reveal.ts'

export const SNAPSHOT_TOP = 300

export interface Snapshot {
  token: string
  symbol: string
  block: number
  holderCount: number
  top: [string, string][] // lowercase address, raw balance
}

export interface HoldersResult {
  token: { address: string; symbol: string; name: string; price: number | null }
  asOfSnapshotBlock: number
  block: number
  holderCount: number
  holderCountNote: string
  top: { rank: number; address: string; balance: string; valueUsd: number | null; share: number | null; label: string | null }[]
  coverage: string[]
}

/** Sum Transfer deltas for one token over a block range. Splits ranges the RPC refuses. */
export async function scanDeltas(
  token: string,
  from: number,
  to: number,
  opts: { window?: number; maxRequests?: number } = {},
): Promise<{ deltas: Map<string, bigint>; complete: boolean; logs: number }> {
  const window = opts.window ?? 5_000_000
  let budget = opts.maxRequests ?? Infinity
  const deltas = new Map<string, bigint>()
  let logs = 0
  let complete = true
  const queue: [number, number][] = []
  for (let s = from; s <= to; s += window) queue.push([s, Math.min(s + window - 1, to)])
  const apply = (l: Log) => {
    if (l.topics.length < 3) return // not an ERC-20 Transfer
    const f = addrFromTopic(l.topics[1])
    const t = addrFromTopic(l.topics[2])
    const v = BigInt(l.data === '0x' ? 0 : l.data)
    deltas.set(f, (deltas.get(f) ?? 0n) - v)
    deltas.set(t, (deltas.get(t) ?? 0n) + v)
    logs++
  }
  while (queue.length) {
    if (budget <= 0) {
      complete = false
      break
    }
    const part = queue.splice(0, 8)
    budget--
    const res = await rpcBatch(
      part.map(([a, b]) => ({
        method: 'eth_getLogs',
        params: [{ fromBlock: hex(a), toBlock: hex(b), address: token, topics: [TRANSFER_TOPIC] }],
      })),
    )
    res.forEach((r, i) => {
      const [a, b] = part[i]
      if (r.error) {
        if (b - a < 1000) {
          complete = false
          return
        }
        const m = Math.floor((a + b) / 2)
        queue.push([a, m], [m + 1, b])
        return
      }
      for (const l of r.result as Log[]) apply(l)
    })
  }
  return { deltas, complete, logs }
}

export async function loadSnapshot(origin: string, token: string): Promise<Snapshot | null> {
  try {
    const res = await fetch(`${origin}/data/holders/${token.toLowerCase()}.json`, { signal: AbortSignal.timeout(10_000) })
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null
    return (await res.json()) as Snapshot
  } catch {
    return null
  }
}

export async function holders(input: string, origin: string, limit = 25): Promise<HoldersResult> {
  const addr = parseAddress(input)
  if (!addr) throw new BadInput('Not a valid token address')
  const [tokens, q, head] = await Promise.all([baseTokens(), quotes(), blockNumber()])
  const tok = tokens.find((t) => t.address.toLowerCase() === addr.toLowerCase())
  if (!tok) throw new BadInput('Not a listed BNB Chain token. Use GET /tokens for the list.')
  const snap = await loadSnapshot(origin, tok.address)
  // BSC tokens have millions of holders, too many to rebuild from logs: without a snapshot, ask an indexer.
  if (!snap) return indexed(origin, tok, tokens, q.get(tok.address.toLowerCase())?.price ?? null, head, limit)

  const coverage: string[] = []
  const cand = new Set(snap.top.map(([a]) => a))
  const empty = { deltas: new Map<string, bigint>(), complete: false, logs: 0 }
  const topUp = await Promise.race([
    scanDeltas(tok.address, snap.block + 1, head, { maxRequests: 6 }).catch(() => empty),
    new Promise<typeof empty>((ok) => setTimeout(() => ok(empty), 10_000)),
  ])
  for (const a of topUp.deltas.keys()) cand.add(a)
  cand.delete('0x0000000000000000000000000000000000000000')
  if (!topUp.complete) coverage.push('Activity after the snapshot block was only partly scanned. Rankings can lag.')
  if (cand.size > 600) coverage.push(`Candidate set trimmed from ${cand.size} to the most recent 600 addresses.`)
  const list = [...cand].slice(-Math.max(600, SNAPSHOT_TOP))
  const bals = await Promise.race([
    balances(list.map((o) => ({ token: tok.address, owner: o }))),
    new Promise<never>((_, no) => setTimeout(() => no(new Error('rpc busy')), 25_000)),
  ])
  const price = q.get(tok.address.toLowerCase())?.price ?? null
  const labels = labelMap(tokens)
  const rows = list
    .map((a, i) => ({ a, b: bals[i] ?? 0n }))
    .filter((r) => r.b > 0n)
    .sort((x, y) => (y.b > x.b ? 1 : y.b < x.b ? -1 : 0))
    .slice(0, Math.min(limit, 100))
  const supply = snap.top.reduce((s, [, b]) => s + BigInt(b), 0n)
  const num = (v: bigint) => Number(v) / 10 ** tok.decimals
  return {
    token: { address: tok.address, symbol: tok.symbol, name: tok.name, price },
    asOfSnapshotBlock: snap.block,
    block: head,
    holderCount: snap.holderCount,
    holderCountNote: 'Holder count is as of the snapshot block.',
    top: rows.map((r, i) => ({
      rank: i + 1,
      address: getAddress(r.a),
      balance: num(r.b).toString(),
      valueUsd: price === null ? null : num(r.b) * price,
      share: supply > 0n ? Number((r.b * 10000n) / supply) / 100 : null,
      label: labels.get(r.a)?.name ?? null,
    })),
    coverage: [
      'Share is relative to the top 300 balances at the snapshot block, not total supply.',
      ...coverage,
    ],
  }
}

export class NoSnapshot extends Error {}

interface Indexed {
  block?: number
  holder_count?: string
  holders?: { address: string; balance: string; percent: string; tag?: string }[]
}
interface GoPlus {
  result?: Record<string, Indexed>
}

/** Holder count and the ten largest balances from the GoPlus token API, which needs no key. */
async function indexed(origin: string, tok: { address: string; symbol: string; name: string }, tokens: Awaited<ReturnType<typeof baseTokens>>, price: number | null, head: number, limit: number): Promise<HoldersResult> {
  const res = await fetch(`https://api.gopluslabs.io/api/v1/token_security/${CHAIN_ID}?contract_addresses=${tok.address}`, { signal: AbortSignal.timeout(10_000) }).catch(() => null)
  let d: Indexed | undefined = res?.ok ? Object.values(((await res.json().catch(() => ({}))) as GoPlus).result ?? {})[0] : undefined
  if (!d?.holders?.length) {
    // GoPlus refuses some server addresses: fall back to the copy saved with the site.
    const saved = await fetch(`${origin}/data/top/${tok.address.toLowerCase()}.json`, { signal: AbortSignal.timeout(10_000) }).catch(() => null)
    if (saved?.ok && (saved.headers.get('content-type') ?? '').includes('json')) d = (await saved.json()) as Indexed
  }
  if (!d?.holders?.length) throw new NoSnapshot(`Holders of ${tok.symbol} could not be read right now`)
  const labels = labelMap(tokens)
  return {
    token: { address: tok.address, symbol: tok.symbol, name: tok.name, price },
    asOfSnapshotBlock: d.block ?? head,
    block: head,
    holderCount: Number(d.holder_count),
    holderCountNote: 'Holder count as reported by GoPlus.',
    top: d.holders.slice(0, Math.min(limit, 100)).map((h, i) => ({
      rank: i + 1,
      address: getAddress(h.address),
      balance: h.balance,
      valueUsd: price === null ? null : Number(h.balance) * price,
      share: Math.round(Number(h.percent) * 10000) / 100,
      label: labels.get(h.address.toLowerCase())?.name ?? (h.tag || null),
    })),
    coverage: ['Holder count and the ten largest balances come from the GoPlus token API. Share is of total supply.'],
  }
}

let counted: { at: number; map: Record<string, number> } | null = null
/** Holder count per listed token, from the log endpoint's indexer (NodeReal). Empty when it has no such method. */
export async function holderCounts(addresses: string[]): Promise<Record<string, number>> {
  if (counted && Date.now() - counted.at < 600_000) return counted.map
  const map: Record<string, number> = {}
  try {
    const res = await fetch(getLogsRpc(), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(addresses.map((a, id) => ({ jsonrpc: '2.0', id, method: 'nr_getTokenHolderCount', params: [a] }))),
      signal: AbortSignal.timeout(8_000),
    })
    for (const r of (await res.json()) as { id: number; result?: { result?: string } }[]) {
      if (r.result?.result) map[addresses[r.id].toLowerCase()] = Number(r.result.result)
    }
  } catch {
    /* counts stay unknown */
  }
  if (Object.keys(map).length) counted = { at: Date.now(), map }
  return map
}
