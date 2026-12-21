import { CHAIN_ID, RH_API } from './config.ts'

export interface StockToken {
  symbol: string
  name: string
  address: string
  multiplier: number
}
export interface Quote {
  price: number // USD per token, multiplier adjusted (tokenBid)
  mintBurnUsd24h: number
  halted: boolean
  low: number
  high: number
}

interface Asset {
  tokenSymbol: string
  tokenName: string
  currentMultiplier: string
  status: string
  deployments: { contractAddress: string; chainId: number }[]
}
interface PriceRow {
  tokenSymbol: string
  tokenBid: string
  tokenAsk: string
  mintBurnUsdVolume: string
  isTradingHalt: boolean
  dailyLow: string
  dailyHigh: string
  deployments: { contractAddress: string; chainId: number }[]
}

let tokenCache: { at: number; list: StockToken[] } | null = null
let quoteCache: { at: number; map: Map<string, Quote> } | null = null

export async function stockTokens(): Promise<StockToken[]> {
  if (tokenCache && Date.now() - tokenCache.at < 600_000) return tokenCache.list
  const res = await fetch(`${RH_API}/assets`, { signal: AbortSignal.timeout(10_000) })
  if (!res.ok) {
    if (tokenCache) return tokenCache.list
    throw new Error(`token list unavailable (${res.status})`)
  }
  const { assets } = (await res.json()) as { assets: Asset[] }
  const list: StockToken[] = []
  for (const a of assets) {
    const d = a.deployments.find((x) => x.chainId === CHAIN_ID)
    if (!d || a.status !== 'ASSET_STATUS_ACTIVE') continue
    list.push({
      symbol: a.tokenSymbol,
      name: a.tokenName.replace(/\s*•\s*Robinhood Token$/, ''),
      address: d.contractAddress,
      multiplier: Number(a.currentMultiplier) || 1,
    })
  }
  list.sort((a, b) => a.symbol.localeCompare(b.symbol))
  tokenCache = { at: Date.now(), list }
  return list
}

/** Prices keyed by lowercase token address. Source: Robinhood Stock Token API. */
export async function quotes(): Promise<Map<string, Quote>> {
  if (quoteCache && Date.now() - quoteCache.at < 30_000) return quoteCache.map
  const res = await fetch(`${RH_API}/prices`, { signal: AbortSignal.timeout(10_000) })
  if (!res.ok) {
    if (quoteCache) return quoteCache.map
    return new Map()
  }
  const { quotes: rows } = (await res.json()) as { quotes: PriceRow[] }
  const map = new Map<string, Quote>()
  for (const r of rows) {
    const d = r.deployments.find((x) => x.chainId === CHAIN_ID)
    if (!d) continue
    const bid = Number(r.tokenBid)
    const ask = Number(r.tokenAsk)
    const price = bid > 0 && ask > 0 ? (bid + ask) / 2 : bid || ask
    map.set(d.contractAddress.toLowerCase(), {
      price,
      mintBurnUsd24h: Number(r.mintBurnUsdVolume) || 0,
      halted: r.isTradingHalt,
      low: Number(r.dailyLow) || 0,
      high: Number(r.dailyHigh) || 0,
    })
  }
  quoteCache = { at: Date.now(), map }
  return map
}
