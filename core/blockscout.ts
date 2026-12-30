// Blockscout PRO API client. Optional: everything works without a key, with less coverage.
// Docs: https://docs.blockscout.com/devs/pro-api  Route: https://api.blockscout.com/{chain_id}/api/v2/...
// The key is sent as a bearer header from the server only. The explorer's own site is behind a bot challenge and is not used.
import { CHAIN_ID, getBlockscoutKey } from './config.ts'

export const BS_BASE = `https://api.blockscout.com/${CHAIN_ID}/api/v2`

export class BlockscoutUnavailable extends Error {}

let unpaid = false
export const blockscoutEnabled = () => !unpaid && !!getBlockscoutKey()

export async function bs<T>(path: string, f: typeof fetch = fetch): Promise<T> {
  const key = getBlockscoutKey()
  if (!key) throw new BlockscoutUnavailable('No Blockscout key set')
  for (let attempt = 0; attempt < 3; attempt++) {
    let r: Response
    try {
      r = await f(`${BS_BASE}${path}`, { headers: { authorization: `Bearer ${key}`, accept: 'application/json' }, signal: AbortSignal.timeout(10_000) })
    } catch {
      if (attempt === 2) throw new BlockscoutUnavailable('Blockscout did not answer in time')
      await new Promise((ok) => setTimeout(ok, 800 * (attempt + 1)))
      continue
    }
    if (r.status === 429 || r.status >= 500) {
      await new Promise((ok) => setTimeout(ok, 800 * (attempt + 1)))
      continue
    }
    if (r.status === 402) unpaid = true
    if (!r.ok) throw new BlockscoutUnavailable(`Blockscout answered ${r.status}`)
    try {
      return (await r.json()) as T
    } catch {
      throw new BlockscoutUnavailable('Blockscout returned a response that is not JSON')
    }
  }
  throw new BlockscoutUnavailable('Blockscout is rate limiting')
}

export interface TokenBalance {
  token: string
  symbol: string
  name: string
  decimals: number
  balance: string // human units
  priceUsd: number | null
}

interface RawItem {
  token?: { address_hash?: string; address?: string; symbol?: string | null; name?: string | null; decimals?: string | null; exchange_rate?: string | null; type?: string }
  value?: string
}

/**
 * ERC-20 balances of one address, first page only (50 tokens, largest value first).
 * The full list endpoint can return tens of thousands of airdropped tokens for some wallets, so it is not used.
 */
export async function erc20Balances(address: string, f: typeof fetch = fetch): Promise<{ tokens: TokenBalance[]; more: boolean }> {
  const page = await bs<{ items: RawItem[]; next_page_params: unknown }>(`/addresses/${address}/tokens?type=ERC-20`, f)
  const out: TokenBalance[] = []
  for (const r of page.items) {
    const t = r.token
    const addr = t?.address_hash ?? t?.address
    if (!t || !addr || (t.type && t.type !== 'ERC-20') || !r.value) continue
    const decimals = Number(t.decimals ?? 18)
    const v = BigInt(r.value)
    if (v === 0n) continue
    out.push({ token: addr, symbol: t.symbol ?? '?', name: t.name ?? '', decimals, balance: String(Number(v) / 10 ** decimals), priceUsd: t.exchange_rate ? Number(t.exchange_rate) : null })
  }
  return { tokens: out, more: !!page.next_page_params }
}

export interface FirstTx {
  hash: string
  block: number
  from: string
  value: string
  fromLabel: string | null
}

/** Earliest transaction that sent value to this address, from the first 50 transactions in ascending order. */
export async function earliestInbound(address: string, f: typeof fetch = fetch): Promise<FirstTx | null> {
  const page = await bs<{ items: { hash: string; block_number: number; from?: { hash?: string; name?: string | null }; to?: { hash?: string }; value?: string }[] }>(
    `/addresses/${address}/transactions?sort=block_number&order=asc`,
    f,
  )
  const me = address.toLowerCase()
  for (const t of page.items) {
    if (t.to?.hash?.toLowerCase() === me && t.from?.hash && t.from.hash.toLowerCase() !== me) {
      return { hash: t.hash, block: t.block_number, from: t.from.hash, value: t.value ?? '0', fromLabel: t.from.name ?? null }
    }
  }
  return null
}
