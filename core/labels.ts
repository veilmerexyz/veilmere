import type { StockToken } from './tokens.ts'
import { USDG, WETH } from './config.ts'

/**
 * Free label list. Every entry comes from Robinhood Chain public documentation
 * (docs.robinhood.com/chain/protocol-contracts and /contracts) or from the
 * stock token registry. Coverage is small on purpose.
 */
const STATIC: Record<string, string> = {
  '0x0000000000000000000000000000000000000000': 'Zero address (mint or burn)',
  '0x000000000000000000000000000000000000dead': 'Burn address',
  [USDG]: 'USDG token',
  [WETH]: 'WETH token',
  '0x1E324B9316138CA9a73F960213621AD1aaf01B89': 'Bridge: L2 Gateway Router',
  '0xfd9b17206278C16DdaacF6AC8f05dBf97EdCb31e': 'Bridge: L2 ERC20 Gateway',
  '0x912285144fC0f6e89d3Ed16F5Ab72f87A1878959': 'Bridge: L2 Arb-Custom Gateway',
  '0x1D187C3E2dA52D72BC9C41e3AbA0fdFa6a7bF055': 'Bridge: L2 WETH Gateway',
  '0x2cAC2D899eCC914d704FeaAE33ac1bF36277DaD1': 'L2 Multicall',
  '0xcA11bde05977b3631167028862bE2a173976CA11': 'Multicall3',
  '0x000000000022D473030F116dDEE9F6B43aC78BA3': 'Permit2',
  '0xDf8755334ce7A73cCF6b581C02eA649AE3E864b3': 'Bridge (Ethereum side)',
  '0x1A07cc4BD17E0118BdB54D70990D2158AbAD7a2D': 'Delayed Inbox (Ethereum side)',
}

export interface Label {
  name: string
  kind: 'bridge' | 'token' | 'protocol' | 'system'
}

const kindOf = (name: string): Label['kind'] =>
  name.startsWith('Bridge') ? 'bridge' : /token/i.test(name) ? 'token' : /Zero|Burn/.test(name) ? 'system' : 'protocol'

export function labelMap(tokens: StockToken[]): Map<string, Label> {
  const m = new Map<string, Label>()
  for (const [a, name] of Object.entries(STATIC)) m.set(a.toLowerCase(), { name, kind: kindOf(name) })
  for (const t of tokens) m.set(t.address.toLowerCase(), { name: `Stock token ${t.symbol}`, kind: 'token' })
  return m
}
