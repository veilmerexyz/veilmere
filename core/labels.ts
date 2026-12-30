import type { Token } from './tokens.ts'
import { USDC, WBNB } from './config.ts'

/** Free label list: BNB Chain system contracts and the token list. Coverage is small on purpose. */
const STATIC: Record<string, string> = {
  '0x0000000000000000000000000000000000000000': 'Zero address (mint or burn)',
  '0x000000000000000000000000000000000000dead': 'Burn address',
  [USDC]: 'USDC token',
  [WBNB]: 'WBNB token',
  '0xcA11bde05977b3631167028862bE2a173976CA11': 'Multicall3',
  '0x000000000022D473030F116dDEE9F6B43aC78BA3': 'Permit2',
  '0x10ED43C718714eb63d5aA57B78B54704E256024E': 'PancakeSwap V2 Router',
  '0x13f4EA83D0bd40E75C8222255bc855a974568Dd4': 'PancakeSwap Smart Router',
}

export interface Label {
  name: string
  kind: 'bridge' | 'token' | 'protocol' | 'system'
}

const kindOf = (name: string): Label['kind'] =>
  name.startsWith('Bridge') ? 'bridge' : /token/i.test(name) ? 'token' : /Zero|Burn/.test(name) ? 'system' : 'protocol'

export function labelMap(tokens: Token[]): Map<string, Label> {
  const m = new Map<string, Label>()
  for (const [a, name] of Object.entries(STATIC)) m.set(a.toLowerCase(), { name, kind: kindOf(name) })
  for (const t of tokens) m.set(t.address.toLowerCase(), { name: `${t.symbol} token`, kind: 'token' })
  return m
}
