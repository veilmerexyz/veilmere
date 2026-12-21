import { decodeFunctionResult, encodeFunctionData, parseAbi } from 'viem'
import { MULTICALL3, LOG_WINDOW, TRANSFER_TOPIC } from './config.ts'
import { blockNumber, hex, rpc, rpcBatch, type Log } from './rpc.ts'

const mcAbi = [
  {
    type: 'function',
    name: 'aggregate3',
    stateMutability: 'payable',
    inputs: [
      {
        name: 'calls',
        type: 'tuple[]',
        components: [
          { name: 'target', type: 'address' },
          { name: 'allowFailure', type: 'bool' },
          { name: 'callData', type: 'bytes' },
        ],
      },
    ],
    outputs: [
      {
        name: 'returnData',
        type: 'tuple[]',
        components: [
          { name: 'success', type: 'bool' },
          { name: 'returnData', type: 'bytes' },
        ],
      },
    ],
  },
] as const
const erc20 = parseAbi(['function balanceOf(address) view returns (uint256)', 'function allowance(address owner, address spender) view returns (uint256)'])

/** balanceOf for many tokens (or many holders of one token) through Multicall3. Null on failure. */
export async function balances(pairs: { token: string; owner: string }[]): Promise<(bigint | null)[]> {
  const out: (bigint | null)[] = []
  for (let i = 0; i < pairs.length; i += 250) {
    const chunk = pairs.slice(i, i + 250)
    const data = encodeFunctionData({
      abi: mcAbi,
      functionName: 'aggregate3',
      args: [
        chunk.map((p) => ({
          target: p.token as `0x${string}`,
          allowFailure: true,
          callData: encodeFunctionData({ abi: erc20, functionName: 'balanceOf', args: [p.owner as `0x${string}`] }),
        })),
      ],
    })
    const raw = await rpc<string>('eth_call', [{ to: MULTICALL3, data }, 'latest'])
    const res = decodeFunctionResult({ abi: mcAbi, functionName: 'aggregate3', data: raw as `0x${string}` })
    for (const r of res) {
      out.push(r.success && r.returnData.length >= 66 ? BigInt(r.returnData) : null)
    }
  }
  return out
}

/** allowance(owner, spender) for many (token, spender) pairs through Multicall3. Null on failure. */
export async function allowances(owner: string, pairs: { token: string; spender: string }[]): Promise<(bigint | null)[]> {
  const out: (bigint | null)[] = []
  for (let i = 0; i < pairs.length; i += 250) {
    const chunk = pairs.slice(i, i + 250)
    const data = encodeFunctionData({
      abi: mcAbi,
      functionName: 'aggregate3',
      args: [
        chunk.map((p) => ({
          target: p.token as `0x${string}`,
          allowFailure: true,
          callData: encodeFunctionData({ abi: erc20, functionName: 'allowance', args: [owner as `0x${string}`, p.spender as `0x${string}`] }),
        })),
      ],
    })
    const raw = await rpc<string>('eth_call', [{ to: MULTICALL3, data }, 'latest'])
    const res = decodeFunctionResult({ abi: mcAbi, functionName: 'aggregate3', data: raw as `0x${string}` })
    for (const r of res) out.push(r.success && r.returnData.length >= 66 ? BigInt(r.returnData) : null)
  }
  return out
}

export const topicAddr = (a: string) => '0x' + a.toLowerCase().slice(2).padStart(64, '0')
export const addrFromTopic = (t: string) => ('0x' + t.slice(26)).toLowerCase()

/**
 * Earliest Transfer log matching topics on one token, scanning history in windows.
 * Windows go out as one JSON-RPC batch; the earliest hit wins.
 */
export async function earliestTransfer(
  token: string,
  topics: (string | null)[],
  head: number,
): Promise<Log | null> {
  let queue: [number, number][] = []
  for (let s = 0; s <= head; s += LOG_WINDOW) queue.push([s, Math.min(s + LOG_WINDOW - 1, head)])
  while (queue.length) {
    const part = queue.slice(0, 8)
    const rest = queue.slice(8)
    const res = await rpcBatch(
      part.map(([a, b]) => ({
        method: 'eth_getLogs',
        params: [{ fromBlock: hex(a), toBlock: hex(b), address: token, topics: [TRANSFER_TOPIC, ...topics] }],
      })),
    )
    const retry: [number, number][] = []
    for (let i = 0; i < part.length; i++) {
      const [a, b] = part[i]
      const r = res[i]
      if (r.error) {
        if (b - a < 2000) throw new Error(r.error.message)
        const m = Math.floor((a + b) / 2)
        retry.push([a, m], [m + 1, b])
        continue
      }
      const logs = r.result as Log[]
      // Earlier windows in this batch all resolved without error: the first hit is the earliest.
      if (logs.length && retry.length === 0) return logs[0]
    }
    queue = [...retry, ...rest]
  }
  return null
}

export async function headBlock() {
  return blockNumber()
}
