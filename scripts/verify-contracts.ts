// Reads the ERC-5564 announcer and ERC-6538 registry from Robinhood Chain mainnet and prints code hashes.
import { createPublicClient, http, keccak256 } from 'viem'
import { ANNOUNCER, REGISTRY } from '../core/shield.ts'

const c = createPublicClient({ transport: http('https://rpc.mainnet.chain.robinhood.com') })
const block = await c.getBlockNumber()
console.log('chain head', block)
for (const [name, a] of [['ERC-5564 announcer', ANNOUNCER], ['ERC-6538 registry', REGISTRY]] as const) {
  const code = await c.getCode({ address: a })
  console.log(name, a, code ? `${(code.length - 2) / 2} bytes, keccak256 ${keccak256(code)}` : 'NO CODE')
}
