import { getLogsRpc, getRpc, getThrottle } from './config.ts'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export interface RpcReq {
  method: string
  params: unknown[]
}
interface RpcRes {
  id: number
  result?: unknown
  error?: { code: number; message: string }
}

let nextSlot = 0
async function throttle() {
  const gap = getThrottle()
  if (!gap) return
  const now = Date.now()
  const at = Math.max(now, nextSlot)
  nextSlot = at + gap
  if (at > now) await sleep(at - now)
}

export class RpcError extends Error {}

/** Retry and timeout settings. Tests shorten them; production keeps the defaults. */
export const rpcTuning = { attempts: 9, baseMs: 1200, timeoutMs: 20_000 }

/** One HTTP request holding one or many JSON-RPC calls. Retries on rate limit. */
export async function rpcBatch(reqs: RpcReq[]): Promise<RpcRes[]> {
  const body = JSON.stringify(
    reqs.map((r, i) => ({ jsonrpc: '2.0', id: i, method: r.method, params: r.params })),
  )
  let last = 'rpc failed'
  for (let attempt = 0; attempt < rpcTuning.attempts; attempt++) {
    await throttle()
    let res: Response
    try {
      res = await fetch(reqs.every((q) => q.method === 'eth_getLogs') ? getLogsRpc() : getRpc(), { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(rpcTuning.timeoutMs) })
    } catch (e) {
      last = String(e)
      await sleep((rpcTuning.baseMs / 4) * (attempt + 1))
      continue
    }
    if (res.status === 429 || res.status >= 500) {
      last = `http ${res.status}`
      await sleep(rpcTuning.baseMs * (attempt + 1))
      continue
    }
    let json: RpcRes | RpcRes[]
    try {
      json = (await res.json()) as RpcRes | RpcRes[]
    } catch {
      last = 'the RPC returned a response that is not JSON'
      await sleep(rpcTuning.baseMs * (attempt + 1))
      continue
    }
    if (!json || typeof json !== 'object') {
      last = 'the RPC returned an unexpected response'
      await sleep(rpcTuning.baseMs * (attempt + 1))
      continue
    }
    const arr = Array.isArray(json) ? json : [json]
    if (arr.length === 1 && arr[0].error && /too many|rate/i.test(arr[0].error.message)) {
      last = arr[0].error.message
      await sleep(rpcTuning.baseMs * (attempt + 1))
      continue
    }
    const out: RpcRes[] = new Array(reqs.length)
    for (const r of arr) out[r.id] = r
    if (out.some((r) => r?.error && /too many|rate/i.test(r.error.message))) {
      last = 'rate limited'
      await sleep(rpcTuning.baseMs * (attempt + 1))
      continue
    }
    return out
  }
  throw new RpcError(last)
}

export async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const [r] = await rpcBatch([{ method, params }])
  if (r.error) throw new RpcError(r.error.message)
  return r.result as T
}

export interface Log {
  address: string
  topics: string[]
  data: string
  blockNumber: string
  transactionHash: string
  logIndex: string
}

export const hex = (n: number) => '0x' + n.toString(16)
export const blockNumber = async () => parseInt(await rpc<string>('eth_blockNumber'), 16)
