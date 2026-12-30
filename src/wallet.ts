import { createPublicClient, createWalletClient, custom, defineChain, http, type Hex, type Transport } from 'viem'

export const bsc = defineChain({
  id: 56,
  name: 'BNB Smart Chain',
  nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 },
  rpcUrls: { default: { http: ['https://bsc-dataseed.bnbchain.org'] } },
  contracts: { multicall3: { address: '0xcA11bde05977b3631167028862bE2a173976CA11' } },
  blockExplorers: { default: { name: 'BscScan', url: 'https://bscscan.com' } },
})

// Reads go straight to the public RPC from the browser. Log history is the exception: free BSC RPCs do not keep it,
// so those queries pass through this site's server, which holds the key.
const reads: Transport = (config) => {
  const direct = http()(config)
  const request = async (args: { method: string; params?: unknown }) => {
    if (args.method !== 'eth_getLogs') return direct.request(args as never)
    const res = await fetch('/logs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify((args.params as unknown[])[0]) })
    const json = (await res.json().catch(() => ({}))) as { result?: unknown; message?: string }
    if (!res.ok) throw new Error(res.status === 429 ? '429 rate limited' : (json.message ?? `log request failed (${res.status})`))
    return json.result
  }
  return { ...direct, request: request as typeof direct.request }
}
export const publicClient = createPublicClient({ chain: bsc, transport: reads, cacheTime: 0 })
export const rpcTransport = http()

interface Eip1193 {
  request: (a: { method: string; params?: unknown[] }) => Promise<unknown>
}
const injected = () => (window as unknown as { ethereum?: Eip1193 }).ethereum

export const hasWallet = () => !!injected()

/** Connects an injected wallet and switches it to BNB Smart Chain. */
export async function connectWallet() {
  const eth = injected()
  if (!eth) throw new Error('No browser wallet found')
  const [account] = (await eth.request({ method: 'eth_requestAccounts' })) as Hex[]
  const want = '0x' + bsc.id.toString(16)
  try {
    await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: want }] })
  } catch {
    await eth.request({
      method: 'wallet_addEthereumChain',
      params: [{ chainId: want, chainName: bsc.name, nativeCurrency: bsc.nativeCurrency, rpcUrls: bsc.rpcUrls.default.http, blockExplorerUrls: [bsc.blockExplorers.default.url] }],
    })
  }
  const walletClient = createWalletClient({ account, chain: bsc, transport: custom(eth) })
  return { account, walletClient }
}
