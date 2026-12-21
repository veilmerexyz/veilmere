// Private portfolio: one view over every one-time address you own. Pure arithmetic on what Account already read.
// A value is shown only when a price exists for the asset. Nothing is estimated and nothing leaves the browser.
import { formatUnits } from 'viem'
import type { Owned } from './account.ts'

export interface AssetLine {
  token: string | null // null is ETH
  symbol: string
  decimals: number
  balance: bigint
  addresses: number
  priceUsd: number | null
  valueUsd: number | null // null when there is no price
}
export interface AddressLine {
  address: string
  holdings: { token: string | null; symbol: string; decimals: number; balance: bigint; valueUsd: number | null }[]
  valueUsd: number | null // sum of the priced holdings, null when none is priced
  unpriced: number // assets at this address without a price
}
export interface Portfolio {
  assets: AssetLine[]
  addresses: AddressLine[]
  totalUsd: number | null // priced assets only
  unpricedAssets: string[] // symbols with a balance but no price
}

const usd = (balance: bigint, decimals: number, price: number) => Number(formatUnits(balance, decimals)) * price

/** `prices` maps a lowercase token address to a USD price. ETH has no entry unless the caller passes one under 'eth'. */
export function buildPortfolio(rows: Owned[], prices: Record<string, number>): Portfolio {
  const assets = new Map<string, AssetLine>()
  const addresses: AddressLine[] = []
  for (const r of rows) {
    const held = r.holdings.filter((h) => h.balance > 0n)
    if (held.length === 0) continue
    const line: AddressLine = { address: r.found.stealthAddress, holdings: [], valueUsd: null, unpriced: 0 }
    for (const h of held) {
      const k = h.token?.toLowerCase() ?? 'eth'
      const price = prices[k] ?? null
      const value = price === null ? null : usd(h.balance, h.decimals, price)
      line.holdings.push({ token: h.token, symbol: h.symbol, decimals: h.decimals, balance: h.balance, valueUsd: value })
      if (value === null) line.unpriced++
      else line.valueUsd = (line.valueUsd ?? 0) + value
      const a = assets.get(k) ?? { token: h.token, symbol: h.symbol, decimals: h.decimals, balance: 0n, addresses: 0, priceUsd: price, valueUsd: null }
      a.balance += h.balance
      a.addresses++
      assets.set(k, a)
    }
    addresses.push(line)
  }
  const list = [...assets.values()].map((a) => ({ ...a, valueUsd: a.priceUsd === null ? null : usd(a.balance, a.decimals, a.priceUsd) }))
  list.sort((x, y) => (y.valueUsd ?? -1) - (x.valueUsd ?? -1) || x.symbol.localeCompare(y.symbol))
  const priced = list.filter((a) => a.valueUsd !== null)
  return {
    assets: list,
    addresses: addresses.sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1)),
    totalUsd: priced.length ? priced.reduce((s, a) => s + (a.valueUsd as number), 0) : null,
    unpricedAssets: list.filter((a) => a.valueUsd === null).map((a) => a.symbol),
  }
}
