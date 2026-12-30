import type { KV } from './handles.ts'

export interface Env {
  /** Cloudflare KV binding (or any KV) for handle records. Without it the server keeps handles in memory. */
  HANDLES?: KV
  BSC_RPC_URL?: string
  BSC_LOGS_RPC_URL?: string
  SITE_URL?: string
  /** VME contract address. Overrides src/site.ts when set. Holder access stays off until one exists. */
  /** Blockscout PRO API key (api.blockscout.com). Optional. Never sent to the browser. */
  BLOCKSCOUT_API_KEY?: string
  VME_CA?: string
  /** Alchemy key for wallet history (first funding source). Server only. */
  ALCHEMY_KEY?: string
  /** Secret for signing sessions. Set it yourself, never commit it. */
  SERVER_SECRET?: string
}

export const CHAIN_ID = 56
export const PUBLIC_RPC = 'https://bsc-dataseed.bnbchain.org'
export const MULTICALL3 = '0xcA11bde05977b3631167028862bE2a173976CA11'
export const USDC = '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d'
export const WBNB = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c'
export const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
/** Keyed BSC log endpoints cap a query at 10k blocks (about 75 minutes). Free public RPCs serve little or no log history. */
export const LOG_WINDOW = 10_000
export const LIMITS = { perMinute: 20, perDay: 500 }

let rpcUrl = PUBLIC_RPC
let logsUrl = PUBLIC_RPC
const ok = (u?: string) => (u && u.startsWith('https://') ? u : undefined)
/** BSC_RPC_URL serves balances, blocks and calls. Log queries use BSC_LOGS_RPC_URL, else the public RPC (keyed free tiers cap log ranges). */
export const setRpc = (url?: string, logs?: string) => {
  rpcUrl = ok(url) ?? PUBLIC_RPC
  logsUrl = ok(logs) ?? PUBLIC_RPC
}
export const getRpc = () => rpcUrl
export const getLogsRpc = () => logsUrl

let gap = 0
export const setThrottle = (ms: number) => (gap = ms)
export const getThrottle = () => gap

let bsKey: string | undefined
export const setBlockscoutKey = (k?: string) => {
  bsKey = k && k.trim() ? k.trim() : undefined
}
export const getBlockscoutKey = () => bsKey

let alchemyKey: string | undefined
export const setAlchemyKey = (k?: string) => {
  alchemyKey = k && k.trim() ? k.trim() : undefined
}
export const getAlchemyKey = () => alchemyKey
