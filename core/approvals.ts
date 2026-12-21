import { getAddress, isAddress } from 'viem'
import { allowances } from './chain.ts'
import { USDG, WETH } from './config.ts'
import { labelMap } from './labels.ts'
import { stockTokens } from './tokens.ts'

export const UNLIMITED_AT = (1n << 255n) // anything above this is treated as unlimited

export interface Approval {
  token: string
  symbol: string
  spender: string
  spenderLabel: string | null
  amount: string // raw
  unlimited: boolean
}
export interface ApprovalsResult {
  address: string
  approvals: Approval[]
  checked: { tokens: number; spenders: string[] }
  coverage: string[]
}

// Spenders that Robinhood documents. Anyone else must be passed in by the caller.
const KNOWN_SPENDERS = [
  '0x000000000022D473030F116dDEE9F6B43aC78BA3',
  '0x1E324B9316138CA9a73F960213621AD1aaf01B89',
  '0xfd9b17206278C16DdaacF6AC8f05dBf97EdCb31e',
  '0x912285144fC0f6e89d3Ed16F5Ab72f87A1878959',
  '0x1D187C3E2dA52D72BC9C41e3AbA0fdFa6a7bF055',
]

/** Active allowances of one address for the stock tokens, USDG and WETH, against known spenders plus any extra spenders. */
export async function approvalsFor(input: string, extraSpenders: string[] = []): Promise<ApprovalsResult> {
  if (!isAddress(input, { strict: false })) throw new Error('Not a valid address')
  const owner = getAddress(input.toLowerCase())
  const spenders = [...new Set([...KNOWN_SPENDERS, ...extraSpenders.filter((s) => isAddress(s, { strict: false })).map((s) => getAddress(s.toLowerCase()))])].slice(0, 12)
  const stock = await stockTokens()
  const labels = labelMap(stock)
  const tokens = [...stock.map((t) => ({ address: t.address, symbol: t.symbol })), { address: USDG, symbol: 'USDG' }, { address: WETH, symbol: 'WETH' }]
  const pairs = tokens.flatMap((t) => spenders.map((s) => ({ token: t.address, spender: s })))
  const res = await allowances(owner, pairs)
  const approvals: Approval[] = []
  pairs.forEach((p, i) => {
    const a = res[i]
    if (a && a > 0n) {
      const t = tokens.find((x) => x.address === p.token)!
      approvals.push({ token: p.token, symbol: t.symbol, spender: p.spender, spenderLabel: labels.get(p.spender.toLowerCase())?.name ?? null, amount: a.toString(), unlimited: a >= UNLIMITED_AT })
    }
  })
  approvals.sort((x, y) => Number(y.unlimited) - Number(x.unlimited) || x.symbol.localeCompare(y.symbol))
  return {
    address: owner,
    approvals,
    checked: { tokens: tokens.length, spenders },
    coverage: [
      `Checked ${tokens.length} tokens (stock tokens, USDG, WETH) against ${spenders.length} spenders. Approvals to other spenders or on other tokens are not listed.`,
      'Finding every approval needs the Approval event history, which the public RPC cannot serve in full. Add a spender address to check it too.',
    ],
  }
}
