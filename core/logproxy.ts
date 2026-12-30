// Free public BSC RPCs keep no usable log history, so the browser asks this server, which holds the keyed endpoint.
// Only the queries the site makes are passed on: stealth announcements, and transfers or approvals of one wallet.
import { BadInput } from './reveal.ts'
import { LOG_WINDOW, TRANSFER_TOPIC } from './config.ts'
import { rpc, type Log } from './rpc.ts'

const APPROVAL_TOPIC = '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925'
const STEALTH = ['0x55649e01b5df198d18d95b5cc5051630cfd45564', '0x6538e6bf4b0ebd30a8ea093027ac2422ce5d6538']
const BLOCK = /^0x[0-9a-f]{1,12}$/i
const WORD = /^0x[0-9a-f]{64}$/i
const word = (v: unknown) => v === null || (typeof v === 'string' && WORD.test(v))

export async function proxyLogs(q: Record<string, unknown>): Promise<Log[]> {
  const { fromBlock, toBlock, address, topics = [] } = q
  if (typeof fromBlock !== 'string' || typeof toBlock !== 'string' || !BLOCK.test(fromBlock) || !BLOCK.test(toBlock)) throw new BadInput('fromBlock and toBlock must be block numbers')
  const span = Number(toBlock) - Number(fromBlock)
  if (span < 0 || span >= LOG_WINDOW) throw new BadInput(`The block range must be 1 to ${LOG_WINDOW}`)
  if (!Array.isArray(topics) || topics.length > 4 || !topics.every((t) => (Array.isArray(t) ? t.length <= 4 && t.every(word) : word(t)))) throw new BadInput('Bad topics')
  const stealth = typeof address === 'string' && STEALTH.includes(address.toLowerCase())
  const first = [topics[0]].flat()
  const ofOneWallet = first.every((t) => t === TRANSFER_TOPIC || t === APPROVAL_TOPIC) && [topics[1], topics[2]].some((t) => typeof t === 'string')
  if (!stealth && (address !== undefined || !ofOneWallet)) throw new BadInput('This query is not served here')
  return rpc<Log[]>('eth_getLogs', [{ fromBlock, toBlock, topics, ...(stealth ? { address } : {}) }])
}
