import { getAddress, isAddress } from 'viem'
import { allowances } from './chain.ts'
import { USDC, WBNB } from './config.ts'
import { labelMap } from './labels.ts'
import { baseTokens } from './tokens.ts'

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

// Widely used spenders on BNB Chain, each checked to hold code. Anyone else must be passed in by the caller.
const KNOWN_SPENDERS = [
  '0x000000000022D473030F116dDEE9F6B43aC78BA3', // Permit2
  '0x10ED43C718714eb63d5aA57B78B54704E256024E', // PancakeSwap V2 Router
  '0x13f4EA83D0bd40E75C8222255bc855a974568Dd4', // PancakeSwap Smart Router
  '0xd9C500DfF816a1Da21A48A732d3498Bf09dc9AEB', // PancakeSwap Universal Router
  '0x31c2F6fcFf4F8759b3Bd5Bf0e1084A055615c768', // PancakeSwap Permit2
]

/** Active allowances of one address for the listed tokens, USDC and WBNB, against known spenders plus any extra spenders. */
export async function approvalsFor(input: string, extraSpenders: string[] = []): Promise<ApprovalsResult> {
  if (!isAddress(input, { strict: false })) throw new Error('Not a valid address')
  const owner = getAddress(input.toLowerCase())
  const spenders = [...new Set([...KNOWN_SPENDERS, ...extraSpenders.filter((s) => isAddress(s, { strict: false })).map((s) => getAddress(s.toLowerCase()))])].slice(0, 12)
  const listed = await baseTokens()
  const labels = labelMap(listed)
  const tokens = [...listed.map((t) => ({ address: t.address, symbol: t.symbol })), { address: USDC, symbol: 'USDC' }, { address: WBNB, symbol: 'WBNB' }]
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
      `Checked ${tokens.length} tokens (listed tokens, USDC, WBNB) against ${spenders.length} spenders. Approvals to other spenders or on other tokens are not listed.`,
      'Finding every approval needs the Approval event history, which the public RPC cannot serve in full. Add a spender address to check it too.',
    ],
  }
}
