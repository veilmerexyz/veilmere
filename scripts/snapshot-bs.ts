// Builds public/data/holders/<token>.json for every stock token from the Blockscout PRO API.
// Usage: node --experimental-strip-types scripts/snapshot-bs.ts [SYMBOL ...]   Needs BLOCKSCOUT_API_KEY in .env
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { setBlockscoutKey } from '../core/config.ts'
import { bs } from '../core/blockscout.ts'
import { stockTokens } from '../core/tokens.ts'
import type { Snapshot } from '../core/holders.ts'

const key = readFileSync('.env', 'utf8').match(/^BLOCKSCOUT_API_KEY=(.+)$/m)?.[1].trim()
if (!key) throw new Error('BLOCKSCOUT_API_KEY missing in .env')
setBlockscoutKey(key)

const TOP = 300
const dir = 'public/data/holders'
mkdirSync(dir, { recursive: true })
const only = new Set(process.argv.slice(2).map((s) => s.toUpperCase()))
const tokens = (await stockTokens()).filter((t) => !only.size || only.has(t.symbol.toUpperCase()))
const stats = await bs<{ total_blocks: string }>('/stats')
const block = Number(stats.total_blocks)

interface Page {
  items: { address: { hash: string }; value: string }[]
  next_page_params: Record<string, string | number> | null
}
let done = 0
let failed = 0
for (const t of tokens) {
  try {
    const top: [string, string][] = []
    let next: Record<string, string | number> | null = {}
    while (next && top.length < TOP) {
      const qs: string = new URLSearchParams(Object.entries(next).map(([k, v]) => [k, String(v)])).toString()
      const page: Page = await bs<Page>(`/tokens/${t.address}/holders${qs ? '?' + qs : ''}`)
      for (const i of page.items) top.push([i.address.hash.toLowerCase(), i.value])
      next = page.next_page_params
    }
    const meta = await bs<{ holders_count: string | null }>(`/tokens/${t.address}`)
    const snap: Snapshot = { token: t.address.toLowerCase(), symbol: t.symbol, block, holderCount: Number(meta.holders_count ?? top.length), top: top.slice(0, TOP) }
    writeFileSync(`${dir}/${t.address.toLowerCase()}.json`, JSON.stringify(snap))
    done++
  } catch (e) {
    failed++
    console.log(t.symbol, 'failed:', (e as Error).message)
  }
}
const idx: Record<string, number> = {}
for (const f of readdirSync(dir)) {
  if (!f.endsWith('.json') || f === 'index.json') continue
  const j = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as Snapshot
  idx[j.token.toLowerCase()] = j.holderCount
}
writeFileSync(`${dir}/index.json`, JSON.stringify({ block, holders: idx }))
console.log(`done ${done}, failed ${failed}, files with holders: ${Object.keys(idx).length}`)
