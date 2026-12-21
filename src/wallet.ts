import { createPublicClient, createWalletClient, custom, defineChain, http, type Hex } from 'viem'

export const robinhood = defineChain({
  id: 4663,
  name: 'Robinhood Chain',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: ['https://rpc.mainnet.chain.robinhood.com'] } },
  blockExplorers: { default: { name: 'Explorer', url: 'https://robinhoodchain.blockscout.com' } },
})

// Reads go straight to the public RPC from the browser. No server in between, no key in the page.
export const publicClient = createPublicClient({ chain: robinhood, transport: http(), cacheTime: 0 })
export const rpcTransport = http()

interface Eip1193 {
  request: (a: { method: string; params?: unknown[] }) => Promise<unknown>
}
const injected = () => (window as unknown as { ethereum?: Eip1193 }).ethereum

export const hasWallet = () => !!injected()

/** Connects an injected wallet and switches it to Robinhood Chain. */
export async function connectWallet() {
  const eth = injected()
  if (!eth) throw new Error('No browser wallet found')
  const [account] = (await eth.request({ method: 'eth_requestAccounts' })) as Hex[]
  const want = '0x' + robinhood.id.toString(16)
  try {
    await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: want }] })
  } catch {
    await eth.request({
      method: 'wallet_addEthereumChain',
      params: [{ chainId: want, chainName: robinhood.name, nativeCurrency: robinhood.nativeCurrency, rpcUrls: robinhood.rpcUrls.default.http, blockExplorerUrls: [robinhood.blockExplorers.default.url] }],
    })
  }
  const walletClient = createWalletClient({ account, chain: robinhood, transport: custom(eth) })
  return { account, walletClient }
}
