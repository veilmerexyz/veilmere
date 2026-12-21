import type { KV } from './handles.ts'

export interface Env {
  /** Cloudflare KV binding (or any KV) for handle records. Without it the server keeps handles in memory. */
  HANDLES?: KV
  RPC_URL?: string
  LOGS_RPC_URL?: string
  SITE_URL?: string
  /** MERE contract address. Overrides src/site.ts when set. Holder access stays off until one exists. */
  /** Blockscout PRO API key (api.blockscout.com). Optional. Never sent to the browser. */
  BLOCKSCOUT_API_KEY?: string
  MERE_CA?: string
  /** Secret for signing sessions. Set it yourself, never commit it. */
  SERVER_SECRET?: string
}

export const CHAIN_ID = 4663
export const PUBLIC_RPC = 'https://rpc.mainnet.chain.robinhood.com'
export const RH_API = 'https://api.robinhood.com/rhj'
export const MULTICALL3 = '0xcA11bde05977b3631167028862bE2a173976CA11'
export const USDG = '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168'
export const WETH = '0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73'
export const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
export const LOG_WINDOW = 9_000_000
export const LIMITS = { perMinute: 20, perDay: 500 }

let rpcUrl = PUBLIC_RPC
let logsUrl = PUBLIC_RPC
const ok = (u?: string) => (u && u.startsWith('https://') ? u : undefined)
/** RPC_URL serves balances, blocks and calls. Log queries use LOGS_RPC_URL, else the public RPC (keyed free tiers cap log ranges). */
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
