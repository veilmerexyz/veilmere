// Builds public/data/holders/<token>.json for every stock token.
// Usage: npm run snapshot [SYMBOL ...]   (resumable: skips files newer than 6 hours)
import { mkdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { setRpc, setThrottle } from '../core/config.ts'
import { blockNumber } from '../core/rpc.ts'
import { scanDeltas, SNAPSHOT_TOP, type Snapshot } from '../core/holders.ts'
import { baseTokens } from '../core/tokens.ts'

try {
  const env = readFileSync('.env', 'utf8')
  const get = (k: string) => env.match(new RegExp(`^${k}=(.+)\\s*$`, 'm'))?.[1].trim()
  setRpc(get('BSC_RPC_URL'), get('BSC_LOGS_RPC_URL'))
} catch {
  /* no .env, public RPC */
}

setThrottle(1000)
const dir = 'public/data/holders'
mkdirSync(dir, { recursive: true })
const only = process.argv.slice(2).map((s) => s.toUpperCase())
const tokens = (await baseTokens()).filter((t) => !only.length || only.includes(t.symbol))
const head = await blockNumber()
let done = 0
for (const t of tokens) {
  const file = `${dir}/${t.address.toLowerCase()}.json`
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < 6 * 3600_000) {
    done++
    continue
  }
  const t0 = Date.now()
  let scan: Awaited<ReturnType<typeof scanDeltas>> | undefined
  for (let attempt = 0; attempt < 4 && !scan; attempt++) {
    try {
      scan = await scanDeltas(t.address, 0, head, { window: 10_000_000 })
    } catch (e) {
      console.warn(`${t.symbol}: ${String(e)}, cooling down`)
      await new Promise((r) => setTimeout(r, 45_000))
    }
  }
  if (!scan) continue
  const { deltas, complete, logs } = scan
  deltas.delete('0x0000000000000000000000000000000000000000')
  const pos = [...deltas].filter(([, v]) => v > 0n).sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0))
  const snap: Snapshot = {
    token: t.address,
    symbol: t.symbol,
    block: head,
    holderCount: pos.length,
    top: pos.slice(0, SNAPSHOT_TOP).map(([a, v]) => [a, v.toString()]),
  }
  if (!complete) console.warn(`${t.symbol}: scan incomplete`)
  writeFileSync(file, JSON.stringify(snap))
  done++
  console.log(`${done}/${tokens.length} ${t.symbol} logs=${logs} holders=${pos.length} ${Date.now() - t0}ms`)
}

// Index of holder counts for the market table.
import { readdirSync } from 'node:fs'
const idx: Record<string, number> = {}
for (const f of readdirSync(dir)) {
  if (!f.endsWith('.json') || f === 'index.json') continue
  const j = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as Snapshot
  idx[j.token.toLowerCase()] = j.holderCount
}
writeFileSync(`${dir}/index.json`, JSON.stringify({ block: head, holders: idx }))
