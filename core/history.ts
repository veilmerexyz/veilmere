// Wallet history on BNB Chain. Public RPCs cannot search the whole chain, so "who funded this first" needs an
// indexed source: Alchemy's Transfers API, with a key that stays on the server.
import { getAlchemyKey } from './config.ts'

export interface FirstIn {
  token: string // 'BNB' or the token contract
  symbol: string
  block: number
  tx: string
  from: string
}

export const historyEnabled = () => !!getAlchemyKey()

interface Row {
  blockNum: string
  hash: string
  from: string
  category: string
  asset?: string | null
  rawContract?: { address?: string | null }
}

/** Earliest incoming transfer of BNB, or of one ERC-20 when `token` is given. Null when there is none. */
export async function firstIncoming(address: string, token?: string, f: typeof fetch = fetch): Promise<FirstIn | null> {
  const key = getAlchemyKey()
  if (!key) return null
  const res = await f(`https://bnb-mainnet.g.alchemy.com/v2/${key}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'alchemy_getAssetTransfers',
      params: [{ fromBlock: '0x0', toAddress: address, category: token ? ['erc20'] : ['external'], ...(token ? { contractAddresses: [token] } : {}), order: 'asc', maxCount: '0x1', excludeZeroValue: true }],
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`history source answered ${res.status}`)
  const json = (await res.json()) as { result?: { transfers: Row[] }; error?: { message: string } }
  if (!json.result) throw new Error('history source returned an error')
  const r = json.result.transfers[0]
  if (!r) return null
  return { token: token ?? 'BNB', symbol: r.asset ?? 'BNB', block: parseInt(r.blockNum, 16), tx: r.hash, from: r.from }
}
