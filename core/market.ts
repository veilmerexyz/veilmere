import { holderCounts } from './holders.ts'
import { bnbPrice } from './tokens.ts'
import { TRANSFER_TOPIC } from './config.ts'
import { addrFromTopic } from './chain.ts'
import { blockNumber, hex, rpc, rpcBatch, type Log } from './rpc.ts'
import { quotes, baseTokens } from './tokens.ts'
import { getAddress } from 'viem'

export interface MarketRow {
  symbol: string
  name: string
  address: string
  price: number | null
  change24h: number | null
  volumeUsd24h: number
  holders: number | null
}

/** Token table: registry + DEX prices + holder counts from snapshots (when built). */
export async function market(): Promise<{ rows: MarketRow[]; holdersBlock: number | null; bnbPrice: number | null }> {
  const [tokens, q] = await Promise.all([baseTokens(), quotes()])
  const holders = await holderCounts(tokens.map((t) => t.address))
  return {
    holdersBlock: null,
    bnbPrice: await bnbPrice(),
    rows: tokens.map((t) => {
      const k = q.get(t.address.toLowerCase())
      return {
        symbol: t.symbol,
        name: t.name,
        address: t.address,
        price: k?.price ?? null,
        change24h: k?.change24h ?? null,
        volumeUsd24h: k?.volumeUsd24h ?? 0,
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

/** Latest transfers of the listed tokens straight from chain logs. */
export async function latestTransfers(count = 40, only?: string): Promise<{ block: number; transfers: TransferRow[] }> {
  const [tokens, tip] = await Promise.all([baseTokens(), blockNumber()])
  let head = tip
  const sym = new Map(tokens.map((t) => [t.address.toLowerCase(), t.symbol]))
  const dec = new Map(tokens.map((t) => [t.address.toLowerCase(), t.decimals]))
  const addrs = only ? [only] : tokens.map((t) => t.address)
  let span = only ? 600 : 12
  let logs: Log[] = []
  for (let i = 0; i < 4; i++) {
    const [r] = await rpcBatch([
      { method: 'eth_getLogs', params: [{ fromBlock: hex(head - span), toBlock: hex(head), address: addrs, topics: [TRANSFER_TOPIC] }] },
    ])
    if (!r.error) {
      logs = r.result as Log[]
      if (logs.length >= count) break
      span *= 3
      if (span >= 10_000) break
      continue
    }
    // The logs RPC can trail the head the main RPC reports by a few blocks: step back and ask again.
    if (/beyond current head|block range extends/i.test(r.error.message)) { head -= 30 * (i + 1); i--; if (tip - head > 600) throw new Error(r.error.message); continue }
    if (/limit|exceed/i.test(r.error.message)) span = Math.floor(span / 3)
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
      const d = dec.get(l.address.toLowerCase()) ?? 18
      const whole = amt / 10n ** BigInt(d)
      const frac = (amt % 10n ** BigInt(d)).toString().padStart(d, '0').slice(0, 4).replace(/0+$/, '')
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
