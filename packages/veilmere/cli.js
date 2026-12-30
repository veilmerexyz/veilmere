#!/usr/bin/env node
// veilmere: a thin client for https://veilmere.xyz. No dependencies, no keys, nothing stored.
import { createInterface } from 'node:readline'

const BASE = (process.env.VEILMERE_URL ?? 'https://veilmere.xyz').replace(/\/+$/, '')
const HELP = `veilmere

  veilmere reveal <address>   what a BNB Chain wallet exposes
  veilmere mcp                MCP server over stdio, for AI agents

The address you pass is sent to ${BASE} to be read from public chain data.
Never pass a private key or a recovery phrase.`

async function reveal(address, asJson) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address ?? '')) throw new Error('Give a 0x address with 40 hex characters.')
  const res = await fetch(`${BASE}/reveal/${address}`, { signal: AbortSignal.timeout(60_000) })
  const body = await res.json().catch(() => null)
  if (!res.ok || !body?.score) throw new Error(body?.message ?? body?.error ?? `Request failed with status ${res.status}.`)
  if (asJson) return console.log(JSON.stringify(body, null, 2))
  console.log(`\n${body.address}\nExposure score: ${body.score.value} of 100`)
  for (const f of body.score.factors ?? []) console.log(`  +${f.points}  ${f.label}: ${f.evidence}`)
  console.log(`Tokens held: ${body.holdings?.length ?? 0}`)
  console.log(`\nHigher means more can be read from public data. It is not a risk rating.\nFull read: ${BASE}/reveal/${body.address}`)
}

// MCP: each stdin line is one JSON-RPC message, forwarded to the HTTP endpoint.
async function bridge() {
  const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n')
  const pending = new Set()
  async function forward(line) {
    let msg
    try { msg = JSON.parse(line) } catch { return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) }
    try {
      const res = await fetch(`${BASE}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: line, signal: AbortSignal.timeout(90_000) })
      if (msg.id === undefined) return
      const body = await res.json()
      send(body.jsonrpc ? body : { jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: body.error ?? `Request failed with status ${res.status}` } })
    } catch {
      if (msg.id !== undefined) send({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: 'Veilmere could not be reached. Try again shortly.' } })
    }
  }
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    if (!line.trim()) continue
    const p = forward(line).finally(() => pending.delete(p))
    pending.add(p)
  }
  await Promise.all(pending)
}

const [cmd, ...args] = process.argv.slice(2)
try {
  if (cmd === 'mcp') await bridge()
  else if (cmd === 'reveal') await reveal(args.find((a) => !a.startsWith('--')), args.includes('--json'))
  else console.log(HELP)
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
