// Wallet approvals: find every ERC-20 allowance an address has granted, flag the risky ones, and revoke them.
// The scan reads Approval events for one owner (any token), in resumable chunks like the Account scan, then
// re-reads the current allowance on chain, because an event only shows the last value at the time it was logged.
import { parseAbi, parseAbiItem, type Chain, type Hex, type PublicClient, type Transport, type WalletClient } from 'viem'

export const UNLIMITED_AT = 1n << 255n

const approvalEvent = parseAbiItem('event Approval(address indexed owner, address indexed spender, uint256 value)')
const erc20 = parseAbi([
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
])

export interface Pair {
  token: string
  spender: string
}
export type ApprovalLogs = (from: bigint, to: bigint) => Promise<(Pair & { block: bigint })[]>

/** Approval events of one owner across all tokens. Some RPCs refuse a query with no contract address; the error then reaches the caller. */
export function approvalLogsFromClient(client: PublicClient, owner: Hex): ApprovalLogs {
  return async (from, to) => {
    const logs = await client.getLogs({ event: approvalEvent, args: { owner }, fromBlock: from, toBlock: to })
    return logs.map((l) => ({ token: l.address, spender: l.args.spender as string, block: l.blockNumber }))
  }
}

export interface ApprovalScan {
  done: bigint
  total: bigint
  cursor: bigint
  pairs: Pair[]
  retries: number
}

const RANGE_ERR = /range|exceed|too large|10000|query returned|limit.*block|more than/i
const RATE_ERR = /429|rate|too many requests|timeout|timed out|fetch failed/i
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const pk = (p: Pair) => `${p.token.toLowerCase()}:${p.spender.toLowerCase()}`

