import { TRANSFER_TOPIC } from './config.ts'
import { addrFromTopic } from './chain.ts'
import { blockNumber, hex, rpc, rpcBatch, type Log } from './rpc.ts'
import { quotes, stockTokens } from './tokens.ts'
import { getAddress } from 'viem'

export interface MarketRow {
  symbol: string
  name: string
  address: string
  price: number | null
  low: number | null
  high: number | null
  mintBurnUsd24h: number
  holders: number | null
}

/** Token table: registry + Robinhood prices + holder counts from snapshots (when built). */
export async function market(origin: string): Promise<{ rows: MarketRow[]; holdersBlock: number | null }> {
  const [tokens, q] = await Promise.all([stockTokens(), quotes()])
  let holders: Record<string, number> = {}
  let holdersBlock: number | null = null
  try {
    const res = await fetch(`${origin}/data/holders/index.json`, { signal: AbortSignal.timeout(10_000) })
    if (res.ok && (res.headers.get('content-type') ?? '').includes('json')) {
      const j = (await res.json()) as { block: number; holders: Record<string, number> }
      holders = j.holders
      holdersBlock = j.block
    }
  } catch {
    /* index not built */
  }
  return {
    holdersBlock,
    rows: tokens.map((t) => {
      const k = q.get(t.address.toLowerCase())
      return {
        symbol: t.symbol,
        name: t.name,
        address: t.address,
        price: k?.price ?? null,
        low: k?.low || null,
        high: k?.high || null,
        mintBurnUsd24h: k?.mintBurnUsd24h ?? 0,
        holders: holders[t.address.toLowerCase()] ?? null,
      }
    }),
  }
}

export interface TransferRow {
  time: number
  block: number
  symbol: string
  token: string
  amount: string
  from: string
  to: string
  kind: 'transfer' | 'mint' | 'burn'
  tx: string
}

/** Latest stock token transfers straight from chain logs. */
export async function latestTransfers(count = 40, only?: string): Promise<{ block: number; transfers: TransferRow[] }> {
  const [tokens, tip] = await Promise.all([stockTokens(), blockNumber()])
  let head = tip
  const sym = new Map(tokens.map((t) => [t.address.toLowerCase(), t.symbol]))
  const addrs = only ? [only] : tokens.map((t) => t.address)
  let span = only ? 20_000 : 3000
  let logs: Log[] = []
  for (let i = 0; i < 4; i++) {
    const [r] = await rpcBatch([
      { method: 'eth_getLogs', params: [{ fromBlock: hex(head - span), toBlock: hex(head), address: addrs, topics: [TRANSFER_TOPIC] }] },
    ])
    if (!r.error) {
      logs = r.result as Log[]
      if (logs.length >= count) break
      span *= 3
      if (span > (only ? 3_000_000 : 90_000)) break
      continue
    }
    // The logs RPC can trail the head the main RPC reports by a few blocks: step back and ask again.
    if (/beyond current head|block range extends/i.test(r.error.message)) { head -= 30 * (i + 1); i--; if (tip - head > 600) throw new Error(r.error.message); continue }
    if (/limit|exceeds/i.test(r.error.message)) span = Math.floor(span / 3)
    else throw new Error(r.error.message)
  }
  logs = logs.filter((l) => l.topics.length === 3).slice(-count).reverse()
  const blocks = [...new Set(logs.map((l) => l.blockNumber))]
  const times = new Map<string, number>()
  const res = await rpcBatch(blocks.map((b) => ({ method: 'eth_getBlockByNumber', params: [b, false] })))
  res.forEach((r, i) => {
    if (r?.result) times.set(blocks[i], parseInt((r.result as { timestamp: string }).timestamp, 16))
  })
  void rpc
  const zero = /^0x0+$/
  return {
    block: head,
    transfers: logs.map((l) => {
      const from = addrFromTopic(l.topics[1])
      const to = addrFromTopic(l.topics[2])
      const amt = BigInt(l.data)
      const whole = amt / 10n ** 18n
      const frac = (amt % 10n ** 18n).toString().padStart(18, '0').slice(0, 4).replace(/0+$/, '')
      return {
        time: times.get(l.blockNumber) ?? 0,
        block: parseInt(l.blockNumber, 16),
        symbol: sym.get(l.address.toLowerCase()) ?? '?',
        token: getAddress(l.address),
        amount: frac ? `${whole}.${frac}` : whole.toString(),
        from: getAddress(from),
        to: getAddress(to),
        kind: zero.test(from) ? 'mint' : zero.test(to) ? 'burn' : 'transfer',
        tx: l.transactionHash,
      }
    }),
  }
}
