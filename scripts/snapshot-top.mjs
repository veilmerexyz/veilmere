// Saves the holder count and ten largest holders of every listed token from GoPlus. The site serves these
// files when GoPlus refuses the server. Usage: node --experimental-strip-types scripts/snapshot-top.mjs
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createPublicClient, http } from 'viem'
import { baseTokens } from '../core/tokens.ts'

mkdirSync('public/data/top', { recursive: true })
const block = Number(await createPublicClient({ transport: http('https://bsc-dataseed.bnbchain.org') }).getBlockNumber())
for (const t of await baseTokens()) {
  if (existsSync(`public/data/top/${t.address.toLowerCase()}.json`)) continue
  const res = await fetch(`https://api.gopluslabs.io/api/v1/token_security/56?contract_addresses=${t.address}`)
  const d = Object.values((await res.json()).result ?? {})[0]
  if (!d?.holders?.length) console.log('no data', t.symbol)
  else {
    const holders = d.holders.map((h) => ({ address: h.address, balance: h.balance, percent: h.percent, tag: h.tag || undefined }))
    writeFileSync(`public/data/top/${t.address.toLowerCase()}.json`, JSON.stringify({ block, holder_count: d.holder_count, holders }))
  }
  await new Promise((ok) => setTimeout(ok, 6000))
}
