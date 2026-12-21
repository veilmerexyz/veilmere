// Calls the API handler directly. Usage: npm run test:api [address]
import { handleApi } from '../core/handler.ts'
import { rpc, blockNumber, hex, type Log } from '../core/rpc.ts'
import { TRANSFER_TOPIC } from '../core/config.ts'

const get = async (p: string) => {
  const res = await handleApi(new Request(`http://localhost:5173${p}`), {})
  return { status: res?.status, body: await res?.json() }
}
let addr = process.argv[2]
if (!addr) {
  const head = await blockNumber()
  const logs = await rpc<Log[]>('eth_getLogs', [{ fromBlock: hex(head - 20000), toBlock: hex(head), address: '0x322F0929c4625eD5bAd873c95208D54E1c003b2d', topics: [TRANSFER_TOPIC] }])
  addr = '0x' + logs[logs.length - 1].topics[2].slice(26)
  console.log('sample address from latest TSLA transfer:', addr)
}
const t0 = Date.now()
const r = await get(`/reveal/${addr}`)
console.log(r.status, Date.now() - t0, 'ms')
console.log(JSON.stringify(r.body, null, 1).slice(0, 3500))
console.log(JSON.stringify(await get('/stats')))