/** Scan [from, head] in chunks. A 429 is retried with backoff, a range error halves the chunk. Resume from `cursor`. */
export async function scanApprovals(p: {
  logs: ApprovalLogs
  from: bigint
  head: bigint
  known?: Pair[]
  chunk?: bigint
  maxRetries?: number
  sleep?: (ms: number) => Promise<void>
  onProgress?: (s: ApprovalScan) => void
  signal?: { aborted: boolean }
}): Promise<ApprovalScan> {
  const sleep = p.sleep ?? wait
  const maxRetries = p.maxRetries ?? 6
  const pairs = new Map((p.known ?? []).map((x) => [pk(x), x]))
  let chunk = p.chunk ?? 2_000_000n
  let cursor = p.from
  let retries = 0
  let attempt = 0
  const total = p.head >= p.from ? p.head - p.from + 1n : 0n
  const state = (): ApprovalScan => ({ done: cursor - p.from, total, cursor, pairs: [...pairs.values()], retries })
  while (cursor <= p.head && !p.signal?.aborted) {
    const to = cursor + chunk - 1n > p.head ? p.head : cursor + chunk - 1n
    try {
      for (const l of await p.logs(cursor, to)) pairs.set(pk(l), { token: l.token, spender: l.spender })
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

export interface ApprovalRow {
  token: string
  symbol: string
  decimals: number
  spender: string
  label: string | null // a documented spender, or null when unknown
  amount: bigint
  unlimited: boolean
  risks: string[] // empty when nothing stands out
}

/** Current allowance of every pair, keeping only the ones above zero. `known` maps a lowercase spender address to its label. */
export async function readApprovals(client: PublicClient, owner: Hex, pairs: Pair[], known: Record<string, string> = {}, opts: { concurrency?: number } = {}): Promise<ApprovalRow[]> {
  const out: (ApprovalRow | null)[] = new Array(pairs.length).fill(null)
  const meta = new Map<string, { symbol: string; decimals: number }>()
  let i = 0
  const worker = async () => {
    for (; i < pairs.length; ) {
      const k = i++
      const { token, spender } = pairs[k]
      let amount = 0n
      try {
        amount = (await client.readContract({ address: token as Hex, abi: erc20, functionName: 'allowance', args: [owner, spender as Hex] })) as bigint
      } catch {
        continue // not an ERC-20 any more, or the read failed: nothing to revoke here
      }
      if (amount === 0n) continue
      let m = meta.get(token.toLowerCase())
      if (!m) {
        const symbol = await client.readContract({ address: token as Hex, abi: erc20, functionName: 'symbol' }).catch(() => token.slice(0, 8))
        const decimals = await client.readContract({ address: token as Hex, abi: erc20, functionName: 'decimals' }).catch(() => 18)
        m = { symbol: String(symbol), decimals: Number(decimals) }
        meta.set(token.toLowerCase(), m)
      }
      const label = known[spender.toLowerCase()] ?? null
      const unlimited = amount >= UNLIMITED_AT
      const risks = [...(unlimited ? ['Unlimited'] : []), ...(label ? [] : ['Unknown spender'])]
      out[k] = { token, symbol: m.symbol, decimals: m.decimals, spender, label, amount, unlimited, risks }
    }
  }
  await Promise.all(Array.from({ length: opts.concurrency ?? 4 }, worker))
  const rows = out.filter((r): r is ApprovalRow => r !== null)
  return rows.sort((a, b) => b.risks.length - a.risks.length || a.symbol.localeCompare(b.symbol))
}

export type RevokeStatus = 'sending' | 'confirmed' | 'failed'
export interface RevokeOutcome {
  token: string
  spender: string
  status: RevokeStatus
  hash?: string
  error?: string
}

/** Sends approve(spender, 0) one row at a time and checks the allowance is zero afterwards. One failure does not stop the rest. */
export async function revokeRows(p: {
  walletClient: WalletClient<Transport, Chain>
  publicClient: PublicClient
  owner: Hex
  rows: Pick<ApprovalRow, 'token' | 'spender'>[]
  onStep?: (o: RevokeOutcome) => void
}): Promise<RevokeOutcome[]> {
  const done: RevokeOutcome[] = []
  for (const r of p.rows) {
    const base = { token: r.token, spender: r.spender }
    p.onStep?.({ ...base, status: 'sending' })
    let o: RevokeOutcome
    try {
      const hash = await p.walletClient.writeContract({ address: r.token as Hex, abi: erc20, functionName: 'approve', args: [r.spender as Hex, 0n], chain: p.walletClient.chain, account: p.walletClient.account! })
      const rc = await p.publicClient.waitForTransactionReceipt({ hash })
      if (rc.status !== 'success') throw new Error('Transaction reverted')
      const left = (await p.publicClient.readContract({ address: r.token as Hex, abi: erc20, functionName: 'allowance', args: [p.owner, r.spender as Hex] })) as bigint
      o = left === 0n ? { ...base, status: 'confirmed', hash } : { ...base, status: 'failed', hash, error: 'Allowance is still above zero after the transaction' }
    } catch (e) {
      o = { ...base, status: 'failed', error: (e as Error).message.slice(0, 160) }
    }
    done.push(o)
    p.onStep?.(o)
  }
  return done
}

/** Spenders documented for Robinhood Chain. Anything else is shown as an unknown spender. */
export const DOCUMENTED_SPENDERS: Record<string, string> = {
  '0x000000000022d473030f116ddee9f6b43ac78ba3': 'Permit2',
  '0x1e324b9316138ca9a73f960213621ad1aaf01b89': 'Bridge: L2 Gateway Router',
  '0xfd9b17206278c16ddaacf6ac8f05dbf97edcb31e': 'Bridge: L2 ERC20 Gateway',
  '0x912285144fc0f6e89d3ed16f5ab72f87a1878959': 'Bridge: L2 Arb-Custom Gateway',
  '0x1d187c3e2da52d72bc9c41e3aba0fdfa6a7bf055': 'Bridge: L2 WETH Gateway'
}
